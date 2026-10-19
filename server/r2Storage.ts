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
  customMimeType?: string,
  privateFile = false
): Promise<{ url: string; key: string }> {
  const config = getR2Config();
  const s3 = getS3Client();

  if (!config || !s3) {
    throw new Error('Cloudflare R2 is not configured. Missing required environment variables.');
  }

  const privateBucket = (process.env.R2_PRIVATE_BUCKET_NAME || '').trim();
  if (privateFile && (!privateBucket || privateBucket === config.bucketName)) throw new Error('A separate private R2 bucket is required for business documents.');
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
        else if (metaPart.includes('image/webp')) { mimeType = 'image/webp'; ext = 'webp'; }
        else if (metaPart.includes('image/svg')) { mimeType = 'image/svg+xml'; ext = 'svg'; }
        else if (metaPart.includes('image/gif')) { mimeType = 'image/gif'; ext = 'gif'; }
        else if (metaPart.includes('image/jpeg') || metaPart.includes('image/jpg')) { mimeType = 'image/jpeg'; ext = 'jpg'; }
        else if (metaPart.includes('application/pdf')) { mimeType = 'application/pdf'; ext = 'pdf'; }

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
      Bucket: privateFile ? privateBucket : config.bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: privateFile ? 'private, no-store' : 'public, max-age=31536000, immutable',
    })
  );

  if (privateFile) return { url: `/api/private-media/${key}`, key };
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

/** Keys are generated by the server; never accepts arbitrary bucket or URL input. */
export async function readPrivateR2File(filename: string) {
  const config = getR2Config();
  const s3 = getS3Client();
  const bucket = (process.env.R2_PRIVATE_BUCKET_NAME || '').trim();
  if (!config || !s3 || !bucket || bucket === config.bucketName || !/^[A-Za-z0-9_.-]+$/.test(filename) || filename.includes('..')) throw new Error('Private storage unavailable');
  return s3.send(new GetObjectCommand({ Bucket: bucket, Key: `uploads/${filename}` }));
}
