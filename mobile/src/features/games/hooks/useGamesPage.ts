import { useCallback, useEffect, useState } from 'react';

import { NetworkError } from '@/api';

import { gamesPageCacheKey, readCachedGamesPage, saveCachedGamesPage } from '../offlineCache';
import {
  errorMessage,
  fetchGamesPage,
  searchGames,
  type Game,
  type GameSort,
  type SortOrder,
} from '../services';

type Params = {
  sort?: GameSort | undefined;
  order?: SortOrder | undefined;
  search?: string;
  pageSize: number;
};

type PageState = {
  /** Which params + page (+ reload) this result belongs to. */
  key: string;
  items: Game[];
  /** Total games; null while searching (the search API has no count). */
  total: number | null;
  /** Whether a next page exists (known from the total, or guessed from a full page). */
  hasNext: boolean;
  error: string | null;
  fromCache: boolean;
};

/** Pages to show around the current one: 1 … 4 5 [6] 7 8 … 20 (null = gap). */
export function pageWindow(page: number, pageCount: number, around = 2): (number | null)[] {
  if (pageCount <= 1) return [1];
  const pages = new Set<number>([1, pageCount]);
  for (let p = page - around; p <= page + around; p++) if (p >= 1 && p <= pageCount) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | null)[] = [];
  sorted.forEach((p, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && p - previous === 2)
      result.push(previous + 1); // "…" would hide just one page
    else if (previous !== undefined && p - previous > 2) result.push(null);
    result.push(p);
  });
  return result;
}

/**
 * Numbered pages of games (the "Pages" mode of the games screen). Changing sort, order,
 * search or page size goes back to page 1.
 */
export function useGamesPage({ sort, order, search = '', pageSize }: Params) {
  const filtersKey = JSON.stringify([sort ?? null, order ?? null, search.trim(), pageSize]);
  const [page, setPage] = useState({ filters: filtersKey, number: 1 });
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState<PageState | null>(null);

  // New filters start from page 1 (derived during render, no extra effect pass).
  const current = page.filters === filtersKey ? page.number : 1;
  const key = `${filtersKey}#${current}#${reload}`;

  useEffect(() => {
    const controller = new AbortController();
    const skip = (current - 1) * pageSize;
    const query = {
      skip,
      limit: pageSize,
      ...(sort ? { sort } : {}),
      ...(order ? { order } : {}),
      signal: controller.signal,
    };
    const title = search.trim();
    const cacheKey = gamesPageCacheKey(filtersKey, skip);
    let requestSettled = false;
    const request = (async (): Promise<Omit<PageState, 'key' | 'error'>> => {
      try {
        const result = title
          ? await searchGames({ ...query, title }).then((items) => ({
              items,
              total: null,
              hasNext: items.length === pageSize,
            }))
          : await fetchGamesPage(query).then((page) => ({
              items: page.items,
              total: page.total,
              hasNext: skip + page.items.length < page.total,
            }));
        const page = { ...result, fromCache: false };
        await saveCachedGamesPage(cacheKey, {
          items: page.items,
          total: page.total,
          more: page.hasNext,
        });
        return page;
      } catch (error) {
        if (!(error instanceof NetworkError)) throw error;
        const cached = await readCachedGamesPage(cacheKey);
        if (cached) return { ...cached, hasNext: cached.more, fromCache: true };
        throw error;
      }
    })();

    readCachedGamesPage(cacheKey)
      .then((cached) => {
        if (!cached || controller.signal.aborted || requestSettled) return;
        setState({
          key,
          items: cached.items,
          total: cached.total,
          hasNext: cached.more,
          error: null,
          fromCache: true,
        });
        setRefreshing(true);
      })
      .catch((error: unknown) => {
        console.warn('[offline-cache] Could not read a cached games page.', error);
      });
    request
      .then((result) => {
        requestSettled = true;
        setState({ key, ...result, error: null });
      })
      .catch((error: unknown) => {
        requestSettled = true;
        if (controller.signal.aborted) return;
        setState((s) => {
          const currentPage = s?.key.startsWith(`${filtersKey}#${current}#`) ?? false;
          const cachedPage = error instanceof NetworkError && s?.key === key && s.fromCache;
          const keepVisiblePage = currentPage && (refreshing || cachedPage);
          return {
            key,
            items: keepVisiblePage && s ? s.items : [],
            total: keepVisiblePage ? (s?.total ?? null) : null,
            hasNext: keepVisiblePage ? (s?.hasNext ?? false) : false,
            error: cachedPage ? null : errorMessage(error),
            fromCache: keepVisiblePage && !!s?.fromCache,
          };
        });
      })
      .finally(() => !controller.signal.aborted && setRefreshing(false));
    return () => controller.abort();
    // `key` encodes every input of the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state?.key === key;
  const shown = ready || refreshing ? state : null;
  const pageCount =
    shown?.total !== null && shown?.total !== undefined
      ? Math.max(1, Math.ceil(shown.total / pageSize))
      : null;

  const goTo = useCallback(
    (next: number) => setPage({ filters: filtersKey, number: Math.max(1, next) }),
    [filtersKey],
  );
  const refresh = useCallback(() => {
    setRefreshing(true);
    setReload((n) => n + 1);
  }, []);
  const retry = useCallback(() => setReload((n) => n + 1), []);

  return {
    items: shown?.items ?? [],
    total: shown?.total ?? null,
    page: current,
    /** Null while searching: only "next" is known then. */
    pageCount,
    hasPrevious: current > 1,
    hasNext: pageCount !== null ? current < pageCount : !!shown?.hasNext,
    status: (!shown ? 'loading' : shown.error && !shown.items.length ? 'error' : 'ready') as
      'loading' | 'ready' | 'error',
    error: shown?.error ?? null,
    fromCache: shown?.fromCache ?? false,
    refreshing,
    goTo,
    refresh,
    retry,
  };
}
