import { createRemoteJWKSet, jwtVerify } from 'jose';
import { apply, canApply, grants, initialState, view } from './model.mjs';

const origin = 'https://admin-crm-dev.righteoussociety.org';
const keySets = new Map();
const system = { id: 'scheduled-simulator', role: 'Administrator' };
const maxState = 500_000;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

async function staffIdentity(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN || '') || !env.ACCESS_AUDIENCE) return null;
  const issuer = 'https://' + env.ACCESS_TEAM_DOMAIN;
  try {
    if (!keySets.has(issuer)) keySets.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)));
    const { payload } = await jwtVerify(token, keySets.get(issuer), {
      issuer, audience: env.ACCESS_AUDIENCE, algorithms: ['RS256'], requiredClaims: ['sub', 'exp'],
    });
    const now = Math.floor(Date.now() / 1000);
    // Require signed, recent MFA evidence. Access policy membership alone does not supply this evidence.
    if (!Array.isArray(payload.amr) || !payload.amr.includes('mfa') ||
        !Number.isInteger(payload.auth_time) || payload.auth_time > now || now - payload.auth_time > 900) return null;
    return { subject: payload.sub, expires: payload.exp };
  } catch {
    return null;
  }
}

async function current(db) {
  return await db.prepare('SELECT revision, body FROM rehearsal_state WHERE id = 1').first();
}

async function mutate(db, actor, kind, input, revision, identity) {
  const row = await current(db);
  if (revision !== undefined && revision !== (row?.revision ?? 0)) return json({ error: 'State changed. Reload before retrying.' }, 409);
  const state = row ? JSON.parse(row.body) : initialState();
  const at = new Date().toISOString();
  if (actor === system && !state.messages.some(m => m.status === 'scheduled' && m.due <= at)) return json({ ok: true });
  try {
    apply(state, actor, kind, input, at);
  } catch (error) {
    return json({ error: error.message }, 400);
  }
  const body = JSON.stringify(state);
  if (body.length > maxState) return json({ error: 'Fictional rehearsal storage limit reached.' }, 409);
  // Check staff status and revision in the same write as the mutation and audit entry.
  const check = actor === system ? '1 = 1' : 'EXISTS (SELECT 1 FROM staff WHERE id = ? AND identity_subject = ? AND role = ? AND active = 1 AND unixepoch() < ?)';
  const auth = actor === system ? [] : [actor.id, identity.subject, actor.role, identity.expires];
  const result = row
    ? await db.prepare(`UPDATE rehearsal_state SET revision = revision + 1, body = ? WHERE id = 1 AND revision = ? AND ${check}`).bind(body, row.revision, ...auth).run()
    : await db.prepare(`INSERT OR IGNORE INTO rehearsal_state (id, revision, body) SELECT 1, 1, ? WHERE ${check}`).bind(body, ...auth).run();
  if (!result.meta.changes) return json({ error: 'State or access changed. Reload before retrying.' }, 409);
  return json({ revision: (row?.revision ?? 0) + 1, ...view(state, actor) });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== origin || env.SIMULATED_CRM_ENABLED !== 'true' || !env.CRM_DB) return json({ error: 'Unavailable' }, 404);
    const identity = await staffIdentity(request, env);
    if (!identity) return json({ error: 'Verified staff MFA required' }, 401);
    const actor = await env.CRM_DB.prepare('SELECT id, role FROM staff WHERE identity_subject = ? AND active = 1').bind(identity.subject).first();
    if (!actor || !Object.hasOwn(grants, actor.role)) return json({ error: 'Staff access required' }, 403);
    if (url.pathname === '/api/state' && request.method === 'GET') {
      const row = await current(env.CRM_DB);
      return json({ revision: row?.revision ?? 0, ...view(row ? JSON.parse(row.body) : initialState(), actor) });
    }
    if (url.pathname === '/api/state' && request.method === 'POST') {
      if (request.headers.get('Origin') !== origin) return json({ error: 'Same-origin request required' }, 403);
      if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return json({ error: 'JSON required' }, 415);
      const reader = request.body?.getReader();
      if (!reader) return json({ error: 'Invalid request' }, 400);
      let size = 0, raw = '';
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) { await reader.cancel(); return json({ error: 'Request too large' }, 413); }
        raw += decoder.decode(value, { stream: true });
      }
      let body;
      try { body = JSON.parse(raw + decoder.decode()); } catch { return json({ error: 'Invalid JSON' }, 400); }
      if (!body || !Number.isSafeInteger(body.revision) || typeof body.kind !== 'string' || !body.input || typeof body.input !== 'object') return json({ error: 'Invalid request' }, 400);
      if (!canApply(actor, body.kind)) return json({ error: 'Permission denied' }, 403);
      return mutate(env.CRM_DB, actor, body.kind, body.input, body.revision, identity);
    }
    if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return json({ error: 'Unavailable' }, 404);
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return new Response(asset.body, { status: asset.status, headers });
  },
  async scheduled(_event, env) {
    if (env.SIMULATED_CRM_ENABLED === 'true' && env.CRM_DB) await mutate(env.CRM_DB, system, 'run', {});
  },
};
