import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { initMySQLPool } from './mysqlAdapter';

const maxThumbnailBytes = 5 * 1024;
const pending = new Map<string, Promise<Buffer | null>>();

export async function encodeOperationalThumbnail(source: Buffer): Promise<Buffer | null> {
  if (!source.length || source.length > 15 * 1024 * 1024) return null;
  for (const size of [144, 104, 72, 48]) {
    const image = await sharp(source, { limitInputPixels: 25_000_000 })
      .rotate().resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 44 }).toBuffer();
    if (image.length <= maxThumbnailBytes) return image;
  }
  return null;
}

export function thumbnailFromDataUrl(value: unknown): Buffer | null {
  if (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp|gif|bmp|avif);base64,/i.test(value)) return null;
  if (value.length > 21 * 1024 * 1024) return null;
  return Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
}

export function getOperationalThumbnail(key: string, load: () => Promise<Buffer | null>): Promise<Buffer | null> {
  const cacheKey = 'operational_thumb_v1:' + createHash('sha256').update(key).digest('hex');
  const existing = pending.get(cacheKey);
  if (existing) return existing;
  const work = (async () => {
    const pool = await initMySQLPool();
    if (pool) {
      const [rows] = await pool.execute<Array<import('mysql2').RowDataPacket>>('SELECT v FROM hoc_kv_store WHERE k = ?', [cacheKey]);
      if (rows[0]?.v) return Buffer.from(String(rows[0].v), 'base64');
    }
    const source = await load();
    const thumbnail = source ? await encodeOperationalThumbnail(source) : null;
    if (thumbnail && pool) {
      await pool.execute('INSERT INTO hoc_kv_store (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)',
        [cacheKey, thumbnail.toString('base64')]);
    }
    return thumbnail;
  })().finally(() => pending.delete(cacheKey));
  pending.set(cacheKey, work);
  return work;
}

export async function encodeVisitThumbnail(value: unknown): Promise<string | undefined> {
  const bytes = thumbnailFromDataUrl(value);
  if (!bytes) return undefined;
  try {
    const preview = await encodeOperationalThumbnail(bytes);
    return preview ? 'data:image/webp;base64,' + preview.toString('base64') : undefined;
  } catch {
    return undefined;
  }
}
