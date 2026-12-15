export interface CachedLoad<T> {
  value: T;
  cacheHit: boolean;
  shared: boolean;
}

/** Short-lived process cache that coalesces concurrent reads and supports safe invalidation. */
export class TtlSingleFlightCache<T> {
  private readonly values = new Map<string, { value: T; expiresAt: number }>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private generation = 0;

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxEntries = 128
  ) {}

  async getOrLoad(key: string, load: () => Promise<T>): Promise<CachedLoad<T>> {
    const cached = this.values.get(key);
    if (cached && cached.expiresAt > this.now()) {
      return { value: cached.value, cacheHit: true, shared: false };
    }
    if (cached) this.values.delete(key);

    const pending = this.inFlight.get(key);
    if (pending) return { value: await pending, cacheHit: false, shared: true };

    const generationAtStart = this.generation;
    const request = Promise.resolve().then(load).then(value => {
      if (generationAtStart === this.generation && value !== null && value !== undefined) {
        this.values.delete(key);
        this.values.set(key, { value, expiresAt: this.now() + this.ttlMs });
        while (this.values.size > Math.max(1, this.maxEntries)) {
          const oldest = this.values.keys().next().value;
          if (oldest === undefined) break;
          this.values.delete(oldest);
        }
      }
      return value;
    }).finally(() => {
      if (this.inFlight.get(key) === request) this.inFlight.delete(key);
    });
    this.inFlight.set(key, request);
    return { value: await request, cacheHit: false, shared: false };
  }

  clear(): void {
    this.generation += 1;
    this.values.clear();
    this.inFlight.clear();
  }
}
