import { Body, Controller, Header, Headers, Inject, Post, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Pool } from 'pg';
import { MERCHANT_DATABASE } from '../merchant/merchant.controller';
import { bearer, digest, email, record, secret, text, transaction } from './shared';
import { sendVerification } from './verification-email';

@Controller('v1/store-login')
export class StoreLogin {
  constructor(@Inject(MERCHANT_DATABASE) private readonly database: Pool) {}

  @Post('sign-out')
  async signOut(@Headers('authorization') auth?: string) {
    await this.database.query('UPDATE membership_sessions SET revoked_at=now() WHERE token_digest=$1 AND revoked_at IS NULL',[bearer(auth)]);
    return { signedOut: true };
  }

  @Post('email')
  send(@Body() input: unknown) {
    const address = email(record(input).email);
    return transaction(this.database, async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('store-login-rate'))");
      await client.query("DELETE FROM store_login_codes WHERE sent_at < now()-interval '1 day'");
      const { rows } = await client.query("SELECT count(*)::int AS count FROM store_login_codes WHERE sent_at > now()-interval '1 minute'");
      if (rows[0].count >= 30) throw new ServiceUnavailableException('Try again in a minute');
      const code = secret();
      const result = await client.query(`INSERT INTO store_login_codes(email,code_hash) VALUES($1,$2)
        ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash, sent_at=now(), selection_hash=NULL, verified_at=NULL
        WHERE store_login_codes.sent_at < now()-interval '1 minute'`,[address,digest(code)]);
      if (result.rowCount) await sendVerification(address,code,'Sign in to ERA Store Admin');
      return { sent: true };
    });
  }

  @Post('verify')
  @Header('Cache-Control','no-store')
  verify(@Body() input: unknown) {
    const hash = digest(text(record(input).code,'verification code',43));
    return transaction(this.database, async client => {
      const selection = secret();
      const { rows: [verified] } = await client.query(`UPDATE store_login_codes SET code_hash=NULL,
        selection_hash=$2,verified_at=now() WHERE code_hash=$1 AND sent_at>now()-interval '15 minutes' RETURNING email`,[hash,digest(selection)]);
      if (!verified) throw new UnauthorizedException('Request a fresh email code');
      const stores = await client.query(`SELECT m.merchant_id AS id, s.name, m.role FROM memberships m
        JOIN merchants s ON s.id=m.merchant_id WHERE m.active AND m.subject_id=$1 ORDER BY s.name,s.id`,[verified.email]);
      return { selection, stores:stores.rows };
    });
  }

  @Post('select')
  @Header('Cache-Control','no-store')
  select(@Body() input: unknown,@Headers('authorization') auth?: string) {
    const merchantId = text(record(input).merchantId,'store ID');
    return transaction(this.database, async client => {
      const { rows: [verified] } = await client.query(`UPDATE store_login_codes SET selection_hash=NULL
        WHERE selection_hash=$1 AND verified_at>now()-interval '5 minutes' RETURNING email`,[bearer(auth)]);
      if (!verified) throw new UnauthorizedException('Request a fresh email code');
      const { rows: [member] } = await client.query(`SELECT id,role FROM memberships WHERE merchant_id=$1
        AND active AND subject_id=$2 FOR SHARE`,[merchantId,verified.email]);
      if (!member) throw new UnauthorizedException('Store access is unavailable');
      const token = secret();
      await client.query(`INSERT INTO membership_sessions(token_digest,merchant_id,membership_id,expires_at)
        VALUES($1,$2,$3,now()+interval '12 hours')`,[digest(token),merchantId,member.id]);
      return { token,merchantId,role:member.role };
    });
  }
}
