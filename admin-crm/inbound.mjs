import { apply } from './model.mjs';
import { current, save } from './store.mjs';

const encoder = new TextEncoder();
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const actor = { id: 'signed-sms-fixture', role: 'Administrator' };

export async function receiveFixture(db, request, secret, now = Date.now()) {
  if (new URL(request.url).pathname !== '/fixture/sms' || request.method !== 'POST' || typeof secret !== 'string' || secret.length < 32) {
    return json({ error: 'Unavailable' }, 404);
  }
  const timestamp = request.headers.get('X-CRM-Timestamp') ?? '';
  const signature = request.headers.get('X-CRM-Signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || Math.abs(now - Number(timestamp) * 1000) > 300_000 || !/^[a-f\d]{64}$/.test(signature)) {
    return json({ error: 'Invalid signature' }, 401);
  }
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Invalid event' }, 400);
  const buffer = new Uint8Array(4096);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > buffer.length) {
      await reader.cancel();
      return json({ error: 'Event too large' }, 413);
    }
    buffer.set(value, size);
    size += value.length;
  }
  const prefix = encoder.encode(timestamp + '.');
  const signed = new Uint8Array(prefix.length + size);
  signed.set(prefix);
  signed.set(buffer.subarray(0, size), prefix.length);
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('HMAC', key, Uint8Array.from(signature.match(/../g), pair => parseInt(pair, 16)), signed);
  if (!valid) return json({ error: 'Invalid signature' }, 401);

  let input;
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))); }
  catch { return json({ error: 'Invalid event' }, 400); }
  if (!input || !/^fixture-[a-z\d-]{1,80}$/.test(input.id) ||
      !/^\+120255501\d{2}$/.test(input.from) || typeof input.body !== 'string' ||
      !input.body.trim() || input.body.length > 500) return json({ error: 'Invalid event' }, 400);

  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer.subarray(0, size))), byte => byte.toString(16).padStart(2, '0')).join('');
  for (let attempt = 0; attempt < 3; attempt++) {
    // Read the revision before checking replay. If another request commits between
    // these reads and the receipt insert, the atomic revision guard rejects this write.
    const row = await current(db);
    const existing = await db.prepare('SELECT fingerprint FROM crm_requests WHERE actor=? AND request_key=?').bind(actor.id, input.id).first();
    if (existing) return existing.fingerprint === fingerprint ? json({ accepted: true }) : json({ error: 'Event conflict' }, 409);
    const member = row.state.members.find(member => member.sms === input.from);
    if (member) apply(row.state, actor, 'inbound', { member: member.id, body: input.body }, new Date(now).toISOString());
    if (await save(db, row, row.state, undefined, { actor: actor.id, key: input.id, fingerprint })) return json({ accepted: true });
  }
  return json({ error: 'Retry event' }, 409);
}
