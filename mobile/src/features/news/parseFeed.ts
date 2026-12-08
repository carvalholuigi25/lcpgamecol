/** One article from a feed, already cleaned of HTML. */
export type NewsItem = {
  /** Unique across sources: `<sourceId>:<guid or link>`. */
  id: string;
  sourceId: string;
  title: string;
  link: string;
  summary: string;
  imageUrl: string | null;
  /** Milliseconds since the epoch, or null when the feed gave no readable date. */
  publishedAt: number | null;
  author: string | null;
};

const SUMMARY_LENGTH = 220;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  bull: '•',
};

// HTML's names for U+00A0–U+00FF (Latin-1), in code point order: the accented letters
// Portuguese, Spanish and French feeds escape (&atilde;, &ccedil;, &Eacute;…).
const LATIN1_NAMES = (
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr ' +
  'deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 ' +
  'iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml ' +
  'Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash ' +
  'Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ' +
  'ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc ' +
  'otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
).split(' ');
LATIN1_NAMES.forEach((name, index) => {
  NAMED_ENTITIES[name] ??= String.fromCharCode(0xa0 + index);
});

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1] === 'x' || entity[1] === 'X'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    // Exact case first: &Atilde; and &atilde; are different letters.
    return NAMED_ENTITIES[entity] ?? NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function unwrapCdata(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** Raw inner text of the first `<name>` element (CDATA unwrapped, entities kept). */
function tagContent(block: string, name: string): string | null {
  const tag = escapeRegExp(name);
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  return match ? unwrapCdata(match[1]!).trim() : null;
}

/** Text of the first `<name>` element: CDATA unwrapped and entities decoded. */
function tagText(block: string, name: string): string | null {
  const raw = tagContent(block, name);
  if (raw === null) return null;
  const text = decodeEntities(raw).trim();
  return text || null;
}

/** Opening tags `<name ...>` (self-closing or not) with their attributes. */
function openingTags(block: string, name: string): Record<string, string>[] {
  const pattern = new RegExp(`<${escapeRegExp(name)}\\s([^>]*?)/?>`, 'gi');
  const tags: Record<string, string>[] = [];
  for (const match of block.matchAll(pattern)) {
    const attributes: Record<string, string> = {};
    for (const attribute of match[1]!.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      attributes[attribute[1]!.toLowerCase()] = decodeEntities(attribute[3] ?? attribute[4] ?? '');
    }
    tags.push(attributes);
  }
  return tags;
}

function stripTags(html: string): string {
  return html
    .replace(/<(script|style|figure|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '');
}

/**
 * Plain text from an HTML fragment, whitespace collapsed. Runs twice because many feeds
 * escape their HTML (`&lt;p&gt;`), which only turns into tags once decoded; a literal
 * "a < b" survives, since only `<` followed by a letter or `/` counts as a tag.
 */
export function htmlToText(html: string): string {
  return decodeEntities(stripTags(decodeEntities(stripTags(html))))
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > length * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:–—-]+$/, '')}…`;
}

function isWebUrl(value: string | null | undefined): value is string {
  return !!value && /^https?:\/\//i.test(value.trim());
}

const isImageType = (type: string | undefined) => !type || type.toLowerCase().startsWith('image/');

function firstImage(block: string, bodies: (string | null)[]): string | null {
  for (const tag of openingTags(block, 'media:thumbnail')) {
    if (isWebUrl(tag.url)) return tag.url;
  }
  for (const tag of openingTags(block, 'media:content')) {
    const image = tag.medium ? tag.medium === 'image' : isImageType(tag.type);
    if (image && isWebUrl(tag.url)) return tag.url;
  }
  for (const tag of openingTags(block, 'enclosure')) {
    if (tag.type?.toLowerCase().startsWith('image/') && isWebUrl(tag.url)) return tag.url;
  }
  for (const body of bodies) {
    if (!body) continue;
    const img = /<img\b[^>]*?\ssrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(body);
    const src = img ? decodeEntities(img[2] ?? img[3] ?? '') : null;
    if (isWebUrl(src)) return src;
  }
  return null;
}

function parseDate(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function atomLink(block: string): string | null {
  const links = openingTags(block, 'link');
  const alternate = links.find((link) => !link.rel || link.rel === 'alternate');
  return (alternate ?? links[0])?.href ?? null;
}

function parseEntry(block: string, sourceId: string, atom: boolean): NewsItem | null {
  const title = htmlToText(tagContent(block, 'title') ?? '');
  const link = atom ? atomLink(block) : (tagText(block, 'link') ?? null);
  if (!title || !isWebUrl(link)) return null;

  const description = tagContent(block, atom ? 'summary' : 'description');
  const content = tagContent(block, atom ? 'content' : 'content:encoded');
  const summarySource = description || content || '';
  const guid = tagText(block, atom ? 'id' : 'guid') ?? link;
  const author = atom
    ? tagText(tagContent(block, 'author') ?? '', 'name')
    : (tagText(block, 'dc:creator') ?? tagText(block, 'author'));

  return {
    id: `${sourceId}:${guid}`,
    sourceId,
    title,
    link: link.trim(),
    summary: truncate(htmlToText(summarySource), SUMMARY_LENGTH),
    imageUrl: firstImage(block, [description, content, tagContent(block, 'dc:content')]),
    publishedAt: parseDate(
      tagText(block, 'pubDate') ??
        tagText(block, 'published') ??
        tagText(block, 'updated') ??
        tagText(block, 'dc:date'),
    ),
    author: author ? htmlToText(author) : null,
  };
}

/**
 * Articles of an RSS 2.0 or Atom document, in feed order. A small regex reader instead of
 * an XML library: feeds are flat, and anything it cannot read is skipped, never thrown.
 */
export function parseFeed(xml: string, sourceId: string, limit = 30): NewsItem[] {
  const items: NewsItem[] = [];
  const atom = !/<item[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const pattern = atom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi;
  for (const match of xml.matchAll(pattern)) {
    const item = parseEntry(match[0], sourceId, atom);
    if (item) items.push(item);
    if (items.length >= limit) break;
  }
  return items;
}

/** Newest first (undated last), without repeating a link shared by two feeds. */
export function mergeNews(lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((item) => {
      const key = item.link.replace(/[?#].*$/, '').replace(/\/$/, '');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
}
