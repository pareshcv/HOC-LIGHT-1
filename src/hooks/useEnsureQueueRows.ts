import { useEffect, useRef } from 'react';

interface EnsureQueueRowsOptions {
  queueKey: string;
  expectedCount: number;
  visibleCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  searchActive: boolean;
  loadMore: () => Promise<unknown>;
}

export function shouldLoadQueueRows(
  expectedCount: number,
  visibleCount: number,
  hasMore: boolean,
  loadingMore: boolean,
  searchActive: boolean,
  failed: boolean = false
): boolean {
  return !searchActive && !failed && expectedCount > visibleCount && hasMore && !loadingMore;
}

/** Fill counted work queues until the visible rows reach the server count or history is exhausted. */
export function useEnsureQueueRows({
  queueKey, expectedCount, visibleCount, hasMore, loadingMore, searchActive, loadMore
}: EnsureQueueRowsOptions): void {
  const attempt = useRef({ queueKey: '', expectedCount: 0, failed: false });
  useEffect(() => {
    if (attempt.current.queueKey !== queueKey || attempt.current.expectedCount !== expectedCount) {
      attempt.current = { queueKey, expectedCount, failed: false };
    }
    if (!shouldLoadQueueRows(expectedCount, visibleCount, hasMore, loadingMore, searchActive, attempt.current.failed)) return;
    void Promise.resolve(loadMore()).then(result => {
      if (result === null || result === undefined) attempt.current.failed = true;
    }).catch(() => {
      attempt.current.failed = true;
    });
  }, [queueKey, expectedCount, visibleCount, hasMore, loadingMore, searchActive, loadMore]);
}
