import { request } from '@era/ui';

const pendingKey = 'era.staff.authorization';
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));

export async function startLogin() {
  const { domain, clientId, redirectUri } = await request<{ domain: string; clientId: string; redirectUri: string }>('platform/login','');
  const state = random();
  const verifier = random();
  const hash = location.hash === '#support' ? '#support' : '#platform';
  const challenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  sessionStorage.setItem(pendingKey,JSON.stringify({ state, verifier, hash }));
  const url = new URL('/oauth2/authorize',domain);
  url.search = new URLSearchParams({ client_id:clientId, redirect_uri:redirectUri, response_type:'code', scope:'openid',
    state, code_challenge:challenge, code_challenge_method:'S256', prompt:'login' }).toString();
  location.assign(url);
}

export async function restoreToken() {
  const query = new URLSearchParams(location.search);
  if (!query.has('code') && !query.has('error')) return sessionStorage.getItem('era.staff.session');
  const pending = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null');
  sessionStorage.removeItem(pendingKey);
  history.replaceState(null,'',location.pathname + (pending?.hash === '#support' ? '#support' : '#platform'));
  if (!pending || query.get('state') !== pending.state || !query.get('code')) throw new Error('Restart staff sign-in');
  const { token } = await request<{ token: string }>('platform/login','',{ code:query.get('code'), verifier:pending.verifier });
  sessionStorage.setItem('era.staff.session',token);
  return token;
}
