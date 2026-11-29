#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const MAX_BYTES = 409600;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const DATA_URL_PATTERN = /data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+/gi;

function usage() {
  console.log('Usage: node scripts/compress-legacy-images.mjs [--dry-run | --apply --backup <existing-backup-file>] [--root <uploads-dir>] [--records-root <json-records-dir>]');
  console.log('Default: dry-run. --apply requires a non-empty backup file outside the scanned directories.');
}

function parseArgs(argv) {
  const options = { apply: false, dryRun: false, root: null, recordsRoot: null, backup: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (arg === '--apply') { options.apply = true; options.dryRun = false; continue; }
    if (arg === '--dry-run') { options.dryRun = true; continue; }
    if (arg === '--root' || arg === '--records-root' || arg === '--backup') {
      const value = argv[++i];
      if (!value) throw new Error('Missing value after ' + arg);
      if (arg === '--root') options.root = path.resolve(value);
      else if (arg === '--records-root') options.recordsRoot = path.resolve(value);
      else options.backup = path.resolve(value);
      continue;
    }
    throw new Error('Unknown argument: ' + arg);
  }
  if (options.apply && options.dryRun) throw new Error('Choose either --dry-run or --apply.');
  if (!options.apply) options.dryRun = true;
  if (options.apply && !options.backup) throw new Error('--apply requires --backup <existing-backup-file>.');
  return options;
}

async function isDirectory(target) {
  try { return (await fs.stat(target)).isDirectory(); } catch { return false; }
}

async function firstExistingDirectory(candidates) {
  for (const candidate of candidates) {
    if (candidate && await isDirectory(candidate)) return path.resolve(candidate);
  }
  return null;
}

async function listFiles(directory) {
  const files = [];
  async function visit(current) {
    let entries;
    try { entries = await fs.readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await visit(full);
      else if (entry.isFile()) files.push(full);
    }
  }
  await visit(directory);
  return files;
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function findImageTool() {
  for (const command of ['magick', 'convert']) {
    try {
      await execFileAsync(command, ['-version'], { timeout: 5000, maxBuffer: 1024 * 1024 });
      return command;
    } catch {}
  }
  return null;
}

async function identifyImage(tool, filePath) {
  const command = tool === 'magick' ? tool : 'identify';
  const args = tool === 'magick'
    ? ['identify', '-ping', '-format', '%w %h %m', filePath]
    : ['-ping', '-format', '%w %h %m', filePath];
  const { stdout } = await execFileAsync(command, args, { timeout: 15000, maxBuffer: 1024 * 1024 });
  const match = /^(\d+)\s+(\d+)\s+([A-Za-z0-9]+)$/.exec(stdout.trim());
  if (!match) throw new Error('Image dimensions or format could not be identified.');
  return { width: Number(match[1]), height: Number(match[2]), format: match[3].toUpperCase() };
}

function extensionMatchesFormat(ext, format) {
  if (['.jpg', '.jpeg'].includes(ext)) return format === 'JPEG';
  if (ext === '.png') return format === 'PNG';
  if (ext === '.webp') return format === 'WEBP';
  return false;
}

async function encodeCandidate(tool, source, destination, width, height, quality, format) {
  const args = [source, '-auto-orient', '-resize', width + 'x' + height + '!', '-strip'];
  if (format === 'PNG') {
    args.push('-define', 'png:compression-level=9', '-define', 'png:compression-filter=5');
  } else {
    args.push('-quality', String(quality));
    if (format === 'WEBP') args.push('-define', 'webp:method=6');
  }
  args.push(destination);
  await execFileAsync(tool, args, { timeout: 30000, maxBuffer: 1024 * 1024 });
}

async function compressToTemp(tool, source, outputDirectory, outputName) {
  const ext = path.extname(source).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(ext)) throw new Error('Only JPEG, PNG, and WebP images are supported.');
  const details = await identifyImage(tool, source);
  if (!extensionMatchesFormat(ext, details.format)) throw new Error('The file extension does not match its detected image format.');
  const maxDimension = 2560;
  let scale = Math.min(1, maxDimension / Math.max(details.width, details.height));
  const qualities = details.format === 'PNG' ? [100] : [86, 80, 74, 68, 62, 58, 52, 46, 40];
  for (let dimensionAttempt = 0; dimensionAttempt < 48; dimensionAttempt++) {
    const width = Math.max(1, Math.floor(details.width * scale));
    const height = Math.max(1, Math.floor(details.height * scale));
    for (const quality of qualities) {
      const output = path.join(outputDirectory, outputName + ext);
      try {
        await encodeCandidate(tool, source, output, width, height, quality, details.format);
        const size = (await fs.stat(output)).size;
        if (size <= MAX_BYTES) return { path: output, size, format: details.format };
      } catch (error) {
        await fs.rm(output, { force: true });
        if (quality === qualities[qualities.length - 1]) throw error;
      }
      await fs.rm(output, { force: true });
    }
    if (width <= 1 && height <= 1) break;
    scale *= 0.9;
  }
  throw new Error('Could not compress this image below 400 KB while retaining its file format.');
}

async function makeTempDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'hoc-image-audit-'));
}

async function compressExistingFile(tool, filePath, apply) {
  const originalStat = await fs.stat(filePath);
  const tempDir = apply ? path.dirname(filePath) : await makeTempDir();
  const token = crypto.randomBytes(8).toString('hex');
  const outputName = '.' + path.basename(filePath, path.extname(filePath)) + '.hoc-compress-' + token;
  let result;
  try {
    result = await compressToTemp(tool, filePath, tempDir, outputName);
    if (apply && result.size < originalStat.size) {
      await fs.chmod(result.path, originalStat.mode);
      await fs.utimes(result.path, originalStat.atime, originalStat.mtime);
      await fs.rename(result.path, filePath);
    }
    return { oldSize: originalStat.size, newSize: result.size, changed: Boolean(apply && result.size < originalStat.size) };
  } finally {
    if (apply) await fs.rm(path.join(tempDir, outputName + path.extname(filePath)), { force: true });
    else await fs.rm(tempDir, { recursive: true, force: true });
  }
}

function decodeImageDataUrl(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) throw new Error('Unsupported image data URL.');
  return { mimeType: match[1].toLowerCase(), bytes: Buffer.from(match[2], 'base64') };
}

function extensionForMime(mimeType) {
  return mimeType === 'image/jpeg' ? '.jpg' : mimeType === 'image/png' ? '.png' : '.webp';
}

async function compressInlineDataUrl(tool, dataUrl, apply) {
  const { mimeType, bytes } = decodeImageDataUrl(dataUrl);
  if (!tool && !apply) {
    return { dataUrl, oldSize: bytes.length, newSize: MAX_BYTES, changed: false, estimated: true };
  }
  const ext = extensionForMime(mimeType);
  const tempDir = await makeTempDir();
  const source = path.join(tempDir, 'source' + ext);
  const outputName = 'compressed-' + crypto.randomBytes(8).toString('hex');
  try {
    await fs.writeFile(source, bytes);
    const result = await compressToTemp(tool, source, tempDir, outputName);
    const outputBytes = await fs.readFile(result.path);
    return {
      dataUrl: 'data:' + mimeType + ';base64,' + outputBytes.toString('base64'),
      oldSize: bytes.length,
      newSize: result.size,
      changed: Boolean(apply && result.size < bytes.length)
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function scanRecordFile(tool, filePath, apply) {
  const originalStat = await fs.stat(filePath);
  const sourceText = await fs.readFile(filePath, 'utf8');
  const matches = [...sourceText.matchAll(DATA_URL_PATTERN)].filter(match => {
    try { return decodeImageDataUrl(match[0]).bytes.length > MAX_BYTES; } catch { return false; }
  });
  if (matches.length === 0) return { count: 0, oldBytes: 0, newBytes: 0, changed: false, errors: [] };

  let updatedText = sourceText;
  let oldBytes = 0;
  let newBytes = 0;
  const errors = [];
  for (const match of matches) {
    try {
      const compressed = await compressInlineDataUrl(tool, match[0], apply);
      oldBytes += compressed.oldSize;
      newBytes += compressed.newSize;
      if (compressed.estimated) errors.push(path.basename(filePath) + ': ImageMagick is unavailable; reclaimable amount is a minimum estimate.');
      if (apply && compressed.newSize < compressed.oldSize) updatedText = updatedText.replace(match[0], compressed.dataUrl);
    } catch (error) {
      errors.push(path.basename(filePath) + ': ' + (error?.message || String(error)));
    }
  }

  const changed = apply && updatedText !== sourceText;
  if (changed) {
    const temp = filePath + '.hoc-compress-' + crypto.randomBytes(6).toString('hex');
    try {
      await fs.writeFile(temp, updatedText, { mode: originalStat.mode });
      await fs.chmod(temp, originalStat.mode);
      await fs.utimes(temp, originalStat.atime, originalStat.mtime);
      await fs.rename(temp, filePath);
    } finally {
      await fs.rm(temp, { force: true });
    }
  }
  return { count: matches.length, oldBytes, newBytes, changed, errors };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { usage(); return; }
  const cwd = process.cwd();
  const defaultRoot = await firstExistingDirectory([
    process.env.UPLOAD_STORAGE_PATH,
    path.join(cwd, 'uploads'),
    path.join(cwd, 'data', 'uploads'),
    path.join(cwd, 'public', 'uploads')
  ]) || path.join(cwd, 'uploads');
  const root = options.root || defaultRoot;
  const recordsRoot = options.recordsRoot || await firstExistingDirectory([
    process.env.HOC_DATA_DIR,
    path.join(cwd, 'data')
  ]);
  if (!(await isDirectory(root))) throw new Error('Uploads root is not a directory: ' + root);
  if (recordsRoot && !(await isDirectory(recordsRoot))) throw new Error('Records root is not a directory: ' + recordsRoot);

  if (options.apply) {
    const backupStat = await fs.stat(options.backup).catch(() => null);
    if (!backupStat?.isFile() || backupStat.size <= 0) throw new Error('--backup must name an existing, non-empty backup file.');
    if (isInside(root, options.backup) || (recordsRoot && isInside(recordsRoot, options.backup))) {
      throw new Error('Keep the backup file outside all scanned directories.');
    }
  }

  const imageTool = await findImageTool();
  if (options.apply && !imageTool) throw new Error('--apply requires ImageMagick (magick or convert) to be installed.');
  const imageFiles = (await listFiles(root)).filter(filePath => IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase()));
  const recordFiles = recordsRoot
    ? (await listFiles(recordsRoot)).filter(filePath => ['.json', '.jsonl'].includes(path.extname(filePath).toLowerCase()))
    : [];
  const report = {
    filesScanned: imageFiles.length,
    oversizedFiles: 0,
    fileBytesBefore: 0,
    fileBytesAfter: 0,
    filesChanged: 0,
    recordsScanned: recordFiles.length,
    oversizedRecords: 0,
    recordBytesBefore: 0,
    recordBytesAfter: 0,
    recordsChanged: 0,
    errors: []
  };

  for (const filePath of imageFiles) {
    const originalStat = await fs.stat(filePath);
    if (originalStat.size <= MAX_BYTES) continue;
    report.oversizedFiles++;
    report.fileBytesBefore += originalStat.size;
    if (!imageTool) {
      report.fileBytesAfter += MAX_BYTES;
      report.errors.push(path.relative(root, filePath) + ': ImageMagick is unavailable; reclaimable amount is a minimum estimate.');
      continue;
    }
    try {
      const result = await compressExistingFile(imageTool, filePath, options.apply);
      report.fileBytesAfter += result.newSize;
      if (result.changed) report.filesChanged++;
    } catch (error) {
      report.fileBytesAfter += MAX_BYTES;
      report.errors.push(path.relative(root, filePath) + ': ' + (error?.message || String(error)));
    }
  }

  for (const filePath of recordFiles) {
    const result = await scanRecordFile(imageTool, filePath, options.apply);
    if (!result.count) continue;
    report.oversizedRecords += result.count;
    report.recordBytesBefore += result.oldBytes;
    report.recordBytesAfter += result.newBytes;
    if (result.changed) report.recordsChanged++;
    report.errors.push(...result.errors);
  }

  const reclaimableBytes = Math.max(0,
    report.fileBytesBefore - report.fileBytesAfter +
    report.recordBytesBefore - report.recordBytesAfter
  );
  console.log('Legacy image audit ' + (options.apply ? '(apply)' : '(dry-run)'));
  console.log('Uploads directory: ' + root);
  console.log('Image files scanned: ' + report.filesScanned);
  console.log('Oversized image files: ' + report.oversizedFiles);
  console.log('Oversized inline image records: ' + report.oversizedRecords);
  console.log('Estimated reclaimable: ' + (reclaimableBytes / (1024 * 1024)).toFixed(2) + ' MB');
  if (options.apply) console.log('Files compressed in place: ' + report.filesChanged + '; JSON records updated: ' + report.recordsChanged);
  if (report.errors.length) {
    console.log('Skipped or estimated entries:');
    for (const error of report.errors) console.log('- ' + error);
  }
  console.log(options.apply ? 'Existing names and URLs were preserved.' : 'Dry-run completed; source files and records were not changed.');
}

main().catch(error => {
  console.error('Legacy image audit failed: ' + (error?.message || String(error)));
  process.exitCode = 1;
});
