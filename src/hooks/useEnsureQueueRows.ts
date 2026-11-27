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

/** Fill an empty counted queue from paginated history without preloading history on every tab. */
export function useEnsureQueueRows({
  queueKey, expectedCount, visibleCount, hasMore, loadingMore, searchActive, loadMore
}: EnsureQueueRowsOptions): void {
  const attempts = useRef({ queueKey: '', count: 0 });
  useEffect(() => {
    if (attempts.current.queueKey !== queueKey) attempts.current = { queueKey, count: 0 };
    if (searchActive || expectedCount <= 0 || visibleCount > 0 || !hasMore || loadingMore || attempts.current.count >= 6) return;
    attempts.current.count += 1;
    void loadMore();
  }, [queueKey, expectedCount, visibleCount, hasMore, loadingMore, searchActive, loadMore]);
}
