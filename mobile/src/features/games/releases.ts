import { api, type Schemas } from '@/api';

import type { Game, SortOrder } from './services';

// routes/games/routes.py (/games/all-releases) and routes/games/igdb_imports.py.
// Releases are IGDB records, not library rows: their `id` is the IGDB id. Wishlisting or
// reviewing one first needs it imported into the library.

export type ReleaseSort = Schemas['ReleaseSort'];
export type ReleasePage = Schemas['GameReleasePage'];

export const RELEASES_PAGE_SIZE = 20;

/** Sort options offered in the releases screen, in display order. */
export const RELEASE_SORTS: { sort: ReleaseSort; label: string }[] = [
  { sort: 'release_date', label: 'Release date' },
  { sort: 'hype', label: 'Most anticipated' },
  { sort: 'title', label: 'Title' },
  { sort: 'user_rating', label: 'Rating' },
  { sort: 'critic_rating', label: 'Critic rating' },
];

/** Where the list starts: releases on or after this many days ago. */
export const RELEASE_WINDOWS: { key: string; daysAgo: number; label: string }[] = [
  { key: 'upcoming', daysAgo: 0, label: 'Upcoming' },
  { key: 'week', daysAgo: 7, label: 'Since last week' },
  { key: 'month', daysAgo: 30, label: 'Last 30 days' },
  { key: 'quarter', daysAgo: 90, label: 'Last 90 days' },
];

export type ReleasesQuery = {
  /** First release day (UTC); defaults to today on the server. */
  from: Date;
  skip: number;
  limit: number;
  sort?: ReleaseSort | undefined;
  order?: SortOrder | undefined;
  signal?: AbortSignal;
};

/** The UTC day `daysAgo` days before `now`. */
export function releaseWindowStart(daysAgo: number, now = new Date()): Date {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - daysAgo);
  return day;
}

/** GET /games/all-releases — one page of IGDB games released on or after `from`. */
export async function fetchReleases({ from, skip, limit, sort, order, signal }: ReleasesQuery) {
  const page = await api.get<ReleasePage>('/games/all-releases', {
    query: {
      year: from.getUTCFullYear(),
      month: from.getUTCMonth() + 1,
      day: from.getUTCDate(),
      skip,
      limit,
      ...(sort ? { sort } : {}),
      ...(order ? { order } : {}),
    },
    ...(signal ? { signal } : {}),
  });
  page.items.forEach(rememberRelease);
  return page;
}

export type IgdbStatus = {
  igdb_id: number;
  /** The library game this release became, or null when it was never imported. */
  game_id: number | null;
  wishlisted: boolean;
  favorite: boolean;
};

/** GET /games/igdb/{id} — whether a release is in the library and on the user's lists. */
export function fetchIgdbStatus(igdbId: number, signal?: AbortSignal) {
  return api.get<IgdbStatus>(`/games/igdb/${igdbId}`, signal ? { signal } : {});
}

/** POST /games/igdb/{id}/import — add a release to the library (or get the earlier copy). */
export function importIgdbGame(igdbId: number) {
  return api.post<IgdbStatus>(`/games/igdb/${igdbId}/import`);
}

// The API cannot fetch a single release by id, so the details screen reads the copy the
// list loaded. Bounded so a long scroll session does not keep every page alive.
const CACHE_LIMIT = 500;
const releaseCache = new Map<number, Game>();

export function rememberRelease(game: Game) {
  releaseCache.delete(game.id);
  releaseCache.set(game.id, game);
  if (releaseCache.size > CACHE_LIMIT) {
    const oldest = releaseCache.keys().next().value;
    if (oldest !== undefined) releaseCache.delete(oldest);
  }
}

export function cachedRelease(igdbId: number): Game | null {
  return releaseCache.get(igdbId) ?? null;
}
