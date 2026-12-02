import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { StaffLogin } from '../../apps/api/dist/modules/onboarding/staff-login.js';

export async function recoverOperator(db,call,id,oldToken) {
  const domain = 'https://staff.example.test';
  const config = {ERA_STAFF_COGNITO_DOMAIN:domain, ERA_STAFF_CLIENT_ID:'test-client', ERA_STAFF_REDIRECT_URI:'https://admin.example.test/'};
  const saved = Object.fromEntries(Object.keys(config).map(key => [key,process.env[key]]));
  const fetchOriginal = globalThis.fetch;
  const verifier = randomBytes(32).toString('base64url');
  const login = new StaffLogin(db);
  function bind(...args) {
    execFileSync(process.execPath,['apps/api/dist/create-operator.js',id,...args],{env:{...process.env,...config}});
  }
  try {
    Object.assign(process.env,config);
    globalThis.fetch = async (url,options) => {
      if (url === domain+'/oauth2/token') {
        assert.equal(options.body.get('code_verifier'),verifier);
        assert.equal(options.body.get('client_id'),config.ERA_STAFF_CLIENT_ID);
        return Response.json({access_token:'provider-access'});
      }
      if (url === domain+'/oauth2/userInfo') {
        assert.equal(options.headers.authorization,'Bearer provider-access');
        return Response.json({sub:'stable-staff-sub'});
      }
      return fetchOriginal(url,options);
    };
    const exchange = () => login.exchange({code:'fixture-code',verifier});
    bind('stable-staff-sub','Smoke support','support,admin');
    await call('platform/identity',oldToken,401);
    const {token} = await exchange();
    const {token:second} = await exchange();
    assert.equal((await call('platform/identity',second,200)).id,id);
    await call('platform/login/sign-out',second,201,{});
    await call('platform/identity',second,401);
    await call('platform/trials',token,200);
    bind('--disable');
    await call('platform/support/queue',token,401);
    await assert.rejects(exchange(), /Contact your ERA staff administrator/);
    bind('stable-staff-sub','Smoke support','support,admin');
    return (await exchange()).token;
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key]=value;
    }
  }
}
