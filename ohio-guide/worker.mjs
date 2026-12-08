import { createRemoteJWKSet, jwtVerify } from 'jose';
import { answer, counties, sources, topics } from './catalog.mjs';
import { fixtures, fixtureFindings } from './fixtures.mjs';

const origin = 'https://guide-dev.righteoussociety.org';
const keys = new Map();
const maxBody = 16384;
const limits = { replies: 20, monthlyMicros: 25_000_000, simulatedReplyMicros: 10000 };
const json = (value, status = 200) => Response.json(value, { status, headers: {
  'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
} });

async function authenticate(request, env, now) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN ?? '') || !env.ACCESS_AUDIENCE) return null;
  const issuer = 'https://' + env.ACCESS_TEAM_DOMAIN;
  try {
    if (!keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)));
    const { payload } = await jwtVerify(token, keys.get(issuer), { issuer, audience: env.ACCESS_AUDIENCE, algorithms: ['RS256'], requiredClaims: ['exp','sub'] });
    const person = await env.GUIDE_DB.prepare('SELECT member_key,role FROM guide_people WHERE subject=? AND active=1').bind(payload.sub).first();
    if (!person) return null;
    const staff = person.role !== 'member';
    if (staff && (!Array.isArray(payload.amr) || !payload.amr.includes('mfa') || !Number.isInteger(payload.auth_time) ||
      payload.auth_time > now || now - payload.auth_time > 900)) return null;
    return { key: person.member_key, role: person.role };
  } catch { return null; }
}

async function read(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(maxBody);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return buffer.subarray(0,size);
    if (size + value.length > maxBody) { await reader.cancel(); return null; }
    buffer.set(value,size);
    size += value.length;
  }
}

async function published(db) {
  const { results } = await db.prepare(`
    SELECT p.source_id, v.enabled FROM guide_publications p JOIN guide_versions v ON v.id=p.version_id
    WHERE p.id IN (SELECT max(id) FROM guide_publications GROUP BY source_id)
  `).all();
  return Object.keys(sources).filter(id => results.find(row => row.source_id === id)?.enabled !== 0);
}

async function staffRoutes(request, url, env, person, input, now) {
  const db = env.GUIDE_DB;
  if (person.role === 'member') return json({ error: 'Staff access required.' },403);
  if (request.method === 'GET' && url.pathname === '/api/admin') {
    const [versions, publications, usage] = await db.batch([
      db.prepare('SELECT id,source_id,enabled,author,created FROM guide_versions ORDER BY id DESC LIMIT 100'),
      db.prepare('SELECT source_id,version_id,reviewer,created FROM guide_publications ORDER BY id DESC LIMIT 100'),
      db.prepare('SELECT month,count(*) AS replies,sum(cost_micros) AS reserved_micros FROM guide_usage GROUP BY month ORDER BY month DESC LIMIT 12'),
    ]);
    return json({ versions:versions.results, publications:publications.results, usage:usage.results, enabled:await published(db), limits });
  }
  if (url.pathname !== '/api/admin' || request.method !== 'POST' || !input) return json({ error:'Unavailable' },404);
  if (input.action === 'draft' && person.role === 'editor' && Object.hasOwn(sources,input.source) && typeof input.enabled === 'boolean') {
    await db.prepare('INSERT INTO guide_versions (source_id,enabled,author,created) VALUES (?,?,?,?)').bind(input.source,Number(input.enabled),person.key,now).run();
    return json({ ok:true },201);
  }
  if (input.action === 'publish' && person.role === 'reviewer' && Number.isSafeInteger(input.version)) {
    const result = await db.prepare(`
      INSERT INTO guide_publications(source_id,version_id,reviewer,created)
      SELECT source_id,id,?,? FROM guide_versions WHERE id=? AND author<>?
    `).bind(person.key,now,input.version,person.key).run();
    return result.meta.changes ? json({ ok:true }) : json({ error:'Independent version review required.' },409);
  }
  // Republishing a previously approved version restores it and records a new publication entry.
  if (input.action === 'rollback' && person.role === 'reviewer' && Number.isSafeInteger(input.version)) {
    const result = await db.prepare(`
      INSERT INTO guide_publications(source_id,version_id,reviewer,created)
      SELECT source_id,id,?,? FROM guide_versions WHERE id=? AND author<>?
        AND EXISTS (SELECT 1 FROM guide_publications WHERE version_id=guide_versions.id)
    `).bind(person.key,now,input.version,person.key).run();
    return result.meta.changes ? json({ ok:true }) : json({ error:'No previously published version.' },409);
  }
  return json({ error:'Action not permitted.' },403);
}

async function upload(request, env, person, now) {
  const db = env.GUIDE_DB;
  const bytes = await read(request);
  if (!bytes) return json({ error:'Missing or oversized sample.' },413);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('');
  const file = Object.entries(fixtures).find(([,fixture]) => fixture.sha256 === hash)?.[0];
  const expectedType = file?.endsWith('.pdf') ? 'application/pdf' : 'image/png';
  if (!file || request.headers.get('Content-Type') !== expectedType) return json({ error:'Only exact bundled fictional PDF and PNG files are accepted.' },415);
  if (!/^[a-f0-9]{64}$/i.test(env.GUIDE_FIXTURE_KEY_HEX ?? '')) return json({ error:'Fixture storage unavailable.' },503);
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(env.GUIDE_FIXTURE_KEY_HEX.match(/../g), value => parseInt(value,16)), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const id = crypto.randomUUID();
  const sealed = await crypto.subtle.encrypt({ name:'AES-GCM',iv,additionalData:new TextEncoder().encode(person.key + ':' + id) },key,bytes);
  const encoded = btoa(String.fromCharCode(...iv,...new Uint8Array(sealed)));
  const result = await db.prepare(`
    INSERT INTO guide_fixtures(id,owner,kind,encrypted,expires)
    SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM guide_fixtures WHERE owner=? AND expires>?) < 3
  `).bind(id,person.key,file,encoded,now+86400,person.key,now).run();
  if (!result.meta.changes) return json({ error:'Fictional sample quota reached.' },429);
  return json({ id, ...fixtureFindings, review:answer({topic:'paperwork'},await published(db),now*1000) },201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== origin || env.GUIDE_DEMO_ENABLED !== 'true' || !env.GUIDE_DB) return json({ error:'Unavailable' },404);
    const now = Math.floor(Date.now()/1000);
    const person = await authenticate(request,env,now);
    if (!person) return json({ error:'Verified preview identity required.' },401);
    const method = request.method;
    if (method !== 'GET' && request.headers.get('Origin') !== origin) return json({ error:'Same-origin request required.' },403);
    const isAdmin = url.pathname.startsWith('/api/admin');
    if (url.pathname.startsWith('/api/') && !isAdmin && person.role !== 'member') return json({ error:'Member-only resource.' },403);
    if (url.pathname === '/api/fixture' && method === 'POST') return upload(request,env,person,now);
    const fixtureId = url.pathname.match(/^\/api\/fixture\/([a-f0-9-]{36})$/)?.[1];
    if (fixtureId && method === 'DELETE') {
      const result = await env.GUIDE_DB.prepare('DELETE FROM guide_fixtures WHERE id=? AND owner=?').bind(fixtureId,person.key).run();
      return result.meta.changes ? json({ deleted:true }) : json({ error:'Sample unavailable.' },404);
    }
    if (url.pathname === '/api/fixture' && method === 'GET') {
      const { results } = await env.GUIDE_DB.prepare('SELECT id,kind,expires FROM guide_fixtures WHERE owner=? AND expires>? ORDER BY expires DESC LIMIT 3').bind(person.key,now).all();
      return json({ fixtures:results });
    }

    let input;
    if (method === 'POST') {
      if (request.headers.get('Content-Type') !== 'application/json') return json({error:'JSON required.'},415);
      try {
        const bytes = await read(request);
        if (!bytes) return json({error:'Body unavailable.'},413);
        input = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      } catch { return json({error:'Invalid request.'},400); }
    }
    if (isAdmin) return staffRoutes(request,url,env,person,input,now);
    if (url.pathname === '/api/answer' && method === 'POST') {
      if (!input || typeof input.topic !== 'string' || typeof input.county !== 'string' || typeof input.jurisdiction !== 'string' ||
          typeof input.note !== 'string' || input.note.length > 400 || (input.county && !counties.includes(input.county)) ||
          Object.keys(input).some(key => !['topic','county','jurisdiction','note'].includes(key))) return json({error:'Invalid topic request.'},400);
      const result = answer(input,await published(env.GUIDE_DB),now*1000);
      // Emergency referrals and safety fallbacks are never gated by a usage quota.
      if (result.status !== 'educational') return json(result);
      const month = new Date(now*1000).toISOString().slice(0,7);
      const reserve = await env.GUIDE_DB.prepare(`
        INSERT INTO guide_usage(id,owner,month,cost_micros)
        SELECT ?,?,?,? WHERE (SELECT count(*) FROM guide_usage WHERE owner=? AND month=?)<?
        AND (SELECT coalesce(sum(cost_micros),0) FROM guide_usage WHERE month=?) + ? <= ?
      `).bind(crypto.randomUUID(),person.key,month,limits.simulatedReplyMicros,person.key,month,limits.replies,
        month,limits.simulatedReplyMicros,limits.monthlyMicros).run();
      return reserve.meta.changes ? json(result) : json({error:'The simulated usage allowance has been reached.'},429);
    }
    if (url.pathname === '/api/role' && method === 'GET') return json({ role:person.role, topics });
    if (method !== 'GET' || url.pathname.startsWith('/api/')) return json({error:'Unavailable'},404);
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    headers.set('Cache-Control','private, no-store');
    headers.set('X-Content-Type-Options','nosniff');
    headers.set('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    headers.set('X-Robots-Tag','noindex, nofollow');
    return new Response(asset.body,{ status:asset.status,headers });
  },
  async scheduled(_event, env) {
    if (env.GUIDE_DEMO_ENABLED === 'true' && env.GUIDE_DB) {
      await env.GUIDE_DB.prepare('DELETE FROM guide_fixtures WHERE expires<=?').bind(Math.floor(Date.now()/1000)).run();
    }
  },
};
