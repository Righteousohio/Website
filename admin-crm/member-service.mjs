import { channels, eligible, queueWelcome } from './model.mjs';
import { current, save } from './store.mjs';

const respond = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const statuses = (state, member) => Object.fromEntries(channels.map(channel => [channel, {
  allowed: eligible(state, member, channel),
  available: Boolean(member[channel]),
}]));

export async function memberRequest(db, request) {
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/member') return respond({ error: 'Unavailable' }, 404);
  const input = await request.json().catch(() => null);
  if (!input || typeof input.id !== 'string' || !/^[\w-]{1,128}$/.test(input.id) ||
      typeof input.name !== 'string' || !input.name.trim() || input.name.length > 60 ||
      (input.channel !== undefined && (!channels.includes(input.channel) || typeof input.allowed !== 'boolean'))) {
    return respond({ error: 'Invalid member request' }, 400);
  }
  const id = 'portal:' + input.id;
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await current(db);
    const { state } = row;
    const now = new Date().toISOString();
    let member = state.members.find(item => item.id === id);
    const actor = 'member:' + input.id;
    if (!member) {
      member = { id, name: input.name, email: '', sms: '', plan: 'Community', welcomePending: state.welcome };
      state.members.push(member);
      state.audit.push({ actor, kind: 'member-enrolled', target: id, at: now });
    } else if (input.channel === undefined) {
      return respond(statuses(state, member));
    }
    if (input.channel !== undefined) {
      if (input.allowed && !member[input.channel]) return respond({ error: 'A fictional contact must be on file to opt in.' }, 409);
      state.consent.push({
        member: member.id, channel: input.channel, allowed: input.allowed, at: now,
        source: 'Member account', version: 'demo-v1',
      });
      state.audit.push({ actor, kind: 'member-preference', target: member.id, at: now });
      if (input.allowed) queueWelcome(state, member, input.channel, now, actor);
    }
    if (await save(db, row, state)) return respond(statuses(state, member));
  }
  return respond({ error: 'CRM changed. Retry.' }, 409);
}
