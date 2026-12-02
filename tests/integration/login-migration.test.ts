import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { Client } from 'pg';
import { expect, it } from 'vitest';

it('preserves an enrolled store, paired register and assigned incident through the access upgrade', async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    const schema = 'login_upgrade_' + randomUUID().replaceAll('-','');
    await db.query('CREATE SCHEMA ' + schema);
    await db.query('SET LOCAL search_path TO ' + schema);
    const dir = 'apps/api/migrations/';
    const apply = async (file: string) => db.query(await readFile(dir + file,'utf8'));
    for (const file of (await readdir(dir)).filter(f => f.endsWith('.sql') && f < '033').sort()) await apply(file);
    const operator = randomUUID();
    const ticket = randomUUID();
    const device = randomUUID();
    await db.query(`
      INSERT INTO merchants(id,name,country_code) VALUES('shop','Pilot','IN');
      INSERT INTO branches(merchant_id,id,name,timezone) VALUES('shop','west','West','UTC');
      INSERT INTO memberships(merchant_id,id,subject_id,role) VALUES
        ('shop','owner','owner@example.test','owner'),('shop','staff','staff@example.test','manager');
      INSERT INTO branch_assignments VALUES('shop','staff','west');
    `);
    await db.query("INSERT INTO registers(merchant_id,id,branch_id,name,status,device_id,pairing_digest) VALUES('shop','till','west','Till','active',$1,'paired')",[device]);
    await db.query("INSERT INTO platform_operators VALUES($1,'Pilot operator','support')",[operator]);
    await db.query("INSERT INTO support_tickets(id,merchant_id,branch_id,register_id,assignee) VALUES($1,'shop','west','till',$2)",[ticket,operator]);
    await apply('033_staff_access.sql');
    await apply('034_store_login.sql');
    expect((await db.query(`SELECT array_prepend(o.role,o.extra_roles) AS roles,o.enabled,t.assignee,r.device_id,r.pairing_digest
      FROM support_tickets t JOIN platform_operators o ON o.id=t.assignee JOIN registers r ON
      (r.merchant_id,r.id)=(t.merchant_id,t.register_id) WHERE t.id=$1`,[ticket])).rows).toEqual([
      {roles:['support'],enabled:true,assignee:operator,device_id:device,pairing_digest:'paired'},
    ]);
    expect((await db.query(`SELECT m.id,m.role,a.branch_id FROM memberships m LEFT JOIN branch_assignments a
      ON (a.merchant_id,a.membership_id)=(m.merchant_id,m.id) WHERE m.active ORDER BY m.id`)).rows).toEqual([
      {id:'owner',role:'owner',branch_id:null},{id:'staff',role:'manager',branch_id:'west'},
    ]);
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
},60000);
