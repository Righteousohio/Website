import { initialState } from './model.mjs';

const collections = ['members', 'consent', 'groups', 'templates', 'events', 'messages', 'audit', 'plans'];
const maxState = 500_000;

export async function current(db) {
  const [metadata, rows, legacy] = await db.batch([
    db.prepare('SELECT revision, initialized FROM crm_revision WHERE id = 1'),
    db.prepare('SELECT collection, body FROM crm_records ORDER BY collection, position'),
    db.prepare('SELECT body FROM rehearsal_state WHERE id = 1'),
  ]);
  const marker = metadata.results[0];
  const state = initialState();
  if (!marker.initialized) {
    if (legacy.results.length) {
      Object.assign(state, JSON.parse(legacy.results[0].body));
      state.audit.reverse();
    }
    return { revision: marker.revision, state, snapshot: null };
  }
  for (const collection of collections) state[collection] = [];
  for (const row of rows.results) {
    const value = JSON.parse(row.body);
    if (row.collection === 'settings') state.welcome = value;
    else state[row.collection].push(value);
  }
  return { revision: marker.revision, state, snapshot: JSON.stringify(state) };
}

export async function save(db, row, state, staffCheck, request) {
  if (JSON.stringify(state).length > maxState) throw new Error('Fictional storage limit reached.');
  const gate = 'EXISTS (SELECT 1 FROM crm_revision WHERE id = 1 AND revision = ?)' + (staffCheck
    ? ' AND EXISTS (SELECT 1 FROM staff WHERE id = ? AND identity_subject = ? AND role = ? AND active = 1 AND unixepoch() < ?)' : '');
  const values = [row.revision, ...(staffCheck ?? [])];
  const previous = row.snapshot ? JSON.parse(row.snapshot) : null;
  const batches = [];
  for (const collection of [...collections, 'settings']) {
    const entries = collection === 'settings' ? [state.welcome] : state[collection];
    const prior = collection === 'settings' && previous ? [previous.welcome] : previous?.[collection];
    const appendOnly = ['consent', 'audit'].includes(collection);
    const start = appendOnly && prior ? prior.length : 0;
    if (prior && JSON.stringify(entries) === JSON.stringify(prior)) continue;
    const changed = entries.slice(start).flatMap((entry, index) => {
      const position = start + index;
      if (prior && JSON.stringify(entry) === JSON.stringify(prior[position])) return [];
      return [[position, JSON.stringify(entry)]];
    });
    if (prior && entries.length < prior.length) {
      batches.push(db.prepare(`DELETE FROM crm_records WHERE collection = ? AND position >= ? AND ${gate}`).bind(collection, entries.length, ...values));
    }
    if (changed.length) batches.push(db.prepare(`
      INSERT INTO crm_records (collection, position, body)
      SELECT ?, json_extract(value, '$[0]'), json(json_extract(value, '$[1]'))
      FROM json_each(?) WHERE ${gate}
      ON CONFLICT(collection, position) DO UPDATE SET body=excluded.body
    `).bind(collection, JSON.stringify(changed), ...values));
  }
  if (request) batches.push(db.prepare(`
    INSERT INTO crm_requests (actor, request_key, fingerprint)
    SELECT ?, ?, ? WHERE ${gate}
  `).bind(request.actor, request.key, request.fingerprint, ...values));
  batches.push(db.prepare(`UPDATE crm_revision SET revision = revision + 1, initialized = 1 WHERE id = 1 AND ${gate}`).bind(...values));
  const results = await db.batch(batches);
  return results.at(-1).meta.changes === 1;
}
