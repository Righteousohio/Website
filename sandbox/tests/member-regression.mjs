import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

const origin = 'https://members-dev.righteoussociety.org';
const issuer = 'https://dev-y4cj5yvoh7axtj2d.us.auth0.com/';
const team = 'fixture.cloudflareaccess.com';
const root = '/auth/member/';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'test', alg: 'RS256' };
const jwt = (iss, aud, sub, claims) => new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
  .setIssuer(iss).setAudience(aud).setSubject(sub).setIssuedAt().setExpirationTime('5m').sign(privateKey);
const accessA = await jwt('https://' + team, 'fixture-aud', 'access-a', {});
const accessB = await jwt('https://' + team, 'fixture-aud', 'access-b', {});
const digest = async value => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('base64url');
const { outputFiles: [worker] } = await build({ entryPoints: ['sandbox/member-preview.ts'], bundle: true, format: 'esm', write: false,
  loader: { '.woff2': 'binary', '.webp': 'binary', '.svg': 'text', '.css': 'text' } });
const { outputFiles: [crm] } = await build({ entryPoints: ['admin-crm/worker.mjs'], bundle: true, format: 'esm',
  external: ['cloudflare:workers'], write: false });
const crmOrigin = 'https://admin-crm-dev.righteoussociety.org';
const staff = await jwt('https://' + team, 'crm-aud', 'staff-a', { amr: ['mfa'], auth_time: Math.floor(Date.now()/1000) });
let expectedChallenge, nonce;
const mf = new Miniflare(convertV4MiniflareOptions({ workers: [{
  name: 'member', modules: true, compatibilityDate: '2026-12-01', script: worker.text, d1Databases: ['DB'],
  bindings: { APP_ORIGIN: origin, AUTH0_ISSUER: issuer, AUTH0_DEV_ENABLED: 'true', AUTH0_CLIENT_ID: 'fixture-client',
    AUTH0_CLIENT_SECRET: 'fake-secret', ACCESS_TEAM_DOMAIN: team, ACCESS_AUDIENCE: 'fixture-aud' },
  serviceBindings: { MEMBER_CRM: { name: 'crm', entrypoint: 'MemberCrm' } },
  outboundService: async req => {
    if (req.url === issuer + '.well-known/jwks.json' || req.url === 'https://' + team + '/cdn-cgi/access/certs') {
      return Response.json({ keys: [jwk] });
    }
    assert.equal(req.url, issuer + 'oauth/token');
    const form = new URLSearchParams(await req.text());
    assert.equal(await digest(form.get('code_verifier')), expectedChallenge);
    const id_token = await jwt(issuer, 'fixture-client', form.get('code'), { nonce, email_verified: true });
    return Response.json({ id_token });
  },
}, {
  name: 'crm', modules: true, compatibilityDate: '2026-12-01', script: crm.text, d1Databases: ['CRM_DB'],
  bindings: { SIMULATED_CRM_ENABLED: 'true', ACCESS_TEAM_DOMAIN: team, ACCESS_AUDIENCE: 'crm-aud' },
  outboundService: () => Response.json({ keys: [jwk] }),
}, {
  name: 'staff-fixture', modules: true, compatibilityDate: '2026-12-01',
  serviceBindings: { ADMIN: 'crm' },
  script: `export default { fetch(request, env) {
    const headers = new Headers(request.headers);
    if (request.method === 'POST') headers.set('Origin', 'https://admin-crm-dev.righteoussociety.org');
    return env.ADMIN.fetch(new Request(request, { headers }));
  } };`,
}]}));
try {
  const crmDb = await mf.getD1Database('CRM_DB','crm');
  for (const migration of ['0001_crm.sql', '0002_records.sql', '0003_hardening.sql']) {
    for (const sql of readFileSync('admin-crm/' + migration, 'utf8').split(';').map(sql => sql.trim()).filter(Boolean)) await crmDb.prepare(sql).run();
  }
  await crmDb.prepare('INSERT INTO staff VALUES (?, ?, ?, 1)').bind('fixture-staff','staff-a','Administrator').run();
  const admin = await mf.getWorker('staff-fixture');
  const crmRequest = (method, body) => admin.fetch(crmOrigin + '/api/state', {
    method, headers: { 'Cf-Access-Jwt-Assertion': staff, 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  const db = await mf.getD1Database('DB');
  for (const migration of ['sandbox/migrations/0002_auth0_dev.sql', 'sandbox/member-migrations/0003_members.sql']) {
    for (const sql of readFileSync(migration, 'utf8').split(';').map(sql => sql.trim()).filter(Boolean)) await db.prepare(sql).run();
  }
  for (const [id, identity, principal, name] of [
    ['fixture-a', 'subject-a', 'access-a', 'Jordan'], ['fixture-b', 'subject-b', 'access-b', 'Marcus'],
  ]) {
    await db.prepare('INSERT INTO portal_members (id, identity_digest, access_subject_digest, display_name) VALUES (?, ?, ?, ?)')
      .bind(id, await digest(JSON.stringify([issuer, identity])), await digest(JSON.stringify([team, principal])), name).run();
  }
  const request = (path, { access = accessA, cookie, headers, ...init } = {}) => mf.dispatchFetch(origin + path, {
    redirect: 'manual', headers: { ...(access && { 'Cf-Access-Jwt-Assertion': access }), ...(cookie && { Cookie: cookie }), ...headers }, ...init,
  });
  async function login(subject, access, status) {
    const start = await request('/auth/login', { access });
    assert.equal(start.status, 302);
    const params = new URL(start.headers.get('location')).searchParams;
    nonce = params.get('nonce');
    expectedChallenge = params.get('code_challenge');
    const callback = await request('/auth/callback?' + new URLSearchParams({ code: subject, state: params.get('state') }), {
      access, cookie: start.headers.get('set-cookie').split(';')[0],
    });
    assert.equal(callback.status, status);
    return callback.headers.getSetCookie().find(value => value.startsWith('rs_auth0_dev='))?.split(';')[0];
  }

  const programs = ['fatherhood-files', 'empty-chair', 'playbook', 'built-different', 'roundtable', 'way-forward'];
  for (const route of [root, root + 'profile', root + 'guide', ...programs.map(slug => root + slug), '/auth/session']) {
    assert.equal((await request(route)).status, 401);
  }
  assert.equal((await request('/members/', { access: null })).status, 401);
  assert.equal((await request('/auth/register')).status, 404);
  for (const asset of ['lockup.svg', 'monogram.svg', 'compass.svg', 'guide.svg', 'favicon.svg']) {
    assert.equal((await request('/member-assets/' + asset, { access: null })).status, 401);
    assert.equal((await request('/member-assets/' + asset)).headers.get('Content-Type'), 'image/svg+xml');
  }
  assert.equal((await request('/member-assets/portal.css', { access: null })).status, 401);
  await login('unknown-subject', accessA, 403);
  await login('subject-b', accessA, 403);
  assert.equal((await db.prepare('SELECT count(*) AS count FROM auth0_dev_sessions').first()).count, 0);
  const cookieA = await login('subject-a', accessA, 302);
  const cookieB = await login('subject-b', accessB, 302);
  const html = async (route, options) => {
    const response = await request(route, options);
    assert.equal(response.status, 200);
    return response.text();
  };
  assert.match(await html(root, { cookie: cookieA }), /Welcome, Jordan/);
  for (const slug of programs) assert.match(await html(root + slug, { cookie: cookieA }), /Back to dashboard/);
  assert.match(await html(root + 'guide', { cookie: cookieA }), /Fictional demonstration/);
  assert.match(await html(root, { cookie: cookieB, access: accessB }), /Welcome, Marcus/);
  assert.match(await html(root + 'profile', { cookie: cookieA }), /Communication preferences/);
  assert.match(await html(root + 'communications', { cookie: cookieA }), /No fictional contact/);
  await html(root + 'communications', { cookie: cookieB, access: accessB });
  let crmState = await (await crmRequest('GET')).json();
  assert.equal(crmState.members.filter(member => member.id === 'portal:fixture-a').length, 1);
  assert.equal((await crmRequest('POST', { revision: crmState.revision, kind: 'contact', requestKey: crypto.randomUUID(), input: {
    id: 'portal:fixture-a', name: 'Jordan', email: 'join@example.test', sms: '+12025550188', plan: 'Community',
  }})).status, 200);
  const preferences = (body, requestOrigin = origin, cookie = cookieA) => request(root + 'communications', {
    cookie, method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/x-www-form-urlencoded' }, body,
  });
  assert.equal((await preferences('channel=sms&allowed=true','https://foreign.example')).status,403);
  assert.equal((await preferences('channel=sms&allowed=true&id=fixture-b')).status,400);
  assert.equal((await preferences('channel=sms&allowed=true', origin, cookieB)).status,401);
  assert.equal((await preferences('channel=sms&allowed=true')).status,303);
  assert.equal((await preferences('channel=sms&allowed=false')).status,303);
  crmState = await (await crmRequest('GET')).json();
  assert.deepEqual(crmState.consent.filter(item => item.source === 'Member account').map(item => [item.member,item.allowed]),
    [['portal:fixture-a',true],['portal:fixture-a',false]]);
  assert.equal((await request(root + 'profile', { cookie: cookieB, access: accessA })).status, 401);
  assert.equal((await request(root + 'profile', { cookie: cookieA, access: accessB })).status, 401);
  const save = (body, requestOrigin = origin, cookie = cookieA, access = accessA) => request(root + 'profile', {
    cookie, access, method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/x-www-form-urlencoded' }, body,
  });
  assert.equal((await save('name=Wrong', 'https://other.example')).status, 403);
  assert.equal((await save('name=Wrong&id=fixture-b')).status, 400);
  assert.equal((await save('name=Wrong', origin, cookieB, accessA)).status, 401);
  assert.equal((await save('name=%3Cscript%3E&guide=1')).status, 303);
  assert.match(await html(root, { cookie: cookieA }), /Welcome, &lt;script&gt;/);
  assert.match(await html(root, { access: accessB, cookie: cookieB }), /Welcome, Marcus/);
  assert.equal((await save('name=Jordan')).status, 303);
  assert.doesNotMatch(await html(root, { cookie: cookieA }), /Open preview/);
  assert.equal((await save('name=Jordan&guide=1')).status, 303);

  if (process.env.MEMBER_SCREENSHOTS) {
    const output = resolve(process.env.MEMBER_SCREENSHOTS);
    const browserProfile = mkdtempSync(join(tmpdir(), 'rs-member-chromium-'));
    mkdirSync(output, { recursive: true });
    const server = createServer(async (incoming, outgoing) => {
      // Loopback-only screenshot adapter. The Worker still verifies the signed fixture assertion.
      const cookie = incoming.url === '/members/' ? undefined : cookieA;
      const response = await request(incoming.url, { cookie });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const local = 'http://127.0.0.1:' + server.address().port;
    const browser = spawn('chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
      '--user-data-dir=' + browserProfile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let ws;
    try {
      const port = await new Promise((resolve, reject) => {
        let output = '';
        const timer = setTimeout(() => reject(new Error('Chromium startup timed out')), 10000);
        browser.stderr.on('data', data => {
          output += data;
          const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
          if (match) { clearTimeout(timer); resolve(match[1]); }
        });
        browser.once('error', reject);
      });
      const [target] = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
      });
      let sequence = 0;
      const command = (method, params) => new Promise((resolve, reject) => {
        const id = ++sequence;
        const listener = event => {
          const response = JSON.parse(event.data);
          if (response.id !== id) return;
          clearTimeout(timer);
          ws.removeEventListener('message', listener);
          if (response.error) reject(new Error(response.error.message));
          else resolve(response.result);
        };
        const timer = setTimeout(() => {
          ws.removeEventListener('message', listener);
          reject(new Error('Chromium command timed out: ' + method));
        }, 10000);
        ws.addEventListener('message', listener);
        ws.send(JSON.stringify({ id, method, params }));
      });
      for (const [file, route, width, height, heading] of [
        ['sign-in', '/members/', 1440, 900, /Where fathers/],
        ['dashboard', root, 1440, 1200, /Welcome, Jordan/],
        ['mobile', root, 390, 1050, /Welcome, Jordan/],
        ['settings', root + 'profile', 1440, 900, /Profile & settings/],
        ['guide', root + 'guide', 390, 1050, /THE GUIDE/],
      ]) {
        await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
        const loaded = new Promise(resolve => {
          const listener = event => {
            if (JSON.parse(event.data).method !== 'Page.loadEventFired') return;
            ws.removeEventListener('message', listener);
            resolve();
          };
          ws.addEventListener('message', listener);
        });
        await command('Page.enable');
        await command('Page.navigate', { url: local + route });
        const timer = AbortSignal.timeout(10000);
        await Promise.race([loaded, new Promise((_, reject) => timer.addEventListener('abort', () => reject(new Error('Preview did not load')), { once: true }))]);
        const layout = await command('Runtime.evaluate', {
          expression: "document.fonts.ready.then(() => ({heading:document.querySelector('h1')?.textContent,width:document.documentElement.scrollWidth}))",
          awaitPromise: true, returnByValue: true,
        });
        assert.match(layout.result.value.heading, heading);
        assert.ok(layout.result.value.width <= width, 'Page must fit the viewport');
        const screenshot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(resolve(output, file + '.png'), Buffer.from(screenshot.data, 'base64'));
      }
      console.log('PASS: Chromium desktop and mobile layouts fit their viewport');
    } finally {
      ws?.close();
      if (browser.exitCode === null && browser.signalCode === null) {
        const exited = new Promise(resolve => browser.once('exit', resolve));
        browser.kill();
        await exited;
      }
      server.closeAllConnections();
      server.close();
      rmSync(browserProfile, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  assert.equal((await request('/auth/logout', { cookie: cookieA, method: 'POST', headers: { Origin: 'null' } })).status, 403);
  const logout = await request('/auth/logout', { cookie: cookieA, method: 'POST', headers: { Origin: origin } });
  assert.equal(logout.status, 303);
  assert.ok(logout.headers.getSetCookie().some(value => value.startsWith('rs_auth0_dev=; Path=/auth/; Max-Age=0;')));
  assert.equal((await request(root, { cookie: cookieA })).status, 401);
  assert.equal((await db.prepare('SELECT count(*) AS count FROM auth0_dev_sessions').first()).count, 1);
  assert.match(await html(root, { cookie: cookieB, access: accessB }), /Welcome, Marcus/);
  await db.prepare('UPDATE portal_members SET active = 0 WHERE id = ?').bind('fixture-b').run();
  assert.equal((await request(root, { cookie: cookieB, access: accessB })).status, 401);
  console.log('PASS: two invited identities, strict read/write isolation, profile update, logout and replay, revocation, and closed signup');
} finally {
  await mf.dispose();
}
