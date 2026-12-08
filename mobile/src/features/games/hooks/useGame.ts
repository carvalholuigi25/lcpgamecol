import { useCallback, useEffect, useState } from 'react';

import { ApiError, NetworkError } from '@/api';

import { readCachedGame, saveCachedGame } from '../offlineCache';
import { errorMessage, fetchGame, type Game } from '../services';

type Result = {
  key: string;
  game: Game | null;
  error: string | null;
  notFound: boolean;
  fromCache: boolean;
};

/** Loads one game by the route's `gameId` param. `retry()` fetches it again. */
export function useGame(gameIdParam: string | undefined) {
  const gameId = Number(gameIdParam);
  const validId = Number.isInteger(gameId) && gameId > 0;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  // Loading is derived: the last result belongs to a different id/attempt.
  const key = `${gameId}:${attempt}`;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    let requestSettled = false;
    readCachedGame(gameId)
      .then((game) => {
        if (game && !controller.signal.aborted && !requestSettled)
          setResult({ key, game, error: null, notFound: false, fromCache: true });
      })
      .catch((error: unknown) => {
        console.warn(`[offline-cache] Could not read cached game ${gameId}.`, error);
      });
    fetchGame(gameId, controller.signal)
      .then(async (game) => {
        requestSettled = true;
        await saveCachedGame(game);
        setResult({ key, game, error: null, notFound: false, fromCache: false });
      })
      .catch((error: unknown) => {
        requestSettled = true;
        if (controller.signal.aborted) return;
        const notFound = error instanceof ApiError && error.isNotFound;
        if (error instanceof NetworkError) {
          void readCachedGame(gameId).then((cached) => {
            if (!controller.signal.aborted && cached)
              setResult({ key, game: cached, error: null, notFound: false, fromCache: true });
            else if (!controller.signal.aborted)
              setResult({
                key,
                game: null,
                error: errorMessage(error),
                notFound: false,
                fromCache: false,
              });
          });
          return;
        }
        setResult({ key, game: null, error: errorMessage(error), notFound, fromCache: false });
      });
    return () => controller.abort();
  }, [gameId, validId, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!validId) {
    return { game: null, loading: false, error: null, notFound: true, fromCache: false, retry };
  }
  const current = result?.key === key ? result : null;
  return {
    game: current?.game ?? null,
    loading: current === null,
    error: current?.error ?? null,
    notFound: current?.notFound ?? false,
    fromCache: current?.fromCache ?? false,
    retry,
  };
}
