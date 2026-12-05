import {
  clearOfflineCache as clearStore,
  getOfflineValue,
  setOfflineValue,
} from '@/storage/offlineCache';

import type { Game } from './services';

export type CachedGamesPage = {
  items: Game[];
  total: number | null;
  more: boolean;
};

const detailKey = (gameId: number) => `games:detail:${gameId}`;

export function gamesPageCacheKey(queryKey: string, skip: number): string {
  return `games:page:${queryKey}:${skip}`;
}

export async function readCachedGamesPage(key: string): Promise<CachedGamesPage | null> {
  try {
    return await getOfflineValue<CachedGamesPage>(key);
  } catch (error) {
    console.warn(`[offline-cache] Could not read games page ${key}.`, error);
    return null;
  }
}

export async function saveCachedGamesPage(key: string, page: CachedGamesPage): Promise<void> {
  try {
    await Promise.all(page.items.map((game) => setOfflineValue(detailKey(game.id), game)));
    await setOfflineValue(key, page);
  } catch (error) {
    console.warn(`[offline-cache] Could not save games page ${key}.`, error);
  }
}

export async function readCachedGame(gameId: number): Promise<Game | null> {
  try {
    return await getOfflineValue<Game>(detailKey(gameId));
  } catch (error) {
    console.warn(`[offline-cache] Could not read game ${gameId}.`, error);
    return null;
  }
}

export async function saveCachedGame(game: Game): Promise<void> {
  try {
    await setOfflineValue(detailKey(game.id), game);
  } catch (error) {
    console.warn(`[offline-cache] Could not save game ${game.id}.`, error);
  }
}

export async function clearGamesOfflineCache(): Promise<void> {
  try {
    await clearStore();
  } catch (error) {
    console.warn('[offline-cache] Could not clear cached games.', error);
  }
}
