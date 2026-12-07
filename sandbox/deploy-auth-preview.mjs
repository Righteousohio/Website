import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const memberPreview = args[0] === '--member-portal';
if (memberPreview) args.shift();
const variable = memberPreview ? 'MEMBER_PREVIEW_D1_DATABASE_ID' : 'AUTH_PREVIEW_D1_DATABASE_ID';
const databaseId = process.env[variable];
const unsetId = '00000000-0000-0000-0000-000000000000';
if (!databaseId || databaseId === unsetId || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(databaseId)) {
  console.error(`Set ${variable} to the existing development D1 database UUID.`);
  process.exit(1);
}

if (args.length > 1 || (args.length === 1 && args[0] !== '--dry-run')) {
  console.error('Only --dry-run is supported after selecting the preview Worker.');
  process.exit(1);
}

const sandbox = fileURLToPath(new URL('.', import.meta.url));
const config = JSON.parse(readFileSync(join(sandbox, memberPreview ? 'wrangler.member-preview.jsonc' : 'wrangler.auth-preview.jsonc'), 'utf8'));
config.main = join(sandbox, config.main);
delete config.$schema;
config.d1_databases[0].database_id = databaseId;

const temp = mkdtempSync(join(sandbox, '.auth-preview-deploy-'));
try {
  const configPath = join(temp, 'wrangler.json');
  writeFileSync(configPath, JSON.stringify(config));
  const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
  const result = spawnSync(process.execPath, [
    wrangler, 'deploy', '--config', configPath, ...args,
  ], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
