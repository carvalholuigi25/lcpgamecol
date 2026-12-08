import { getOfflineValue, setOfflineValue } from '@/storage/offlineCache';

import { ALL_SOURCES, NEWS_SOURCES, findSource, type NewsSource } from './feeds';
import { mergeNews, parseFeed, type NewsItem } from './parseFeed';

const FEED_TIMEOUT_MS = 15_000;
const ITEMS_PER_FEED = 30;

export type NewsResult = {
  items: NewsItem[];
  /** True when the network failed and these are the articles saved on this device. */
  fromCache: boolean;
  /** Names of sources that could not be loaded this time (the rest still show). */
  failedSources: string[];
  /** Why the refresh failed, when showing saved articles. */
  error: string | null;
};

const cacheKey = (sourceId: string) => `news:${sourceId}`;

/** Fetch one feed, giving up after FEED_TIMEOUT_MS or when `signal` aborts. */
export async function fetchSource(source: NewsSource, signal?: AbortSignal): Promise<NewsItem[]> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, FEED_TIMEOUT_MS);
  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
    });
    if (!response.ok) throw new Error(`${source.name}: HTTP ${response.status}`);
    return parseFeed(await response.text(), source.id, ITEMS_PER_FEED);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (controller.signal.aborted) throw new Error(`${source.name}: timed out`);
    throw error instanceof Error && error.message.startsWith(source.name)
      ? error
      : new Error(`${source.name}: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * Articles of one source, or of every source merged (`ALL_SOURCES`). Sources that fail are
 * skipped; if all fail, the last saved copy is returned instead, and failing that, it throws.
 */
export async function fetchNews(sourceId: string, signal?: AbortSignal): Promise<NewsResult> {
  const single = findSource(sourceId);
  const sources = single ? [single] : NEWS_SOURCES;
  const key = cacheKey(single ? single.id : ALL_SOURCES);

  const results = await Promise.allSettled(sources.map((source) => fetchSource(source, signal)));
  if (signal?.aborted) throw new Error('aborted');

  const loaded = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const failures = results.flatMap((result, index) =>
    result.status === 'rejected' ? [{ source: sources[index]!, reason: result.reason }] : [],
  );

  if (loaded.length) {
    const items = mergeNews(loaded);
    void setOfflineValue(key, items).catch((error: unknown) =>
      console.warn('[news] Could not save articles for offline reading.', error),
    );
    return {
      items,
      fromCache: false,
      failedSources: failures.map((failure) => failure.source.name),
      error: null,
    };
  }

  const reason = failures[0]?.reason;
  const message = reason instanceof Error ? reason.message : String(reason ?? 'Unknown error');
  const cached = await getOfflineValue<NewsItem[]>(key).catch(() => null);
  if (cached?.length) {
    return { items: cached, fromCache: true, failedSources: [], error: message };
  }
  throw new Error(message);
}
