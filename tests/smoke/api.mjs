import assert from 'node:assert/strict';
import { startTestApi } from './test-api.mjs';
import { checkMerchantScope } from './merchant-scope.mjs';
import { checkOnboarding } from './onboarding.mjs';
import { checkSignup } from './signup.mjs';
import { checkWebhookDelivery } from './webhook.mjs';
import { checkPayments } from './payments.mjs';

const {port,databaseUrl,provider,stop} = await startTestApi();
try {
  for (const origin of ['https://app.example.test', 'https://admin.example.test', 'https://other.example.test']) {
    const response = await fetch(`http://127.0.0.1:${port}/v1/health`, {
      method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' },
    });
    assert.equal(response.headers.get('access-control-allow-origin'), origin.includes('other.') ? null : origin);
  }
  await checkMerchantScope(port,databaseUrl);
  await checkOnboarding(port,databaseUrl,provider);
  await checkPayments(port,databaseUrl,provider);
  await checkSignup(port,databaseUrl,provider);
  await checkWebhookDelivery();
} finally { await stop(); }
