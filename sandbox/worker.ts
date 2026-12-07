import { handleAuth0Development, purgeAuth0Development, type Auth0Env } from './auth0';

type Env = Auth0Env & { MEMBER_SANDBOX?: string };
type Actor = { id: string; display_name: string; paid_through: number | null };

const prefix = '/api/member-sandbox';
const cookieName = 'rs_sandbox';
const accounts = ['community', 'premium', 'expired'];
const replyLimit = 20;
const monthlyBudget = 25_000_000;
const reservedPerReply = 10_000;
const retentionSeconds = 90 * 24 * 60 * 60;
const sessionSeconds = 60 * 60;
const topics = new Map([
  ['handoff', 'Try a predictable handoff routine. Agree on the time, place, and essentials your child needs to bring.'],
  ['reconnect', 'Choose an activity your child already enjoys. Let them decide what to share and make time to listen.'],
  ['local-support', 'Ask a nearby library or family resource center about programs for fathers and caregivers.'],
]);

function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (cookie) headers.set('Set-Cookie', cookie);
  return Response.json(data, { status, headers });
}

async function digest(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sessionToken(request: Request) {
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)rs_sandbox=([a-f\d-]{36})(?:;|$)/)?.[1];
}

function cookie(token: string, ttl: number) {
  return `${cookieName}=${token}; Path=${prefix}; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Strict`;
}

async function readSmallObject(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 512) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const parsed = JSON.parse(text + decoder.decode());
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function purgeExpired(db: D1Database, now: number) {
  await db.batch([
    db.prepare('DELETE FROM sandbox_sessions WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM sandbox_conversations WHERE expires_at <= ?').bind(now),
  ]);
}

async function handle(request: Request, env: Env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(prefix + '/') || env.MEMBER_SANDBOX !== 'enabled' ||
      !['localhost', '127.0.0.1'].includes(url.hostname)) {
    return json({ error: 'Not found.' }, 404);
  }
  const route = url.pathname.slice(prefix.length);
  const { method } = request;
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    return json({ error: 'Same-origin request required.' }, 403);
  }
  const now = Math.floor(Date.now() / 1000);
  const token = sessionToken(request);
  const session = token ? await digest(token) : null;
  const db = env.DB;

  if (method === 'POST' && route === '/session') {
    const body = await readSmallObject(request);
    if (!body || Object.keys(body).length !== 1 || typeof body.account !== 'string' || !accounts.includes(body.account)) {
      return json({ error: 'Choose one of the fictional accounts.' }, 400);
    }
    const next = crypto.randomUUID();
    await db.batch([
      db.prepare('DELETE FROM sandbox_sessions WHERE digest = ?').bind(session),
      db.prepare('INSERT INTO sandbox_sessions VALUES (?, ?, ?)').bind(await digest(next), body.account, now + sessionSeconds),
    ]);
    return json({ signedIn: true }, 200, cookie(next, sessionSeconds));
  }

  if (method === 'DELETE' && route === '/session') {
    if (session) await db.prepare('DELETE FROM sandbox_sessions WHERE digest = ?').bind(session).run();
    return json({ signedIn: false }, 200, cookie('', 0));
  }

  const actor = session && await db.prepare(`
    SELECT f.id, f.display_name, f.paid_through FROM fixture_members f
    JOIN sandbox_sessions s ON s.member_id = f.id WHERE s.digest = ? AND s.expires_at > ?
  `).bind(session, now).first<Actor>();
  if (!actor) return json({ error: 'Choose a fictional account to sign in.' }, 401);
  const premium = actor.paid_through !== null && actor.paid_through > now;

  if (method === 'GET' && route === '/session') {
    return json({ displayName: actor.display_name, premium });
  }

  if (method === 'GET' && ['/conversations', '/export'].includes(route)) {
    if (route !== '/export' && !premium) return json({ error: 'Active premium membership required.' }, 403);
    await purgeExpired(db, now);
    const { results } = await db.prepare(`
      SELECT id, topic, reply, expires_at FROM sandbox_conversations
      WHERE member_id = ? AND expires_at > ? ORDER BY expires_at DESC
    `).bind(actor.id, now).all();
    return json({ conversations: results });
  }

  if (method === 'DELETE' && /^\/conversations\/[a-f\d-]{36}$/.test(route)) {
    const result = await db.prepare(
      'DELETE FROM sandbox_conversations WHERE id = ? AND member_id = ? AND expires_at > ?',
    ).bind(route.slice('/conversations/'.length), actor.id, now).run();
    return result.meta.changes ? json({ deleted: true }) : json({ error: 'Conversation not found.' }, 404);
  }

  if (method === 'POST' && route === '/reply') {
    if (!premium) return json({ error: 'Active premium membership required.' }, 403);
    const body = await readSmallObject(request);
    if (!body || Object.keys(body).length !== 2 || typeof body.topic !== 'string' || typeof body.save !== 'boolean') {
      return json({ error: 'Choose a sample topic and specify whether to save it.' }, 400);
    }
    const reply = topics.get(body.topic);
    if (!reply) return json({ error: 'Choose a sample topic.' }, 400);

    const id = crypto.randomUUID();
    const month = new Date(now * 1000).toISOString().slice(0, 7);
    const statements = [db.prepare(`
      INSERT INTO sandbox_replies (id, member_id, month, reserved_microusd)
      SELECT ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1 FROM sandbox_sessions s JOIN fixture_members f ON f.id = s.member_id
        WHERE s.digest = ? AND s.expires_at > ? AND f.id = ? AND f.paid_through > ?
      )
      AND (SELECT count(*) FROM sandbox_replies WHERE member_id = ? AND month = ?) < ?
      AND (SELECT coalesce(sum(reserved_microusd), 0) FROM sandbox_replies WHERE month = ?) + ? <= ?
    `).bind(id, actor.id, month, reservedPerReply, session, now, actor.id, now,
      actor.id, month, replyLimit, month, reservedPerReply, monthlyBudget)];

    if (body.save) {
      statements.push(db.prepare(`
        INSERT INTO sandbox_conversations (id, member_id, topic, reply, expires_at)
        SELECT id, member_id, ?, ?, ? FROM sandbox_replies WHERE id = ?
      `).bind(body.topic, reply, now + retentionSeconds, id));
    }
    const [reservation] = await db.batch(statements);
    if (!reservation.meta.changes) return json({ error: 'Reply unavailable. Membership or a monthly limit may have changed.' }, 429);
    return json({ reply, saved: body.save });
  }

  return json({ error: 'Not found.' }, 404);
}

export default {
  async fetch(request, env) {
    try {
      if (new URL(request.url).pathname.startsWith('/auth/')) return await handleAuth0Development(request, env);
      return await handle(request, env);
    } catch {
      return json({ error: 'The local sandbox is temporarily unavailable.' }, 500);
    }
  },
  async scheduled(_event, env) {
    const now = Math.floor(Date.now() / 1000);
    if (env.MEMBER_SANDBOX === 'enabled') await purgeExpired(env.DB, now);
    if (env.AUTH0_DEV_ENABLED === 'true') await purgeAuth0Development(env.DB, now);
  },
} satisfies ExportedHandler<Env>;
