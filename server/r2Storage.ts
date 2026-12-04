import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl?: string;
}

export function getR2Config(): R2Config | null {
  const accountId = (process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || process.env.CLOUDFLARE_R2_BUCKET_NAME || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || process.env.CLOUDFLARE_R2_PUBLIC_URL || '').trim();

  if (accountId && accessKeyId && secretAccessKey && bucketName) {
    return { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl };
  }
  return null;
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

let s3ClientInstance: S3Client | null = null;

function getS3Client(): S3Client | null {
  const config = getR2Config();
  if (!config) return null;

  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return s3ClientInstance;
}

/**
 * Uploads a Buffer or Base64 data string to Cloudflare R2 bucket.
 * Returns permanent public URL and object key.
 */
export async function uploadToR2(
  data: Buffer | string,
  prefix = 'upload',
  customMimeType?: string
): Promise<{ url: string; key: string }> {
  const config = getR2Config();
  const s3 = getS3Client();

  if (!config || !s3) {
    throw new Error('Cloudflare R2 is not configured. Missing required environment variables.');
  }

  let buffer: Buffer;
  let mimeType = customMimeType || 'image/jpeg';
  let ext = 'jpg';

  if (typeof data === 'string') {
    if (data.startsWith('data:')) {
      const commaIdx = data.indexOf(',');
      if (commaIdx !== -1) {
        const metaPart = data.substring(0, commaIdx);
        const base64Data = data.substring(commaIdx + 1);

        if (metaPart.includes('image/png')) { mimeType = 'image/png'; ext = 'png'; }
        else if (metaPart.includes('image/avif')) { mimeType = 'image/avif'; ext = 'avif'; }
        else if (metaPart.includes('image/bmp') || metaPart.includes('image/x-ms-bmp')) { mimeType = 'image/bmp'; ext = 'bmp'; }
        else if (metaPart.includes('image/webp')) { mimeType = 'image/webp'; ext = 'webp'; }
        else if (metaPart.includes('image/svg')) { mimeType = 'image/svg+xml'; ext = 'svg'; }
        else if (metaPart.includes('image/gif')) { mimeType = 'image/gif'; ext = 'gif'; }
        else if (metaPart.includes('image/jpeg') || metaPart.includes('image/jpg')) { mimeType = 'image/jpeg'; ext = 'jpg'; }
        else if (metaPart.includes('application/pdf')) { mimeType = 'application/pdf'; ext = 'pdf'; }
        else {
          const declaredMimeType = /^data:([^;,]+)/i.exec(metaPart)?.[1]?.toLowerCase() || '';
          if (declaredMimeType.startsWith('image/')) {
            mimeType = declaredMimeType;
            const subtype = declaredMimeType.split('/')[1] || 'bin';
            ext = (subtype.split('+')[0] || 'img').replace(/[^a-z0-9]/g, '').slice(0, 10) || 'img';
            if (ext === 'jpeg') ext = 'jpg';
          }
        }

        buffer = Buffer.from(base64Data, 'base64');
      } else {
        buffer = Buffer.from(data, 'utf-8');
      }
    } else {
      buffer = Buffer.from(data, 'base64');
    }
  } else {
    buffer = data;
  }

  // Restrict maximum upload size to 15MB
  const MAX_SIZE = 15 * 1024 * 1024;
  if (buffer.length > MAX_SIZE) {
    throw new Error(`File size (${(buffer.length / (1024 * 1024)).toFixed(1)}MB) exceeds maximum allowed 15MB limit.`);
  }

  // Clean prefix and construct unique object key
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase().substring(0, 30);
  const uniqueId = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const key = `uploads/${cleanPrefix}_${uniqueId}.${ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  let publicUrl = '';
  if (config.publicUrl) {
    const baseUrl = config.publicUrl.replace(/\/$/, '');
    publicUrl = `${baseUrl}/${key}`;
  } else {
    publicUrl = `https://${config.bucketName}.${config.accountId}.r2.cloudflarestorage.com/${key}`;
  }

  return { url: publicUrl, key };
}

/**
 * Safely deletes an object from Cloudflare R2 bucket by Key or URL.
 */
export async function deleteFromR2ByKey(keyOrUrl: string): Promise<boolean> {
  const config = getR2Config();
  const s3 = getS3Client();
  if (!config || !s3 || !keyOrUrl) return false;

  try {
    let cleanKey = keyOrUrl;
    if (keyOrUrl.includes('/uploads/')) {
      const idx = keyOrUrl.indexOf('/uploads/');
      cleanKey = keyOrUrl.substring(idx + 1); // "uploads/..."
    }
    cleanKey = cleanKey.replace(/^\/+/, '');

    await s3.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: cleanKey,
      })
    );
    console.log(`[R2Storage] Successfully deleted object from R2: ${cleanKey}`);
    return true;
  } catch (err: any) {
    console.error(`[R2Storage] Failed to delete object from R2 (${keyOrUrl}):`, err.message);
    return false;
  }
}

/**
 * Checks if a given URL is a Cloudflare R2 object URL.
 */
export function isR2Url(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const config = getR2Config();
  if (config?.publicUrl && url.startsWith(config.publicUrl)) return true;
  return url.includes('r2.cloudflarestorage.com') || url.includes('.r2.dev');
}


// Only read objects from the configured bucket. A supplied URL is never fetched.
export async function readR2PhotoForThumbnail(value: string): Promise<Buffer | null> {
  const config = getR2Config();
  const client = getS3Client();
  if (!config || !client) return null;
  const base = new URL(config.publicUrl || `https://${config.bucketName}.${config.accountId}.r2.cloudflarestorage.com`);
  const url = new URL(value);
  const prefix = base.pathname.replace(/\/$/, '') + '/';
  if (url.origin !== base.origin || !url.pathname.startsWith(prefix)) return null;
  const key = url.pathname.slice(prefix.length);
  if (!/^uploads\/[\w.-]+\.(?:jpe?g|png|webp|gif|bmp|avif)$/i.test(key)) return null;
  const signal = AbortSignal.timeout(8000);
  const metadata = await client.send(new HeadObjectCommand({ Bucket: config.bucketName, Key: key }), { abortSignal: signal });
  if (!metadata.ContentLength || metadata.ContentLength > 15 * 1024 * 1024) return null;
  const result = await client.send(new GetObjectCommand({ Bucket: config.bucketName, Key: key, IfMatch: metadata.ETag }), { abortSignal: signal });
  return result.Body ? Buffer.from(await result.Body.transformToByteArray()) : null;
}
