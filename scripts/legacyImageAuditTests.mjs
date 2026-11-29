import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'hoc-legacy-audit-test-'));
try {
  const uploads = path.join(tempRoot, 'uploads');
  const records = path.join(tempRoot, 'records');
  await fs.mkdir(uploads, { recursive: true });
  await fs.mkdir(records, { recursive: true });
  const oversized = path.join(uploads, 'legacy.jpg');
  const original = Buffer.alloc(409600 + 128, 1);
  await fs.writeFile(oversized, original);
  const recordPath = path.join(records, 'settings.json');
  await fs.writeFile(recordPath, JSON.stringify({ image: 'data:image/webp;base64,' + Buffer.alloc(409600 + 128, 2).toString('base64') }));
  const beforeImage = await fs.readFile(oversized);
  const beforeRecord = await fs.readFile(recordPath);

  const dryRun = spawnSync(process.execPath, [
    'scripts/compress-legacy-images.mjs', '--dry-run',
    '--root', uploads, '--records-root', records
  ], { encoding: 'utf8' });
  assert.equal(dryRun.status, 0, dryRun.stderr || dryRun.stdout);
  assert.match(dryRun.stdout, /Oversized image files: 1/);
  assert.match(dryRun.stdout, /Oversized inline image records: 1/);
  assert.match(dryRun.stdout, /dry-run/i);
  assert.deepEqual(await fs.readFile(oversized), beforeImage, 'dry-run leaves files unchanged');
  assert.deepEqual(await fs.readFile(recordPath), beforeRecord, 'dry-run leaves records unchanged');

  const missingBackup = spawnSync(process.execPath, [
    'scripts/compress-legacy-images.mjs', '--apply',
    '--root', uploads, '--records-root', records
  ], { encoding: 'utf8' });
  assert.notEqual(missingBackup.status, 0, 'apply is refused without a backup path');
  assert.match(missingBackup.stderr, /--backup/i);
  assert.deepEqual(await fs.readFile(oversized), beforeImage, 'refused apply leaves files unchanged');
  console.log('Legacy image audit checks passed: dry-run is read-only and apply requires a backup.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
