import { useRequest } from '@/hooks/useRequest';

import { fetchNews } from './services';

/** Articles for `sourceId` (a source id or ALL_SOURCES), with pull-to-refresh and retry. */
export function useNews(sourceId: string) {
  return useRequest(`news:${sourceId}`, (signal) => fetchNews(sourceId, signal));
}
