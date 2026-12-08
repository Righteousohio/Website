// Tombstones contain opaque fixture IDs, never actor IDs or document data.
export async function deleteFixture(db,id,owner,now) {
  const results=await db.batch([
    db.prepare(`INSERT OR IGNORE INTO guide_fixture_deletions(id,deleted)
      SELECT id,? FROM guide_fixtures WHERE id=? AND owner=?`).bind(now,id,owner),
    db.prepare('DELETE FROM guide_fixtures WHERE id=? AND owner=?').bind(id,owner),
  ]);
  return results[1].meta.changes===1;
}

export function expireFixtures(db,now) {
  return db.batch([
    db.prepare('INSERT OR IGNORE INTO guide_fixture_deletions SELECT id,? FROM guide_fixtures WHERE expires<=?').bind(now,now),
    db.prepare('DELETE FROM guide_fixtures WHERE expires<=?').bind(now),
  ]);
}

// Replay only an independently preserved tombstone export, against an isolated
// restore before granting access. This helper is deliberately not an HTTP route.
export async function replayDeletions(db,records) {
  if(!Array.isArray(records)||records.length>1000||!records.every(row=>row&&typeof row.id==='string'&&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.id)&&Number.isSafeInteger(row.deleted)&&row.deleted>0)) {
    throw new Error('Invalid deletion journal');
  }
  for(let i=0;i<records.length;i+=20) {
    const entries=records.slice(i,i+20);
    await db.batch([
      ...entries.map(row=>db.prepare('INSERT OR IGNORE INTO guide_fixture_deletions VALUES (?,?)').bind(row.id,row.deleted)),
      db.prepare('DELETE FROM guide_fixtures WHERE id IN (SELECT id FROM guide_fixture_deletions)'),
    ]);
  }
  if(!records.length) await db.prepare('DELETE FROM guide_fixtures WHERE id IN (SELECT id FROM guide_fixture_deletions)').run();
}
