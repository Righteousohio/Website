import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

const origin = 'https://auth-dev.righteoussociety.org';
const issuer = 'https://dev-y4cj5yvoh7axtj2d.us.auth0.com/';
const accessIssuer = 'https://fixture.cloudflareaccess.com';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'fixture-key', alg: 'RS256' };
const jwt = (iss, aud, sub, claims) => new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
  .setIssuer(iss).setAudience(aud).setSubject(sub).setIssuedAt().setExpirationTime('5m').sign(privateKey);
const access = await jwt(accessIssuer, 'fixture-access', 'reviewer', {});
const otherAudience = await jwt(accessIssuer, 'wrong-audience', 'reviewer', {});
const { outputFiles: [worker] } = await build({ entryPoints: ['sandbox/auth-preview.ts'], format: 'esm', bundle: true, write: false });
const digest = async value => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('base64url');

let nonce, challenge;
const mf = new Miniflare(await convertV4MiniflareOptions({
  modules: true, compatibilityDate: '2026-12-01', script: worker.text, d1Databases: ['DB'],
  bindings: { APP_ORIGIN: origin, AUTH0_ISSUER: issuer, AUTH0_DEV_ENABLED: 'true', AUTH0_CLIENT_ID: 'fixture-client',
    AUTH0_CLIENT_SECRET: 'fixture-secret', AUTH0_TEST_SUBJECT: 'fixture-member', AUTH0_DEV_DIAGNOSTICS: 'false',
    ACCESS_TEAM_DOMAIN: new URL(accessIssuer).hostname, ACCESS_AUDIENCE: 'fixture-access' },
  outboundService: async request => {
    if ([issuer + '.well-known/jwks.json', accessIssuer + '/cdn-cgi/access/certs'].includes(request.url)) return Response.json({ keys: [jwk] });
    assert.equal(request.url, issuer + 'oauth/token');
    assert.equal(request.method, 'POST');
    const form = new URLSearchParams(await request.text());
    assert.equal(form.get('redirect_uri'), origin + '/auth/callback');
    assert.equal(await digest(form.get('code_verifier')), challenge);
    const code = form.get('code');
    if (code === 'redirect') return new Response(null, { status: 307, headers: { Location: 'https://redirect.example/' } });
    const token = await jwt(issuer, code === 'audience' ? 'wrong' : 'fixture-client',
      code === 'subject' ? 'wrong' : 'fixture-member', { nonce: code === 'nonce' ? 'wrong' : nonce, email_verified: code !== 'email' });
    return Response.json({ id_token: token });
  },
}));

try {
  const db = await mf.getD1Database('DB');
  for (const sql of readFileSync('sandbox/migrations/0002_auth0_dev.sql', 'utf8').split(';').map(sql => sql.trim()).filter(Boolean)) {
    await db.prepare(sql).run();
  }
  const request = (path, { assertion = access, headers, host = origin, ...options } = {}) => mf.dispatchFetch(host + path, {
    redirect: 'manual', headers: { ...(assertion && { 'Cf-Access-Jwt-Assertion': assertion }), ...headers }, ...options,
  });
  const status = async (path, expected, options) => assert.equal((await request(path, options)).status, expected, path);
  await status('/members/', 404, { host: 'https://other.example' });
  await status('/members/', 401, { assertion: null });
  await status('/members/', 401, { assertion: otherAudience });
  await status('/auth/session', 401);

  async function callback(code, expected) {
    const login = await request('/auth/login');
    assert.equal(login.status, 302);
    const authorize = new URL(login.headers.get('location'));
    nonce = authorize.searchParams.get('nonce');
    challenge = authorize.searchParams.get('code_challenge');
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
    const path = '/auth/callback?' + new URLSearchParams({ code, state: authorize.searchParams.get('state') });
    const init = { headers: { Cookie: login.headers.get('set-cookie').split(';')[0] } };
    await status(path, 400);
    const response = await request(path, init);
    assert.equal(response.status, expected, code);
    await status(path, 400, init);
    return response;
  }

  for (const [code, expected] of [['redirect', 502], ['audience', 403], ['nonce', 403], ['subject', 403], ['email', 403]]) {
    await callback(code, expected);
  }
  const signedIn = await callback('valid', 302);
  const session = signedIn.headers.getSetCookie().find(cookie => cookie.startsWith('rs_auth0_dev='));
  assert.match(session, /Path=\/auth\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Lax/);
  const cookie = session.split(';')[0];
  await status('/auth/session', 200, { headers: { Cookie: cookie } });
  for (const originHeader of [undefined, 'null', 'https://other.example']) {
    await status('/auth/logout', 403, { method: 'POST', headers: { Cookie: cookie, ...(originHeader && { Origin: originHeader }) } });
  }
  const logout = await request('/auth/logout', { method: 'POST', headers: { Cookie: cookie, Origin: origin } });
  assert.equal(logout.status, 303);
  assert.ok(logout.headers.getSetCookie().some(value => value.startsWith('rs_auth0_dev=; Path=/auth/; Max-Age=0;')));
  assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM auth0_dev_sessions').first()).total, 0);
  await status('/auth/session', 401, { headers: { Cookie: cookie } });
  console.log('PASS: Phase 6 Access, PKCE, token and identity rejection, replay, session, and logout regressions');
} finally {
  await mf.dispose();
}
