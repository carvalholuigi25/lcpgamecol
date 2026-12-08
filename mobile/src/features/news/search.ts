import { findSource } from './feeds';
import type { NewsItem } from './parseFeed';

/** Lower case without accents, so "acao" finds "Ação" and "pokemon" finds "Pokémon". */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Articles whose title, summary, author or source name contain every word of `query`
 * (any order, case and accents ignored). An empty query returns `items` unchanged.
 */
export function searchNews(items: NewsItem[], query: string): NewsItem[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((item) => {
    const haystack = foldText(
      [item.title, item.summary, item.author ?? '', findSource(item.sourceId)?.name ?? ''].join(
        ' ',
      ),
    );
    return words.every((word) => haystack.includes(word));
  });
}
