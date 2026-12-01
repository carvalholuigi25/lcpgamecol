import { useInfiniteList } from '@/hooks/useInfiniteList';

import {
  fetchReleases,
  RELEASES_PAGE_SIZE,
  releaseWindowStart,
  type ReleaseSort,
} from '../releases';
import type { Game, SortOrder } from '../services';

const releaseId = (game: Game) => game.id;

/**
 * IGDB releases from `daysAgo` days ago onwards, for an infinite-scroll list. Changing any
 * param starts over from page one.
 */
export function useReleasesList({
  daysAgo,
  sort,
  order,
}: {
  daysAgo: number;
  sort?: ReleaseSort | undefined;
  order?: SortOrder | undefined;
}) {
  const key = JSON.stringify([daysAgo, sort ?? null, order ?? null]);
  return useInfiniteList(
    key,
    async (skip, signal) => {
      const page = await fetchReleases({
        from: releaseWindowStart(daysAgo),
        skip,
        limit: RELEASES_PAGE_SIZE,
        sort,
        order,
        signal,
      });
      return { items: page.items, total: page.total, more: skip + page.items.length < page.total };
    },
    releaseId,
  );
}
