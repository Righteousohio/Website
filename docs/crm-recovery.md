# CRM retention and recovery procedure

## Retention

- The simulated scheduled Worker redacts terminal message subjects and bodies after 90 days. It retains job IDs, timestamps, outcome, attempts, cost and minimal audit metadata. Queued and retrying jobs retain the text required for the rehearsal.
- Consent decisions and suppression records are append-only in the app. Keep the minimum suppression record and approved evidence needed to enforce an opt-out after other member data is deleted. For a live policy, set explicit retention for contact details, campaign and inbound metadata, staff audit, request receipts and backups with the privacy owner before launch.
- Keep replay receipts for at least the chosen retry and reconciliation horizon. The simulator currently retains them for its lifetime. A real retention job must never delete an unresolved job's send key or restore consent by dropping the latest suppression. Establish per-member export, deletion and hold procedures before live data.
- Restrict message-body and contact access to appropriate roles. Avoid recording message text, contact values, tokens or provider secrets in Worker logs. Alert on queue age, failures, cap blocks and database limits using counts.

## Backup and recovery steps for the eventual Cloudflare deployment

1. Record the database identity, migration versions, and pre-change D1 Time Travel bookmark before each migration. Check plan-specific retention and export limitations. Use a separate staff permission for backup and restore.
2. For independent recovery, export an encrypted snapshot to approved restricted storage on the authorized schedule. Record timestamp, schema version, checksum and custodian access. Retain only according to the approved policy. Never commit exports or store them in the member Worker or public assets.
3. Freeze dispatch, inbound processing and contact updates before recovery. Preserve a forensic copy of the affected state and last known provider receipts. Rehearse restoration in a separate inaccessible database. Never run scheduled dispatch against a restored database during proof.
4. Verify migration state, integrity, row counts, latest opt-outs, staff roles, request receipts and prior usage. Reapply consent and suppressions received after the backup. Quarantine jobs at or before the restore boundary until they are reconciled against provider delivery records. For uncertain provider acceptance, resolve manually or via provider reconciliation before releasing any retry.
5. Validate staff MFA, unauthorized access denial, and two-account isolation. Obtain approval before switching bindings or resuming dispatch. Record the recovery window, any post-snapshot changes, and verification results in the incident record.

The local recovery test creates a temporary SQLite backup and reopens it to check storage integrity, retry state, consent, and idempotency keys. D1 Time Travel and real incident recovery still need a test on the isolated Cloudflare database. [Cloudflare D1 backups and Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
