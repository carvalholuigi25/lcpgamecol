import { api, ApiError, NetworkError, resolveAssetUrl, type Schemas } from '@/api';

export type Game = Schemas['Game'];
export type GamePage = Schemas['GamePage'];
export type GameSort = Schemas['GameSort'];
export type SortOrder = Schemas['SortOrder'];

/** Sort options offered in the games screen, in display order. */
export const GAME_SORTS: { sort: GameSort; order?: SortOrder; label: string }[] = [
  { sort: 'added', label: 'Recently added' },
  { sort: 'title', order: 'asc', label: 'Title' },
  { sort: 'release_date', order: 'desc', label: 'Release date' },
  { sort: 'user_rating', order: 'desc', label: 'Rating' },
  { sort: 'critic_rating', order: 'desc', label: 'Critic rating' },
  { sort: 'hours_played', order: 'desc', label: 'Most played' },
];

export type GamesPageQuery = {
  skip: number;
  limit: number;
  sort?: GameSort;
  order?: SortOrder;
  signal?: AbortSignal;
};

// The backend mounts every route module behind get_current_user (routes/__init__.py), so
// games requests must carry the session: default `auth` (Bearer/cookie + refresh on 401).

/** GET /games/page — one page of games plus the total count (requires sign-in). */
export function fetchGamesPage({ skip, limit, sort, order, signal }: GamesPageQuery) {
  return api.get<GamePage>('/games/page', {
    query: { skip, limit, sort, order },
    ...(signal ? { signal } : {}),
  });
}

export type GamePlatform = Schemas['Gameplatforms'];

/** Platform choices for the search filter (the backend's Gameplatforms enum). */
export const GAME_PLATFORMS = [
  'PC',
  'Windows',
  'Linux',
  'MAC',
  'SteamOS',
  'PlayStation',
  'PlayStation 2',
  'PlayStation 3',
  'PlayStation 4',
  'PlayStation 5',
  'PlayStation Portable',
  'PlayStation Vita',
  'Xbox',
  'Xbox 360',
  'Xbox One',
  'Xbox Series X',
  'Xbox Series S',
  'Nintendo',
  'Nintendo 64',
  'Nintendo GameCube',
  'Nintendo Wii',
  'Nintendo Wii U',
  'Nintendo Switch',
  'Nintendo 2DS',
  'Nintendo 3DS',
  'Sega',
  'Sega Genesis Mega Drive',
  'Arcade',
  'Android',
  'iOS',
  'Mobile',
  'Other',
] as const satisfies readonly GamePlatform[];

/**
 * Common genres for the search filter: `value` is the IGDB genre name the API matches (any
 * part of the genre text), `label` the English UI text (an i18n key).
 */
export const GAME_GENRES: { value: string; label: string }[] = [
  { value: 'Action', label: 'Action' },
  { value: 'Adventure', label: 'Adventure' },
  { value: 'Fighting', label: 'Fighting' },
  // "Platform" would clash with the device platform label.
  { value: 'Platform', label: 'Platformer' },
  { value: 'Puzzle', label: 'Puzzle' },
  { value: 'Racing', label: 'Racing' },
  { value: 'Role-playing (RPG)', label: 'Role-playing (RPG)' },
  { value: 'Shooter', label: 'Shooter' },
  { value: 'Simulator', label: 'Simulator' },
  { value: 'Sport', label: 'Sport' },
  { value: 'Strategy', label: 'Strategy' },
  { value: 'Indie', label: 'Indie' },
  { value: 'Arcade', label: 'Arcade' },
];

/** Optional /games/search filters (each matches any part of the stored text). */
export type GameFilters = {
  genre?: string | undefined;
  platform?: string | undefined;
  releaseYear?: number | undefined;
};

/** True when at least one filter is set. */
export function hasFilters(filters: GameFilters | undefined): boolean {
  return !!(filters && (filters.genre || filters.platform || filters.releaseYear));
}

/**
 * GET /games/search — case-insensitive title / genre / platform match and an exact release
 * year. Returns a plain list (no total), so callers treat a short page as the last one.
 */
export function searchGames({
  title,
  genre,
  platform,
  releaseYear,
  skip,
  limit,
  sort,
  order,
  signal,
}: GamesPageQuery & GameFilters & { title?: string | undefined }) {
  return api.get<Game[]>('/games/search', {
    query: {
      ...(title ? { title } : {}),
      ...(genre ? { genre } : {}),
      ...(platform ? { platforms: platform } : {}),
      ...(releaseYear ? { release_year: releaseYear } : {}),
      skip,
      limit,
      ...(sort ? { sort } : {}),
      ...(order ? { order } : {}),
    },
    ...(signal ? { signal } : {}),
  });
}

/** GET /games/{id} — a single game (requires sign-in). Throws ApiError 404 when missing. */
export function fetchGame(gameId: number, signal?: AbortSignal) {
  return api.get<Game>(`/games/${gameId}`, signal ? { signal } : {});
}

/** Best image for a list thumbnail / detail hero, resolved against the asset base URL. */
export function gameCoverUrl(game: Game): string | null {
  return resolveAssetUrl(game.cover_image_url || game.image_url || game.screenshot_url);
}

/**
 * Platforms, game modes and editions arrive as an array of strings, an array of
 * `{ id, name }` objects, a comma-separated string or null. Normalize to a string list.
 */
export function toNameList(value: Game['platforms'] | Game['gamemodes'] | Game['editions']) {
  if (!value) return [];
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return value.map((item) => (typeof item === 'string' ? item : (item.name ?? ''))).filter(Boolean);
}

/** Ratings are shown as-is like the web shelf (one decimal); 0/null means "not rated". */
export function formatRating(value: number | null | undefined): string | null {
  return value ? `${Number(value.toFixed(1))}` : null;
}

/** A user-facing message for a failed request. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof NetworkError) return error.message;
  return error instanceof Error ? error.message : String(error);
}
