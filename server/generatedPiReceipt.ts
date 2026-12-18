import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// A configured key keeps pending receipts valid across worker restarts.
const key = process.env.HOC_PI_RECEIPT_SECRET || randomBytes(32);
const lifetime = 24 * 60 * 60 * 1000;
const identity = (actor: any) => String(actor?.id || actor?.userId || actor?.memberId || '');
const signature = (payload: string) => createHmac('sha256', key).update(payload).digest('base64url');

export function issueGeneratedPiReceipt(url: string, reference: string, actor: any, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify([url, reference, identity(actor), now + lifetime])).toString('base64url');
  return payload + '.' + signature(payload);
}

export function verifyGeneratedPiReceipt(receipt: unknown, url: string, reference: string, actor: any, now = Date.now()): boolean {
  if (typeof receipt !== 'string' || receipt.length > 4096 || !identity(actor)) return false;
  const [payload, mac, extra] = receipt.split('.');
  if (!payload || !mac || extra) return false;
  const expected = Buffer.from(signature(payload));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;
  try {
    const [storedUrl, storedReference, storedActor, expires] = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return storedUrl === url && storedReference === reference && storedActor === identity(actor) && Number(expires) > now;
  } catch { return false; }
}
