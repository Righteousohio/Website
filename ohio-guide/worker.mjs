import { createRemoteJWKSet, jwtVerify } from 'jose';
import { answer, counties, sources, topics } from './catalog.mjs';
import { fixtureReports } from './fixture-reports.mjs';
import { fixtures, fixtureFindings } from './fixtures.mjs';

import { blockedSources, refreshDue, retrieve, seedTargets, suggestedExcerpts } from './retrieval.mjs';
import { registry, sourceAction } from './retrieval-admin.mjs';
import { formList, resourcePage, reviewBatch, operationsSummary, impactStatements } from './operations.mjs';
import { deleteFixture, expireFixtures } from './deletion.mjs';
import { answerFromEvidence, candidates, settingsFor, simulatedReplyMicros } from './providers.mjs';

const origin = 'https://guide-dev.righteoussociety.org';
const keys = new Map();
const maxBody = 16384;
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
  if (request.method==='GET' && url.pathname==='/api/admin/resources') {
    const page=await resourcePage(db,url);
    return page?json(page):json({error:'Invalid queue filter.'},400);
  }
  if (request.method==='GET' && url.pathname==='/api/admin/operations') return json(await operationsSummary(db,now));
  if (request.method==='POST' && url.pathname==='/api/admin/resources') {
    return input&&await reviewBatch(db,person,input,now)?json({ok:true}):json({error:'Batch not authorized or selected rows require review.'},409);
  }

  if (request.method === 'GET' && url.pathname === '/api/admin') {
    const [versions, publications, usage] = await db.batch([
      db.prepare('SELECT id,source_id,enabled,author,created FROM guide_versions ORDER BY id DESC LIMIT 100'),
      db.prepare('SELECT source_id,version_id,reviewer,created FROM guide_publications ORDER BY id DESC LIMIT 100'),
      db.prepare('SELECT month,count(*) AS replies,sum(cost_micros) AS reserved_micros FROM guide_usage GROUP BY month ORDER BY month DESC LIMIT 12'),
    ]);
    const [targets, passages, modelEvents] = await Promise.all([
      registry(db),
      db.prepare('SELECT rowid AS id,source_id,topic,text,editor,reviewer,verified_at FROM guide_passages ORDER BY rowid DESC LIMIT 100').all(),
      db.prepare('SELECT requested_model,adapter,outcome,count(*) AS count,round(avg(elapsed_ms)) AS mean_ms FROM guide_model_events GROUP BY requested_model,adapter,outcome LIMIT 40').all(),
    ]);
    return json({ versions:versions.results, publications:publications.results, usage:usage.results, enabled:await published(db),
      targets, passages:passages.results, modelEvents:modelEvents.results, settings:await settingsFor(db), candidates });
  }
  if (request.method==='GET' && url.pathname==='/api/admin/source') {
    const item=await db.prepare(`SELECT t.url,f.sha,f.text,f.status,f.retrieved,f.checked FROM guide_fetch_state f
      JOIN guide_crawl_targets t ON t.id=f.source_id WHERE t.id=?`).bind(url.searchParams.get('id')).first();
    return item?json({...item,text:item.text.slice(0,16000),suggestions:suggestedExcerpts(item.text)}):json({error:'Source snapshot unavailable.'},404);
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
  const status=await sourceAction(db,input,person,now,env.GUIDE_SOURCE_FETCH==='true');
  return status<300?json({ok:true},status):json({error:'Source or model action unavailable.'},status);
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
  if(env.GUIDE_SOURCE_FETCH==='true') {
    await seedTargets(db);
    await refreshDue(db,now,undefined,'paperwork','');
  }
  const blocked=await blockedSources(db,now);
  const enabled=(await published(db)).filter(source=>!blocked.has(source));
  return json({ id, ...fixtureFindings, processing:fixtureReports[file], review:answer({topic:'paperwork'},enabled,now*1000) },201);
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
    if (url.pathname==='/api/forms' && method==='GET') return json(await formList(env.GUIDE_DB,now));
    if (url.pathname === '/api/fixture' && method === 'POST') return upload(request,env,person,now);
    const fixtureId = url.pathname.match(/^\/api\/fixture\/([a-f0-9-]{36})$/)?.[1];
    if (fixtureId && method === 'DELETE') {
      const deleted = await deleteFixture(env.GUIDE_DB,fixtureId,person.key,now);
      return deleted ? json({ deleted:true }) : json({ error:'Sample unavailable.' },404);
    }
    if (url.pathname === '/api/fixture' && method === 'GET') {
      const { results } = await env.GUIDE_DB.prepare('SELECT id,kind,expires FROM guide_fixtures WHERE owner=? AND expires>? AND NOT EXISTS (SELECT 1 FROM guide_fixture_deletions d WHERE d.id=guide_fixtures.id) ORDER BY expires DESC LIMIT 3').bind(person.key,now).all();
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
      const db=env.GUIDE_DB;
      const enabled=await published(db);
      const preliminary=answer(input,enabled,now*1000);
      // Screen before any live retrieval or inference. Crisis and scope refusals never use an adapter.
      if (!['educational','coverage-gap'].includes(preliminary.status)) return json(preliminary);
      if(env.GUIDE_SOURCE_FETCH==='true') {
        await seedTargets(db);
        await refreshDue(db,now,undefined,input.topic,input.county);
      }
      const blocked=await blockedSources(db,now);
      const fallback=answer(input,enabled.filter(id=>!blocked.has(id)),now*1000);
      const eligibleTopic=['court-basics','local-resources','paperwork','parenting','coparenting'].includes(input.topic);
      const evidence=eligibleTopic?(await retrieve(db,{topic:input.topic,county:input.county,query:input.note},now))
        .filter(row=>!Object.hasOwn(sources,row.source_id)||enabled.includes(row.source_id)):[];
      if(fallback.status!=='educational'&&!evidence.length) return json(fallback);
      const settings=await settingsFor(db);
      const month=new Date(now*1000).toISOString().slice(0,7);
      const event=crypto.randomUUID();
      const reserve=await db.prepare(`
        INSERT INTO guide_usage(id,owner,month,cost_micros)
        SELECT ?,?,?,? WHERE (SELECT count(*) FROM guide_usage WHERE owner=? AND month=?)<?
        AND (SELECT coalesce(sum(cost_micros),0) FROM guide_usage WHERE month=?) + ? <= ?
      `).bind(event,person.key,month,simulatedReplyMicros,person.key,month,settings.replies,
        month,simulatedReplyMicros,settings.monthly_micros).run();
      if(!reserve.meta.changes) return json({error:'The simulated usage allowance has been reached.'},429);
      const { result,observation }=await answerFromEvidence(input,evidence,settings);
      if(observation) await db.prepare('INSERT INTO guide_model_events VALUES (?,?,?,?,?,?)')
        .bind(event,observation.requested,observation.adapter,observation.elapsed,observation.outcome,now).run();
      const response=result?{...result,legalDisclaimer:fallback.legalDisclaimer??result.legalDisclaimer}:fallback;
      if(response.status==='educational') await db.batch(await impactStatements(db,event,input,response,now,person.key,env.GUIDE_IMPACT_KEY_HEX));
      return json(response);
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
      const now=Math.floor(Date.now()/1000);
      await expireFixtures(env.GUIDE_DB,now);
      await env.GUIDE_DB.batch([
        env.GUIDE_DB.prepare('DELETE FROM guide_model_events WHERE created<?').bind(now-90*86400),
        env.GUIDE_DB.prepare("DELETE FROM guide_impact WHERE month < strftime('%Y-%m',?,'unixepoch','-13 months')").bind(now),
        env.GUIDE_DB.prepare("DELETE FROM guide_impact_contributors WHERE month < strftime('%Y-%m',?,'unixepoch','-13 months')").bind(now),
      ]);
      if(env.GUIDE_SOURCE_FETCH==='true') {
        await seedTargets(env.GUIDE_DB);
        await refreshDue(env.GUIDE_DB,now);
      }
    }
  },
};
