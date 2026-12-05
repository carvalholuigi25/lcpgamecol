import { useInfiniteList, type ListPage } from '@/hooks/useInfiniteList';
import { NetworkError } from '@/api';

import { gamesPageCacheKey, readCachedGamesPage, saveCachedGamesPage } from '../offlineCache';
import {
  fetchGamesPage,
  hasFilters,
  searchGames,
  type Game,
  type GameFilters,
  type GameSort,
  type SortOrder,
} from '../services';

export const GAMES_PAGE_SIZE = 20;

type Params = {
  sort?: GameSort | undefined;
  order?: SortOrder | undefined;
  search?: string;
  filters?: GameFilters | undefined;
};

const gameId = (game: Game) => game.id;

async function fetchPage(
  params: Params,
  skip: number,
  signal: AbortSignal,
): Promise<ListPage<Game>> {
  const cacheKey = gamesPageCacheKey(
    JSON.stringify([
      params.sort ?? null,
      params.order ?? null,
      params.search?.trim() ?? '',
      params.filters?.genre ?? null,
      params.filters?.platform ?? null,
      params.filters?.releaseYear ?? null,
    ]),
    skip,
  );
  const query = {
    skip,
    limit: GAMES_PAGE_SIZE,
    ...(params.sort ? { sort: params.sort } : {}),
    ...(params.order ? { order: params.order } : {}),
    signal,
  };
  const title = params.search?.trim();
  // Searching and filtering both go through /games/search, which has no total.
  try {
    if (title || hasFilters(params.filters)) {
      const items = await searchGames({ ...query, ...params.filters, title });
      const page = { items, total: null, more: items.length === GAMES_PAGE_SIZE };
      await saveCachedGamesPage(cacheKey, page);
      return page;
    }
    const result = await fetchGamesPage(query);
    const page = {
      items: result.items,
      total: result.total,
      more: skip + result.items.length < result.total,
    };
    await saveCachedGamesPage(cacheKey, page);
    return page;
  } catch (error) {
    if (!(error instanceof NetworkError)) throw error;
    const cached = await readCachedGamesPage(cacheKey);
    if (cached) return { ...cached, fromCache: true };
    throw error;
  }
}

/**
 * Paged games for an infinite-scroll list. Changing `sort`, `order`, `search` or `filters`
 * starts over from page one; `loadMore()` appends, `refresh()` (pull-to-refresh) and
 * `retry()` reload.
 */
export function useGamesList({ sort, order, search = '', filters }: Params = {}) {
  const key = JSON.stringify([
    sort ?? null,
    order ?? null,
    search.trim(),
    filters?.genre ?? null,
    filters?.platform ?? null,
    filters?.releaseYear ?? null,
  ]);
  return useInfiniteList(
    key,
    (skip, signal) => fetchPage({ sort, order, search, filters }, skip, signal),
    gameId,
    async (skip) => {
      const cached = await readCachedGamesPage(gamesPageCacheKey(key, skip));
      return cached ? { ...cached, fromCache: true } : null;
    },
  );
}
