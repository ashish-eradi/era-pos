import { BadRequestException, Body, Controller, Get, Header, Headers, Inject, Post, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Pool } from 'pg';
import { MERCHANT_DATABASE } from '../merchant/merchant.controller';
import { bearer, digest, record, secret, text } from './shared';

function config() {
  const domain = process.env.ERA_STAFF_COGNITO_DOMAIN;
  const clientId = process.env.ERA_STAFF_CLIENT_ID;
  const redirectUri = process.env.ERA_STAFF_REDIRECT_URI;
  if (!domain?.startsWith('https://') || new URL(domain).origin !== domain || !clientId || !redirectUri)
    throw new ServiceUnavailableException('Staff sign-in needs identity provider configuration');
  return { domain, clientId, redirectUri };
}

@Controller('v1/platform/login')
export class StaffLogin {
  constructor(@Inject(MERCHANT_DATABASE) private readonly database: Pool) {}
  @Post('sign-out')
  async signOut(@Headers('authorization') auth?: string) {
    await this.database.query('DELETE FROM platform_sessions WHERE digest=$1',[bearer(auth)]);
    return { signedOut: true };
  }

  @Get()
  settings() { return config(); }

  @Post()
  @Header('Cache-Control', 'no-store')
  async exchange(@Body() input: unknown) {
    const { domain, clientId, redirectUri } = config();
    const data = record(input);
    const verifier = text(data.verifier, 'verifier', 128);
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) throw new BadRequestException();
    const options = { redirect: 'error' as const, signal: AbortSignal.timeout(10000) };
    const exchange = await fetch(domain + '/oauth2/token', { ...options, method: 'POST',
      body: new URLSearchParams({ grant_type: 'authorization_code', code: text(data.code,'code',2048),
        client_id: clientId, redirect_uri: redirectUri, code_verifier: verifier }) });
    if (!exchange.ok) throw new UnauthorizedException('Restart staff sign-in');
    const { access_token } = await exchange.json();
    const info = await fetch(domain + '/oauth2/userInfo', { ...options, headers: { authorization: 'Bearer ' + access_token } });
    if (!info.ok) throw new UnauthorizedException();
    const { sub } = await info.json();
    const token = secret();
    const result = await this.database.query(`INSERT INTO platform_sessions (digest,operator_id,expires_at)
      SELECT $1,id,now()+interval '8 hours' FROM platform_operators
      WHERE enabled AND provider_domain=$2 AND provider_subject=$3 FOR SHARE`, [digest(token), domain, text(sub,'subject')]);
    if (!result.rowCount) throw new UnauthorizedException('Contact your ERA staff administrator');
    return { token };
  }
}
