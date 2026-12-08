import { initialState, grants, view } from './model.mjs';

const sectionScope = { members: 'directory', messages: 'messages', audit: 'audit' };
const smallCollections = ['groups', 'templates', 'events', 'plans', 'settings'];
const size = 20;

export async function readDashboard(db, actor, url) {
  const allowed = grants[actor.role] ?? [];
  const requested = url?.searchParams.get('collection');
  if (requested && (!Object.hasOwn(sectionScope, requested) || !allowed.includes(sectionScope[requested]))) return null;
  const cursor = url?.searchParams.get('cursor');
  const parsed = cursor === null || cursor === undefined ? null : Number(cursor);
  if (parsed !== null && (!/^\d{1,9}$/.test(cursor) || !Number.isSafeInteger(parsed))) throw new Error('Invalid page cursor.');
  const search = (url?.searchParams.get('q') ?? '').trim().toLowerCase();
  const memberId = url?.searchParams.get('member') ?? '';
  if (search.length > 80 || memberId.length > 140) throw new Error('Invalid filter.');
  const types = Object.keys(sectionScope).filter(key => allowed.includes(sectionScope[key]));
  const meta = await db.prepare('SELECT revision, initialized FROM crm_revision WHERE id = 1').first();
  if (!meta.initialized) {
    const legacy = await db.prepare('SELECT body FROM rehearsal_state WHERE id = 1').first();
    const state = legacy ? { ...initialState(), ...JSON.parse(legacy.body) } : initialState();
    if (legacy) state.audit.reverse();
    const result = view(state, actor);
    const pages = {};
    for (const type of types) {
      const list = state[type].map((entry, index) => ({ entry, index })).reverse();

      const filtered = list.filter(({ entry, index }) => {
        if (requested !== type) return true;
        if (parsed !== null && index >= parsed) return false;
        if (type === 'members' && search && !Object.values(entry).some(value => String(value).toLowerCase().includes(search))) return false;
        return type !== 'messages' || !memberId || (entry.member === memberId && entry.medium === 'sms');
      });
      result[type] = filtered.slice(0, size).map(({ entry }) => entry);
      if (type === 'messages') result[type].reverse();
      pages[type] = filtered.length > size ? filtered[size-1].index : null;
    }
    const ids = new Set(result.members.map(member => member.id));
    result.consent = result.consent.filter(row => ids.has(row.member)).slice(-size);
    return { revision: meta.revision, ...result, pages };
  }
  const entries = await db.batch([
    ...types.map(type => {
      let filter = '';
      const values = [type];
      if (requested === type && parsed !== null) { filter += ' AND position < ?'; values.push(parsed); }
      if (requested === 'members' && type === 'members' && search) {
        filter += " AND instr(lower(coalesce(json_extract(body,'$.name'),'') || ' ' || coalesce(json_extract(body,'$.email'),'') || ' ' || coalesce(json_extract(body,'$.sms'),'') || ' ' || coalesce(json_extract(body,'$.id'),'') || ' ' || coalesce(json_extract(body,'$.plan'),'')),?) > 0";
        values.push(search);
      }
      if (requested === 'messages' && type === 'messages' && memberId) {
        filter += " AND json_extract(body,'$.member') = ? AND json_extract(body,'$.medium') = 'sms'";
        values.push(memberId);
      }
      return db.prepare(`SELECT body, position FROM crm_records WHERE collection=? ${filter} ORDER BY position DESC LIMIT ?`).bind(...values, size + 1);
    }),
    ...smallCollections.map(type => {
      const permitted = type === 'settings' ? allowed.includes('settings')
        : type === 'events' ? allowed.includes('messages')
        : type === 'plans' ? allowed.includes('directory') || allowed.includes('settings')
        : allowed.includes('settings') || allowed.includes('messages');
      return db.prepare('SELECT body FROM crm_records WHERE collection = ? AND ? = 1 ORDER BY position LIMIT 100').bind(type, Number(permitted));
    }),
    db.prepare('SELECT revision FROM crm_revision WHERE id=1'),
  ]);
  const result = { actor, allowed, revision: entries.at(-1).results[0].revision, members: [], consent: [], messages: [], audit: [], pages: {}, welcome: null };
  types.forEach((type, i) => {
    const rows = entries[i].results;
    result[type] = rows.slice(0, size).map(row => JSON.parse(row.body));
    if (type === 'messages') result[type].reverse();
    result.pages[type] = rows.length > size ? rows[size-1].position : null;
  });
  smallCollections.forEach((type, i) => {
    const rows = entries[types.length + i].results.map(row => JSON.parse(row.body));
    if (type === 'settings') result.welcome = rows[0] ?? null;
    else result[type] = rows;
  });
  if (result.members.length) {
    const ids = JSON.stringify(result.members.map(member => member.id));
    const results = await db.prepare(`
      SELECT body FROM (
        SELECT body, position, row_number() OVER (
          PARTITION BY json_extract(body,'$.member'),json_extract(body,'$.channel')
          ORDER BY position DESC
        ) AS rank
        FROM crm_records WHERE collection='consent' AND json_extract(body,'$.member') IN (SELECT value FROM json_each(?))
      ) WHERE rank <= 5 ORDER BY position
    `).bind(ids).all();
    result.consent = results.results.map(row => JSON.parse(row.body));
  }
  return result;
}

export async function readUsage(db, now, budget) {
  const month = now.slice(0, 7);
  const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString();
  const row = await db.prepare(`
    WITH stats AS (
      SELECT json_extract(body,'$.status') AS status,
        json_extract(body,'$.cost') AS cost,
        coalesce(json_extract(body,'$.processedAt'),json_extract(body,'$.due')) AS stamp
      FROM crm_records WHERE collection='messages'
    )
    SELECT coalesce(sum(CASE WHEN stamp >= ?1 AND stamp < ?2 AND status='simulated delivery' THEN cost ELSE 0 END),0) AS spent,
      count(*) FILTER (WHERE stamp >= ?1 AND stamp < ?2 AND status='simulated delivery') AS delivered,
      count(*) FILTER (WHERE stamp >= ?1 AND stamp < ?2 AND status IN ('suppressed','budget blocked','failed')) AS blocked,
      count(*) FILTER (WHERE status IN ('scheduled','retry')) AS pending,
      count(*) FILTER (WHERE stamp >= ?1 AND stamp < ?2 AND status='simulated inbound') AS inbound
    FROM stats
  `).bind(month + '-01', next).first();
  return { month, limit: budget.limit, smsRate: budget.smsRate, ...row };
}
