/** Bound background read concurrency so interactive writes retain pool capacity. */
export class BoundedReadQueue {
  private active = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(private readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('Invalid read concurrency limit');
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) await new Promise<void>(resolve => this.waiting.push(resolve));
    else this.active++;
    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      // Transfer the occupied slot directly to the next waiter.
      if (next) next();
      else this.active--;
    }
  }
}
