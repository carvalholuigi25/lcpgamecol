import { useCallback, useState } from 'react';

import { useRequest } from '@/hooks/useRequest';

import { fetchReleases, releaseWindowStart, type ReleaseSort } from '../releases';

/**
 * Numbered pages of IGDB releases (the "Pagination" mode of the releases screen).
 * Changing the window, sort or page size goes back to page 1.
 */
export function useReleasesPage({
  daysAgo,
  sort,
  pageSize,
}: {
  daysAgo: number;
  sort?: ReleaseSort | undefined;
  pageSize: number;
}) {
  const paramsKey = JSON.stringify([daysAgo, sort ?? null, pageSize]);
  const [page, setPage] = useState({ params: paramsKey, number: 1 });
  // New params start from page 1 (derived during render, no extra effect pass).
  const current = page.params === paramsKey ? page.number : 1;

  const request = useRequest(`releases-page:${paramsKey}:${current}`, (signal) =>
    fetchReleases({
      from: releaseWindowStart(daysAgo),
      skip: (current - 1) * pageSize,
      limit: pageSize,
      sort,
      signal,
    }),
  );

  const total = request.data?.total ?? null;
  const pageCount = total !== null ? Math.max(1, Math.ceil(total / pageSize)) : null;
  const goTo = useCallback(
    (next: number) => setPage({ params: paramsKey, number: Math.max(1, next) }),
    [paramsKey],
  );

  return {
    items: request.data?.items ?? [],
    total,
    page: current,
    pageCount,
    hasPrevious: current > 1,
    hasNext: pageCount !== null && current < pageCount,
    status: (request.loading ? 'loading' : request.data ? 'ready' : 'error') as
      'loading' | 'ready' | 'error',
    error: request.error,
    refreshing: request.refreshing,
    goTo,
    refresh: request.refresh,
    retry: request.retry,
  };
}
