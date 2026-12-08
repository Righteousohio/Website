import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { apply, initialState, view } from './model.mjs';

const actor = { id: 'fictional-admin', role: 'Administrator' };
const now = '2026-12-08T12:00:00Z';
const later = '2026-12-08T13:00:00Z';
const state = initialState();
const run = (kind, input, at = now) => apply(state, actor, kind, input, at);
run('send', { channel: 'sms', audience: 'all', body: 'Fictional announcement', due: later });
run('inbound', { member: 'rs-101', body: 'STOP' });
run('run', {}, later);
assert.deepEqual(state.messages.slice(0, 3).map(m => m.status), ['suppressed', 'simulated delivery', 'suppressed']);
run('group', { name: 'Fixture group', members: ['rs-102'] });
run('send', { channel: 'email', audience: 'group:' + state.groups.at(-1).id, subject: 'Test', body: 'Fictional group email' });
assert.equal(state.messages.at(-1).member, 'rs-102');
run('send', { channel: 'email', audience: 'plan:Premium', subject: 'Test', body: 'Fictional plan email' });
assert.equal(state.messages.at(-1).status, 'simulated delivery');
run('reminder', { channel: 'email', event: 'event-roundtable', subject: 'Reminder', body: 'Roundtable fixture', due: later });
run('cancel', { campaign: state.messages.at(-1).campaign });
assert.equal(state.messages.at(-1).status, 'canceled');
run('welcome', { template: 'template-welcome' });
run('contact', { name: 'Dev Test', email: 'dev@example.test', sms: '+12025550199', plan: 'Community' });
const member = state.members.at(-1);
assert.throws(() => run('contact', { ...member, email: 'dev@example.org' }), /Use only/);
run('consent', { member: member.id, channel: 'email', allowed: true });
run('consent', { member: member.id, channel: 'email', allowed: true });
assert.equal(state.messages.filter(m => m.label === 'Welcome').length, 1);
assert.throws(() => apply(state, { id: 'audit', role: 'Auditor' }, 'send', {}), /Permission/);
assert.deepEqual(view(state, { id: 'audit', role: 'Auditor' }).members, []);
assert.equal(state.audit.find(row => row.kind === 'inbound').target, 'rs-101');
console.log('PASS: groups, segments, simulated delivery, opt-out before scheduled dispatch, cancellation, reminders, one-time consent-aware welcome, and audit scope');

const origin = 'https://admin-crm-dev.righteoussociety.org';
const team = 'fixture.cloudflareaccess.com';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'fixture', alg: 'RS256' };
const issue = (sub, audience, mfa = true, age = 30) => new SignJWT({ amr: mfa ? ['mfa'] : ['pwd'], auth_time: Math.floor(Date.now()/1000) - age })
  .setProtectedHeader({ alg: 'RS256', kid: 'fixture' }).setIssuer('https://' + team).setAudience(audience).setSubject(sub).setExpirationTime('5m').sign(privateKey);
const bundle = await build({ entryPoints: ['admin-crm/worker.mjs'], bundle: true, format: 'esm', write: false, external: ['cloudflare:workers'] });
const mf = new Miniflare(convertV4MiniflareOptions({ workers: [{
  name: 'crm', modules: true, compatibilityDate: '2026-12-01', script: bundle.outputFiles[0].text,
  d1Databases: ['CRM_DB'], bindings: { SIMULATED_CRM_ENABLED: 'true', ACCESS_TEAM_DOMAIN: team, ACCESS_AUDIENCE: 'crm' },
  outboundService: request => {
    assert.equal(request.url, 'https://' + team + '/cdn-cgi/access/certs');
    return Response.json({ keys: [jwk] });
  },
}, {
  name: 'member-fixture', modules: true, compatibilityDate: '2026-12-01',
  script: 'export default { fetch(request, env) { return env.MEMBER_CRM.fetch(request); } };',
  serviceBindings: { MEMBER_CRM: { name: 'crm', entrypoint: 'MemberCrm' } },
}]}));
try {
  const db = await mf.getD1Database('CRM_DB');
  for (const file of ['0001_crm.sql', '0002_records.sql']) {
    for (const sql of readFileSync('admin-crm/' + file, 'utf8').split(';').map(x => x.trim()).filter(Boolean)) await db.prepare(sql).run();
  }
  await db.prepare('INSERT INTO staff VALUES (?, ?, ?, 1), (?, ?, ?, 1)').bind('staff-a','sub-a','Administrator','staff-b','sub-b','Auditor').run();
  const admin = await issue('sub-a', 'crm'), auditor = await issue('sub-b', 'crm');
  const request = (token, method = 'GET', body, originHeader = origin) => mf.dispatchFetch(origin + '/api/state', {
    method, headers: { ...(token && { 'Cf-Access-Jwt-Assertion': token }), 'Content-Type': 'application/json', Origin: originHeader },
    ...(body && { body: JSON.stringify(body) }),
  });
  for (const token of [null, await issue('sub-a', 'wrong'), await issue('sub-a', 'crm', false), await issue('sub-a', 'crm', true, 901)]) {
    assert.equal((await request(token)).status,401);
  }
  assert.equal((await request(await issue('unknown','crm'))).status,403);
  assert.equal((await mf.dispatchFetch('https://alternate.example/', { headers: { 'Cf-Access-Jwt-Assertion': admin } })).status,404);
  const action = { revision: 0, kind: 'send', input: { channel: 'sms', audience:'rs-101', body:'Worker fixture' } };
  assert.equal((await request(admin,'POST',action,'https://foreign.example')).status,403);
  assert.equal((await request(auditor,'POST',action)).status,403);
  const concurrent = await Promise.all([request(admin,'POST',action),request(admin,'POST',action)]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(), [200,409]);
  const record = await (await request(admin)).json();
  assert.equal(record.messages.length,1);
  assert.equal(record.audit.length,1);
  const limited = await (await request(auditor)).json();
  assert.equal(limited.members.length,0);
  assert.equal(limited.messages.length,0);
  assert.equal(limited.audit.length,1);
  assert.equal((await mf.dispatchFetch(origin + '/member', { method: 'POST' })).status, 401);
  const bridge = await mf.getWorker('member-fixture');
  const member = input => bridge.fetch('https://internal.crm/member', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'fixture-member', name: 'Invited Fixture', ...input }),
  });
  assert.equal((await member({})).status, 200);
  assert.equal((await member({})).status, 200);
  assert.equal((await member({ channel: 'sms', allowed: true })).status, 409);
  let crm = await (await request(admin)).json();
  assert.equal(crm.members.filter(m => m.id === 'portal:fixture-member').length, 1);
  const send = (kind, input, revision) => request(admin,'POST',{ kind, input, revision });
  assert.equal((await send('plan', { id: 'mentor', label: 'Mentor' }, crm.revision)).status, 200);
  crm = await (await request(admin)).json();
  assert.equal((await send('contact', { id: 'portal:fixture-member', name: 'Invited Fixture', email: 'invite@example.test', sms: '+12025550198', plan: 'mentor' }, crm.revision)).status, 200);
  assert.equal((await (await member({ channel: 'sms', allowed: true })).json()).sms.allowed, true);
  crm = await (await request(admin)).json();
  assert.equal((await send('send', { channel: 'sms', audience: 'plan:mentor', body: 'Fixture plan message', due: new Date(Date.now()+60000).toISOString() }, crm.revision)).status, 200);
  assert.equal((await (await member({ channel: 'sms', allowed: false })).json()).sms.allowed, false);
  crm = await (await request(admin)).json();
  assert.ok(crm.consent.some(record => record.member === 'portal:fixture-member' && record.source === 'Member account' && !record.allowed));
  assert.ok(crm.messages.some(record => record.member === 'portal:fixture-member' && record.status === 'scheduled'));
  await db.prepare("UPDATE crm_records SET body=json_set(body,'$.due',?) WHERE collection='messages' AND json_extract(body,'$.member')=?").bind('2026-01-01T00:00:00.000Z','portal:fixture-member').run();
  assert.equal((await send('run', {}, crm.revision)).status, 200);
  crm = await (await request(admin)).json();
  assert.ok(crm.messages.some(record => record.member === 'portal:fixture-member' && record.status === 'suppressed'));
  assert.ok((await db.prepare("SELECT count(*) AS total FROM crm_records WHERE collection='consent'").first()).total > 5);
  assert.equal((await db.prepare("SELECT count(*) AS total FROM rehearsal_state").first()).total, 0);
  await db.prepare('UPDATE staff SET active=0 WHERE id=?').bind('staff-a').run();
  assert.equal((await request(admin)).status,403);
  console.log('PASS: signed Access identity, MFA, host and origin guards, inactive staff, least privilege, D1 race protection, and durable audit, private member binding, idempotent onboarding, consent, and dynamic plans');
} finally { await mf.dispose(); }
