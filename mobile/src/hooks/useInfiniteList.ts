import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, NetworkError } from '@/api';

export type ListPage<T> = {
  items: T[];
  /** Known total, or null when the API has no count. */
  total: number | null;
  /** Whether another page may exist. */
  more: boolean;
  /** The page was loaded from persistent storage rather than the API. */
  fromCache?: boolean;
};

type ListState<T> = {
  /** Which params (+ reload) these items belong to; a different key means "loading". */
  key: string;
  items: T[];
  total: number | null;
  more: boolean;
  failed: boolean;
  error: string | null;
  refreshing: boolean;
  loadingMore: boolean;
  fromCache: boolean;
};

function emptyState<T>(key: string): ListState<T> {
  return {
    key,
    items: [],
    total: null,
    more: false,
    failed: false,
    error: null,
    refreshing: false,
    loadingMore: false,
    fromCache: false,
  };
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError || error instanceof NetworkError) return error.message;
  return error instanceof Error ? error.message : String(error);
}

/** Offset paging can repeat a row when items are added meanwhile; keep the first copy. */
function appendUnique<T>(current: T[], next: T[], idOf: (item: T) => string | number): T[] {
  const seen = new Set(current.map(idOf));
  return [...current, ...next.filter((item) => !seen.has(idOf(item)))];
}

/**
 * Offset-paged list for infinite scrolling. `paramsKey` identifies the query: changing it
 * starts over from page one. `loadMore()` appends, `refresh()` (pull-to-refresh) keeps the
 * current items on screen while reloading, and `retry()` reloads from scratch.
 */
export function useInfiniteList<T>(
  paramsKey: string,
  fetchPage: (skip: number, signal: AbortSignal) => Promise<ListPage<T>>,
  idOf: (item: T) => string | number,
  readCachedPage?: (skip: number) => Promise<ListPage<T> | null>,
) {
  const [reload, setReload] = useState(0);
  const key = `${paramsKey}#${reload}`;
  const [state, setState] = useState<ListState<T>>(() => emptyState(''));
  const moreController = useRef<AbortController | null>(null);

  // First page whenever the params (or the reload counter) change.
  useEffect(() => {
    const controller = new AbortController();
    let requestSettled = false;
    moreController.current?.abort();
    if (readCachedPage) {
      readCachedPage(0)
        .then((page) => {
          if (!page || controller.signal.aborted || requestSettled) return;
          setState({ ...emptyState<T>(key), ...page, refreshing: true, fromCache: true });
        })
        .catch((error: unknown) => {
          console.warn('[offline-cache] Could not read a cached list page.', error);
        });
    }
    fetchPage(0, controller.signal)
      .then((page) => {
        requestSettled = true;
        setState({ ...emptyState<T>(key), ...page });
      })
      .catch((error: unknown) => {
        requestSettled = true;
        if (controller.signal.aborted) return;
        setState((s) => ({
          ...s,
          ...(s.key === key && s.fromCache ? { refreshing: false } : {}),
          // A failed pull-to-refresh keeps the items already on screen.
          ...(s.refreshing || (s.key === key && s.fromCache)
            ? {}
            : { ...emptyState<T>(key), failed: true }),
          key,
          error:
            error instanceof NetworkError && s.key === key && s.fromCache ? null : messageOf(error),
          refreshing: false,
        }));
      });
    return () => controller.abort();
    // `key` identifies the request; the fetcher is recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => () => moreController.current?.abort(), []);

  const loading = state.key !== key && !state.refreshing;
  const status: 'loading' | 'ready' | 'error' = loading
    ? 'loading'
    : state.failed
      ? 'error'
      : 'ready';

  const refresh = useCallback(() => {
    setState((s) => ({ ...s, refreshing: true, loadingMore: false, error: null }));
    setReload((n) => n + 1);
  }, []);

  const retry = useCallback(() => setReload((n) => n + 1), []);

  const { items, more, loadingMore, refreshing } = state;

  // Kept in a ref so `loadMore` stays stable across renders (FlatList's onEndReached).
  const fetchRef = useRef(fetchPage);
  const idRef = useRef(idOf);
  useEffect(() => {
    fetchRef.current = fetchPage;
    idRef.current = idOf;
  });

  const loadMore = useCallback(() => {
    if (status !== 'ready' || loadingMore || refreshing || !more) return;
    const controller = new AbortController();
    moreController.current = controller;
    setState((s) => ({ ...s, loadingMore: true, error: null }));
    fetchRef
      .current(items.length, controller.signal)
      .then((page) =>
        setState((s) =>
          s.key !== key
            ? s
            : {
                ...s,
                items: appendUnique(s.items, page.items, idRef.current),
                total: page.total,
                more: page.more,
                loadingMore: false,
                fromCache: s.fromCache || !!page.fromCache,
              },
        ),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((s) => ({ ...s, loadingMore: false, error: messageOf(error) }));
      });
  }, [status, loadingMore, refreshing, more, items.length, key]);

  return {
    items: loading ? [] : state.items,
    total: state.total,
    status,
    error: state.error,
    refreshing,
    loadingMore,
    hasMore: more,
    fromCache: state.fromCache,
    refresh,
    retry,
    loadMore,
  };
}
