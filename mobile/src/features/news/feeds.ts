/** A gaming news site whose RSS or Atom feed the News tab reads. */
export type NewsSource = {
  id: string;
  name: string;
  url: string;
};

// Public feeds, checked to answer with RSS 2.0 and an image per item (media:content,
// media:thumbnail, enclosure or an <img> in the body). Order = order of the filter chips.
export const NEWS_SOURCES: readonly NewsSource[] = [
  { id: 'ign', name: 'IGN', url: 'https://feeds.feedburner.com/ign/all' },
  { id: 'gamespot', name: 'GameSpot', url: 'https://www.gamespot.com/feeds/mashup/' },
  { id: 'eurogamer', name: 'Eurogamer', url: 'https://www.eurogamer.net/feed' },
  { id: 'kotaku', name: 'Kotaku', url: 'https://kotaku.com/rss' },
  { id: 'pcgamer', name: 'PC Gamer', url: 'https://www.pcgamer.com/rss/' },
  { id: 'rps', name: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed' },
  { id: 'nintendolife', name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/latest' },
  { id: 'pushsquare', name: 'Push Square', url: 'https://www.pushsquare.com/feeds/latest' },
  { id: 'psblog', name: 'PlayStation Blog', url: 'https://blog.playstation.com/feed/' },
  // Portuguese (Portugal) sites.
  {
    id: 'instantgamingpt',
    name: 'Instant Gaming PT',
    url: 'https://news.instant-gaming.com/pt/rss.xml',
  },
  { id: 'eurogamerpt', name: 'Eurogamer PT', url: 'https://www.eurogamer.pt/feed' },
  { id: 'ignpt', name: 'IGN PT', url: 'https://pt.ign.com/feed.xml' },
];

/** Chip that merges every source, newest first. */
export const ALL_SOURCES = 'all';

export function findSource(id: string): NewsSource | undefined {
  return NEWS_SOURCES.find((source) => source.id === id);
}
