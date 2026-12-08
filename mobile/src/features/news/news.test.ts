import { getOfflineValue, setOfflineValue } from '@/storage/offlineCache';

import { ALL_SOURCES, NEWS_SOURCES, findSource } from './feeds';
import { decodeEntities, htmlToText, mergeNews, parseFeed, type NewsItem } from './parseFeed';
import { searchNews } from './search';
import { fetchNews } from './services';

jest.mock('@/storage/offlineCache', () => ({
  getOfflineValue: jest.fn(),
  setOfflineValue: jest.fn(),
}));

const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>Feed</title>
  <link>https://example.com/</link>
  <item>
    <title>Mortal Kombat&#8217;s next game &amp; more</title>
    <link>https://example.com/a?utm=rss</link>
    <dc:creator><![CDATA[Jane Doe]]></dc:creator>
    <pubDate>Mon, 07 Dec 2026 11:00:00 +0000</pubDate>
    <guid isPermaLink="false">a-1</guid>
    <media:content medium="image" url="https://img.example.com/a.jpg?w=690&amp;q=85"/>
    <description><![CDATA[<p>First <b>paragraph</b>.</p><figure><iframe src="x"></iframe></figure><p>Second.</p>]]></description>
  </item>
  <item>
    <title><![CDATA[ Review: a mic ]]></title>
    <link>https://example.com/b</link>
    <pubDate>Mon, 07 Dec 2026 12:00:00 +0000</pubDate>
    <enclosure url="https://img.example.com/b.jpg" type="image/jpeg" length="0"/>
    <description>Short &lt;i&gt;text&lt;/i&gt;</description>
  </item>
  <item>
    <title>Body image only</title>
    <link>https://example.com/c</link>
    <content:encoded><![CDATA[<section><img src="https://img.example.com/c.png"/><p>Text</p></section>]]></content:encoded>
  </item>
  <item><title>No link</title></item>
  <item><title>Bad link</title><link>javascript:alert(1)</link></item>
</channel>
</rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom</title>
  <link href="https://atom.example.com/"/>
  <entry>
    <title type="html">Atom &lt;em&gt;post&lt;/em&gt;</title>
    <link rel="alternate" href="https://atom.example.com/post"/>
    <id>tag:atom,1</id>
    <updated>2026-12-06T10:00:00Z</updated>
    <author><name>Sam</name></author>
    <summary>Hello world</summary>
  </entry>
</feed>`;

describe('parseFeed', () => {
  it('reads RSS items with text, dates, authors and images', () => {
    const items = parseFeed(RSS, 'src');
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      id: 'src:a-1',
      sourceId: 'src',
      title: 'Mortal Kombat’s next game & more',
      link: 'https://example.com/a?utm=rss',
      summary: 'First paragraph. Second.',
      imageUrl: 'https://img.example.com/a.jpg?w=690&q=85',
      publishedAt: Date.UTC(2026, 11, 7, 11),
      author: 'Jane Doe',
    });
    expect(items[1]).toMatchObject({
      id: 'src:https://example.com/b',
      title: 'Review: a mic',
      summary: 'Short text',
      imageUrl: 'https://img.example.com/b.jpg',
      author: null,
    });
    expect(items[2]).toMatchObject({
      imageUrl: 'https://img.example.com/c.png',
      publishedAt: null,
    });
  });

  it('reads Atom entries', () => {
    expect(parseFeed(ATOM, 'atom')).toEqual([
      {
        id: 'atom:tag:atom,1',
        sourceId: 'atom',
        title: 'Atom post',
        link: 'https://atom.example.com/post',
        summary: 'Hello world',
        imageUrl: null,
        publishedAt: Date.UTC(2026, 11, 6, 10),
        author: 'Sam',
      },
    ]);
  });

  it('stops at the limit and survives junk', () => {
    expect(parseFeed(RSS, 'src', 1)).toHaveLength(1);
    expect(parseFeed('<html>not a feed</html>', 'src')).toEqual([]);
  });

  it('truncates long summaries on a word boundary', () => {
    const long = `<rss><item><title>T</title><link>https://x.test/</link><description>${'word '.repeat(100)}</description></item></rss>`;
    const [item] = parseFeed(long, 's');
    expect(item!.summary.length).toBeLessThanOrEqual(221);
    expect(item!.summary.endsWith('word…')).toBe(true);
  });
});

describe('text helpers', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('&lt;a&gt; &#x2019; &#8230; &hellip; &unknown;')).toBe(
      '<a> ’ … … &unknown;',
    );
  });

  it('decodes the accented letters Portuguese feeds escape, keeping their case', () => {
    expect(decodeEntities('f&atilde;s pr&oacute;ximas s&eacute;rie &Ccedil;&Atilde;O &ordm;')).toBe(
      'fãs próximas série ÇÃO º',
    );
  });

  it('strips tags and collapses whitespace', () => {
    expect(htmlToText('<p>a</p>\n\n<p>b<br/>c</p><script>x()</script>')).toBe('a b c');
  });
});

describe('sources', () => {
  it('include the Portuguese sites', () => {
    expect(findSource('instantgamingpt')?.url).toBe('https://news.instant-gaming.com/pt/rss.xml');
    expect(findSource('eurogamerpt')?.url).toBe('https://www.eurogamer.pt/feed');
    expect(findSource('ignpt')?.url).toBe('https://pt.ign.com/feed.xml');
  });

  it('have unique ids', () => {
    const ids = NEWS_SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(ALL_SOURCES);
  });
});

describe('searchNews', () => {
  const article = (id: string, extra: Partial<NewsItem>): NewsItem => ({
    id,
    sourceId: 'ignpt',
    title: '',
    link: `https://example.com/${id}`,
    summary: '',
    imageUrl: null,
    publishedAt: null,
    author: null,
    ...extra,
  });
  const items = [
    article('a', { title: 'Novo jogo de Ação da Capcom', author: 'Bruno Galvão' }),
    article('b', { title: 'Pokémon review', summary: 'A great handheld game' }),
    article('c', { title: 'Patch notes', sourceId: 'eurogamerpt' }),
  ];
  const ids = (query: string) => searchNews(items, query).map((item) => item.id);

  it('returns everything for an empty query', () => {
    expect(searchNews(items, '  ')).toBe(items);
  });

  it('ignores case and accents', () => {
    expect(ids('acao')).toEqual(['a']);
    expect(ids('POKEMON')).toEqual(['b']);
    expect(ids('galvao')).toEqual(['a']);
  });

  it('needs every word, in any order, across title, summary, author and source', () => {
    expect(ids('handheld pokemon')).toEqual(['b']);
    expect(ids('pokemon capcom')).toEqual([]);
    expect(ids('eurogamer pt')).toEqual(['c']);
  });
});

describe('mergeNews', () => {
  const item = (id: string, link: string, publishedAt: number | null): NewsItem => ({
    id,
    sourceId: 's',
    title: id,
    link,
    summary: '',
    imageUrl: null,
    publishedAt,
    author: null,
  });

  it('sorts newest first and drops repeated links', () => {
    const merged = mergeNews([
      [item('old', 'https://a.test/1', 1), item('undated', 'https://a.test/2', null)],
      [item('new', 'https://a.test/3/', 3), item('dupe', 'https://a.test/1?ref=x', 2)],
    ]);
    expect(merged.map((entry) => entry.id)).toEqual(['new', 'old', 'undated']);
  });
});

describe('fetchNews', () => {
  const fetchMock = jest.fn();
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    jest.mocked(setOfflineValue).mockResolvedValue();
  });
  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  const ok = (body: string) => ({ ok: true, status: 200, text: () => Promise.resolve(body) });

  it('loads one source and saves it for offline reading', async () => {
    fetchMock.mockResolvedValue(ok(RSS));
    const source = NEWS_SOURCES[0]!;
    const result = await fetchNews(source.id);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(source.url);
    expect(result.fromCache).toBe(false);
    expect(result.items.map((entry) => entry.title)[0]).toBe('Review: a mic');
    expect(setOfflineValue).toHaveBeenCalledWith(`news:${source.id}`, result.items);
  });

  it('merges every source and names the ones that failed', async () => {
    fetchMock.mockImplementation((url: string) =>
      url === NEWS_SOURCES[1]!.url
        ? Promise.resolve({ ok: false, status: 503 })
        : Promise.resolve(ok(RSS)),
    );
    const result = await fetchNews(ALL_SOURCES);
    expect(fetchMock).toHaveBeenCalledTimes(NEWS_SOURCES.length);
    expect(result.failedSources).toEqual([NEWS_SOURCES[1]!.name]);
    // The same links from several feeds appear once.
    expect(result.items).toHaveLength(3);
  });

  it('falls back to saved articles when every source fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    const saved = parseFeed(RSS, 'ign');
    jest.mocked(getOfflineValue).mockResolvedValue(saved);
    const result = await fetchNews('ign');
    expect(result).toEqual({
      items: saved,
      fromCache: true,
      failedSources: [],
      error: 'IGN: Network request failed',
    });
  });

  it('throws when offline with nothing saved', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    jest.mocked(getOfflineValue).mockResolvedValue(null);
    await expect(fetchNews('ign')).rejects.toThrow('IGN: Network request failed');
  });
});
