import { createHash } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

type Entry = { body: string; headers: Record<string, string>; expiresAt: number; bytes: number };

export interface RevisionJsonCacheOptions {
  revision: () => number;
  eligible: (req: Request) => boolean;
  ttlMs?: number;
  maxEntries?: number;
  maxBytes?: number;
  maxEntryBytes?: number;
}

/**
 * Cache successful JSON GET responses within a database revision. Install only
 * after authorization for private routes. Identity and credentials are hashed
 * into the key, so different sessions never share a response.
 */
export function createRevisionJsonCache(options: RevisionJsonCacheOptions) {
  const entries = new Map<string, Entry>();
  const ttl = options.ttlMs ?? 2000;
  const maxEntries = options.maxEntries ?? 64;
  const maxBytes = options.maxBytes ?? 8 * 1024 * 1024;
  const maxEntryBytes = options.maxEntryBytes ?? 1024 * 1024;
  let revision: number | undefined;
  let bytes = 0;
  const remove = (key: string) => {
    const entry = entries.get(key);
    if (entry) { bytes -= entry.bytes; entries.delete(key); }
  };
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || !options.eligible(req) || req.originalUrl.length > 2048) return next();
    const current = options.revision();
    if (revision !== current) { entries.clear(); bytes = 0; revision = current; }
    const identity = JSON.stringify([
      (req as any).user || null, req.headers.authorization || '',
      req.headers['x-auth-token'] || '', req.headers.cookie || ''
    ]);
    const digest = createHash('sha256').update(identity).digest('hex');
    const key = digest + ':' + req.originalUrl;
    const cached = entries.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      // Refresh insertion order for bounded LRU eviction.
      entries.delete(key);
      entries.set(key, cached);
      for (const [name, value] of Object.entries(cached.headers)) res.setHeader(name, value);
      res.setHeader('Server-Timing', 'response-cache;desc="hit"');
      return res.type('application/json').send(cached.body);
    }
    if (cached) remove(key);
    const send = res.send.bind(res);
    res.send = ((body: any) => {
      const cacheable = res.statusCode === 200 && typeof body === 'string' &&
        String(res.getHeader('Content-Type') || '').includes('application/json') &&
        options.revision() === current && revision === current;
      if (!cacheable) return send(body);
      const size = Buffer.byteLength(body, 'utf8');
      const headers: Record<string, string> = {};
      for (const name of ['X-Orders-Total-Matches', 'X-Catalogue-Version-Map']) {
        const value = res.getHeader(name);
        if (typeof value === 'string' || typeof value === 'number') headers[name] = String(value);
      }
      const result = send(body);
      // Express may turn a conditional response into 304 during send.
      if (res.statusCode !== 200 || size > maxEntryBytes || size > maxBytes) return result;
      remove(key);
      entries.set(key, { body, headers, bytes: size, expiresAt: Date.now() + ttl });
      bytes += size;
      while (entries.size > maxEntries || bytes > maxBytes) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        remove(oldest);
      }
      return result;
    }) as Response['send'];
    next();
  };
}
