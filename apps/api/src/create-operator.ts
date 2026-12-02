import { openDatabase } from './database';
import { transaction, uuid, text } from './modules/onboarding/shared';

async function manageOperator() {
  const [idArg, subject, name, duties] = process.argv.slice(2);
  const id = uuid(idArg, 'operator ID');
  const db = openDatabase();
  try {
    await transaction(db, async client => {
      if (subject === '--disable') {
        if (!(await client.query('UPDATE platform_operators SET enabled=false WHERE id=$1',[id])).rowCount)
          throw new Error('Unknown operator ID');
      } else {
        const roles = duties?.split(',') ?? [];
        const domain = process.env.ERA_STAFF_COGNITO_DOMAIN;
        if (!domain || !roles.length || roles.some(role => !['admin','finance','support'].includes(role)))
          throw new Error('Configure the Cognito domain and specify comma-separated duties');
        await client.query(`INSERT INTO platform_operators(id,name,role,extra_roles,provider_domain,provider_subject)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET name=excluded.name,role=excluded.role,
          extra_roles=excluded.extra_roles,provider_domain=excluded.provider_domain,provider_subject=excluded.provider_subject,enabled=true`,
          [id,text(name,'name'),roles[0],roles.slice(1),domain,text(subject,'Cognito subject')]);
      }
      await client.query('DELETE FROM platform_sessions WHERE operator_id=$1',[id]);
    });
    console.log('Updated operator ' + id);
  } finally { await db.end(); }
}

void manageOperator().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
