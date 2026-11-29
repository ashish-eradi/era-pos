import { BadRequestException, Body, ConflictException, Controller, Get, Headers, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import type { Pool } from 'pg';
import { branchActor } from './branch-access';
import { MERCHANT_DATABASE } from './merchant.controller';
import { email, record, text, transaction } from '../onboarding/shared';
import { cashAmount } from '@era/contracts';
import { postKhata } from './khata';

@Controller('v1/merchants/:merchant/branches/:branch/customers')
export class Customers {
  constructor(@Inject(MERCHANT_DATABASE) private readonly database: Pool) {}

  @Get()
  list(@Param('merchant') merchant: string, @Param('branch') branch: string, @Headers('authorization') auth?: string) {
    return transaction(this.database, async client => {
      await branchActor(client,merchant,branch,['owner','manager'],auth);
      return (await client.query('SELECT code,name,email,phone FROM customers WHERE merchant_id=$1 AND branch_id=$2 ORDER BY name,code',[merchant,branch])).rows;
    });
  }

  @Post()
  save(@Param('merchant') merchant: string, @Param('branch') branch: string, @Body() body: unknown, @Headers('authorization') auth?: string) {
    return transaction(this.database, async client => {
      await branchActor(client,merchant,branch,['owner','manager'],auth);
      const data = record(body);
      const code = text(data.code,'customer code',32).toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(code)) throw new BadRequestException('Use letters, numbers and hyphens for the customer code');
      const name = text(data.name,'customer name');
      const address = data.email == null || data.email === '' ? null : email(data.email);
      const phone = data.phone == null || data.phone === '' ? null : text(data.phone,'phone number',24).replace(/[ ()-]/g,'');
      if (phone && !/^\+?\d{7,15}$/.test(phone)) throw new BadRequestException('Enter a valid phone number');
      const fields = [merchant,branch,code,name,address,phone];
      if (data.edit === true) {
        const updated = await client.query('UPDATE customers SET name=$4,email=$5,phone=CASE WHEN $7 THEN $6 ELSE phone END WHERE merchant_id=$1 AND branch_id=$2 AND code=$3',[...fields,data.phone !== undefined]);
        if (!updated.rowCount) throw new NotFoundException();
      } else {
        const added = await client.query('INSERT INTO customers (merchant_id,branch_id,code,name,email,phone) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',fields);
        if (!added.rowCount) {
          const same = await client.query('SELECT 1 FROM customers WHERE merchant_id=$1 AND branch_id=$2 AND code=$3 AND name=$4 AND email IS NOT DISTINCT FROM $5 AND phone IS NOT DISTINCT FROM $6',fields);
          if (!same.rowCount) throw new ConflictException('This customer code is already assigned');
        }
      }
      return {code};
    });
  }

  @Get(':code/khata')
  ledger(@Param('merchant') merchant:string,@Param('branch') branch:string,@Param('code') code:string,@Headers('authorization') auth?:string) {
    return transaction(this.database,async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      await branchActor(client,merchant,branch,['owner','manager'],auth);
      const key=[merchant,branch,code];
      const {rows}=await client.query(`SELECT m.country_code AS country,c.credit_limit_minor AS "limitMinor",c.balance_minor AS "balanceMinor"
        FROM customers c JOIN merchants m ON m.id=c.merchant_id WHERE c.merchant_id=$1 AND c.branch_id=$2 AND c.code=$3`,key);
      if (!rows.length) throw new NotFoundException();
      const entries=await client.query(`SELECT kind,reference,amount_minor AS "amountMinor",balance_minor AS "balanceMinor",
        note,recorded_at AS "recordedAt" FROM customer_ledger WHERE merchant_id=$1 AND branch_id=$2 AND code=$3 ORDER BY recorded_at DESC,reference`,key);
      return {...rows[0],entries:entries.rows};
    });
  }

  @Post(':code/khata')
  updateLedger(@Param('merchant') merchant:string,@Param('branch') branch:string,@Param('code') code:string,@Body() body:unknown,@Headers('authorization') auth?:string) {
    return transaction(this.database,async client=>{
      await branchActor(client,merchant,branch,['owner','manager'],auth);
      const key=[merchant,branch,code];
      const {rows}=await client.query(`SELECT c.balance_minor FROM customers c JOIN merchants m ON m.id=c.merchant_id
        WHERE c.merchant_id=$1 AND c.branch_id=$2 AND c.code=$3 AND m.country_code='IN' FOR UPDATE OF c`,key);
      if (!rows.length) throw new NotFoundException();
      const data=record(body);
      const amount=data.amountMinor;
      if (!cashAmount(amount)) throw new BadRequestException('Enter a valid amount in paise');
      if (data.kind==='limit') {
        if (amount<Number(rows[0].balance_minor)) throw new ConflictException('Limit must cover the outstanding balance');
        await client.query('UPDATE customers SET credit_limit_minor=$4 WHERE merchant_id=$1 AND branch_id=$2 AND code=$3',[...key,amount]);
      } else {
        if (data.kind!=='payment' || !amount) throw new BadRequestException('Enter a positive repayment');
        const note=text(data.note,'payment reference',120),id=note.toUpperCase();
        const prior=await client.query("SELECT amount_minor,note FROM customer_ledger WHERE merchant_id=$1 AND branch_id=$2 AND code=$3 AND kind='payment' AND reference=$4",[...key,id]);
        if (prior.rowCount) {
          if (Number(prior.rows[0].amount_minor)!==-amount) throw new ConflictException('Payment reference already used');
        } else if (!await postKhata(client,key,'payment',id,-amount,note)) throw new ConflictException('Payment exceeds the balance due');
      }
      return {code};
    });
  }

  @Get(':code/purchases')
  history(@Param('merchant') merchant: string, @Param('branch') branch: string, @Param('code') code: string, @Headers('authorization') auth?: string) {
    return transaction(this.database, async client => {
      await branchActor(client,merchant,branch,['owner','manager'],auth);
      const key = [merchant,branch,code];
      if (!(await client.query('SELECT 1 FROM customers WHERE merchant_id=$1 AND branch_id=$2 AND code=$3',key)).rowCount) throw new NotFoundException();
      return (await client.query(`SELECT operation_id AS id,register_id AS register,occurred_at AS "occurredAt",
        receipt->>'currency' AS currency,receipt->'totalMinor' AS "totalMinor",receipt->'lines' AS lines
        FROM cash_sales WHERE merchant_id=$1 AND branch_id=$2 AND receipt ? 'customerCode' AND receipt->>'customerCode'=$3
        ORDER BY occurred_at DESC,register_id,operation_id`,key)).rows;
    });
  }
}
