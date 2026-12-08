import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';

const dir = mkdtempSync(join(tmpdir(), 'rs-crm-recovery-'));
let original, restored;
try {
  original = new DatabaseSync(join(dir, 'source.sqlite'));
  for (const file of ['0001_crm.sql', '0002_records.sql', '0003_hardening.sql']) {
    original.exec(readFileSync(new URL(file, import.meta.url), 'utf8'));
  }
  const rows = [
    ['members', { id: 'fixture-a', name: 'Fictional Member' }],
    ['messages', { id: 'fixture-job', member: 'fixture-a', status: 'retry', due: '2026-12-08T00:00:00Z' }],
    ['consent', { member: 'fixture-a', channel: 'sms', allowed: false }],
  ];
  for (const [collection, record] of rows) {
    original.prepare('INSERT INTO crm_records (collection,position,body) VALUES (?,0,?)').run(collection, JSON.stringify(record));
  }
  original.prepare('INSERT INTO crm_requests (actor,request_key,fingerprint) VALUES (?,?,?)').run('fixture','fixture-request','fixture-hash');
  await backup(original, join(dir, 'snapshot.sqlite'));
  original.exec('DELETE FROM crm_records; DELETE FROM crm_requests;');
  restored = new DatabaseSync(join(dir, 'snapshot.sqlite'), { readOnly: true });
  assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(restored.prepare('SELECT count(*) AS count FROM crm_records').get().count,3);
  assert.equal(JSON.parse(restored.prepare("SELECT body FROM crm_records WHERE collection='consent'").get().body).allowed,false);
  assert.equal(JSON.parse(restored.prepare("SELECT body FROM crm_records WHERE collection='messages'").get().body).status,'retry');
  assert.equal(restored.prepare('SELECT fingerprint FROM crm_requests').get().fingerprint,'fixture-hash');
  console.log('PASS: isolated SQLite backup and recovery preserves consent, retries, and duplicate receipt keys.');
} finally {
  restored?.close();
  original?.close();
  rmSync(dir,{ recursive:true,force:true });
}
