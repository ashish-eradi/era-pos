import type { PoolClient } from 'pg';

// Caller owns the transaction containing the receipt, approved return or settlement.
export async function postKhata(client:PoolClient,key:string[],kind:'sale'|'return'|'payment',reference:string,amount:number,note='') {
  const {rows}=await client.query(`UPDATE customers SET balance_minor=balance_minor+$4::bigint
    WHERE merchant_id=$1 AND branch_id=$2 AND code=$3 AND balance_minor+$4::bigint<=credit_limit_minor
      AND ($5::text<>'payment' OR balance_minor>=-$4::bigint)
    RETURNING balance_minor`,[...key,amount,kind]);
  if (!rows.length) return false;
  await client.query(`INSERT INTO customer_ledger(merchant_id,branch_id,code,amount_minor,kind,reference,balance_minor,note)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[...key,amount,kind,reference,rows[0].balance_minor,note]);
  return true;
}
