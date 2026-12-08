import { api } from '@/api';

import { setFavorite, setWishlisted } from './lists';
import {
  galleryImages,
  gamePosterSources,
  gameTrailers,
  igdbImageSize,
  imageSources,
  trailerKind,
  youtubeId,
} from './media';
import {
  htmlToText,
  reportReview,
  saveMyReview,
  textToHtml,
  toggleReviewReaction,
} from './reviews';

describe('youtubeId', () => {
  it('reads watch, short, embed and shorts links', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=PIF_fqFZEuk')).toBe('PIF_fqFZEuk');
    expect(youtubeId('https://www.youtube.com/watch?feature=x&v=PIF_fqFZEuk')).toBe('PIF_fqFZEuk');
    expect(youtubeId('https://youtu.be/PIF_fqFZEuk?t=3')).toBe('PIF_fqFZEuk');
    expect(youtubeId('https://www.youtube.com/embed/PIF_fqFZEuk')).toBe('PIF_fqFZEuk');
    expect(youtubeId('https://www.youtube.com/shorts/PIF_fqFZEuk')).toBe('PIF_fqFZEuk');
    expect(youtubeId('https://vimeo.com/123')).toBeNull();
  });
});

describe('galleryImages / gameTrailers', () => {
  it('prefers the lists, falls back to the single fields, and drops blanks and duplicates', () => {
    expect(
      galleryImages({
        screenshots: ['https://a/1.jpg', 'https://a/1.jpg', ''],
        screenshot_url: 'x',
      }),
    ).toEqual(['https://a/1.jpg']);
    expect(galleryImages({ screenshots: [], screenshot_url: 'https://a/2.jpg' })).toEqual([
      'https://a/2.jpg',
    ]);
    expect(galleryImages({ screenshots: [], screenshot_url: '' })).toEqual([]);

    expect(gameTrailers({ trailers: [], trailer_url: 'https://youtu.be/PIF_fqFZEuk' })).toEqual([
      {
        url: 'https://youtu.be/PIF_fqFZEuk',
        thumbnails: [
          'https://i.ytimg.com/vi/PIF_fqFZEuk/hq720.jpg',
          'https://i.ytimg.com/vi/PIF_fqFZEuk/mqdefault.jpg',
          'https://i.ytimg.com/vi/PIF_fqFZEuk/hqdefault.jpg',
        ],
        kind: 'youtube',
        youtubeId: 'PIF_fqFZEuk',
      },
    ]);
    expect(gameTrailers({ trailers: ['https://example.com/t.mp4'], trailer_url: '' })).toEqual([
      { url: 'https://example.com/t.mp4', thumbnails: [], kind: 'file', youtubeId: null },
    ]);
  });

  it('resolves uploaded trailer files against the asset server', () => {
    const [trailer] = gameTrailers({ trailers: ['/uploads/trailer.mp4'], trailer_url: '' });
    expect(trailer!.kind).toBe('file');
    expect(trailer!.url).toMatch(/^https?:\/\/.+\/uploads\/trailer\.mp4$/);
  });
});

describe('gamePosterSources', () => {
  it('lists wide images first, then the cover, resolved and without repeats', () => {
    expect(
      gamePosterSources({
        screenshot_url: 'https://a/1.jpg',
        screenshots: ['https://a/1.jpg', 'https://a/2.jpg', ''],
        image_url: null,
        cover_image_url: '//images.igdb.com/c.jpg',
      }),
    ).toEqual(['https://a/1.jpg', 'https://a/2.jpg', 'https://images.igdb.com/c.jpg']);
    expect(
      gamePosterSources({
        screenshot_url: '',
        screenshots: [],
        image_url: '',
        cover_image_url: '',
      }),
    ).toEqual([]);
  });
});

describe('IGDB image sizes', () => {
  const shot = 'https://images.igdb.com/igdb/image/upload/t_screenshot_med_2x/sc1.jpg';

  it('swaps the size of IGDB images and leaves other hosts alone', () => {
    expect(igdbImageSize(shot, '1080p')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_1080p/sc1.jpg',
    );
    expect(igdbImageSize('https://cdn.test/t_thumb/a.jpg', '1080p')).toBeNull();
  });

  it('tries the sizes first and always ends with the stored URL', () => {
    expect(imageSources(shot, ['1080p', 'screenshot_med_2x'])).toEqual([
      'https://images.igdb.com/igdb/image/upload/t_1080p/sc1.jpg',
      shot,
    ]);
    expect(imageSources('https://cdn.test/a.jpg', ['1080p'])).toEqual(['https://cdn.test/a.jpg']);
  });
});

describe('trailerKind', () => {
  it('plays YouTube and video files in the app, and opens everything else', () => {
    expect(trailerKind('https://youtu.be/PIF_fqFZEuk')).toBe('youtube');
    expect(trailerKind('https://cdn.test/a.MP4?sig=1')).toBe('file');
    expect(trailerKind('https://cdn.test/live/master.m3u8')).toBe('file');
    expect(trailerKind('https://cdn.test/a.webm#t=3')).toBe('file');
    expect(trailerKind('uploads/clip')).toBe('file');
    expect(trailerKind('https://vimeo.com/123')).toBe('external');
    expect(trailerKind('https://example.com/mp4-trailers')).toBe('external');
  });
});

describe('review text', () => {
  it('turns editor HTML into plain text with line breaks', () => {
    expect(htmlToText('<p>Great <strong>game</strong> &amp; fun</p><p>Line&nbsp;2</p>')).toBe(
      'Great game & fun\nLine 2',
    );
    expect(htmlToText('<ul><li data-list="bullet">a</li><li>b</li></ul>')).toBe('• a\n• b');
    expect(htmlToText('plain <3 text')).toBe('plain <3 text');
    expect(htmlToText(null)).toBe('');
  });

  it('escapes plain text into paragraphs and round-trips', () => {
    expect(textToHtml('  ')).toBe('');
    expect(textToHtml('I <3 it\n\nA & B')).toBe('<p>I &lt;3 it</p><p><br></p><p>A &amp; B</p>');
    expect(htmlToText(textToHtml('I <3 it\nA & B'))).toBe('I <3 it\nA & B');
  });
});

describe('requests', () => {
  const put = jest.spyOn(api, 'put').mockResolvedValue({});
  const post = jest.spyOn(api, 'post').mockResolvedValue({});
  const del = jest.spyOn(api, 'delete').mockResolvedValue({});
  beforeEach(() => {
    put.mockClear();
    post.mockClear();
    del.mockClear();
  });

  it('adds with PUT and removes with DELETE', async () => {
    await setWishlisted(7, true);
    await setFavorite(7, false);
    expect(put).toHaveBeenCalledWith('/games/7/wishlist');
    expect(del).toHaveBeenCalledWith('/games/7/favorite');
  });

  it('saves a review with HTML body, or null when empty', async () => {
    await saveMyReview(7, 4, 'Nice');
    await saveMyReview(7, 5, '   ');
    expect(put).toHaveBeenNthCalledWith(1, '/games/7/reviews/mine', {
      rating: 4,
      body: '<p>Nice</p>',
    });
    expect(put).toHaveBeenNthCalledWith(2, '/games/7/reviews/mine', { rating: 5, body: null });
  });

  it('toggles a reaction and reports a review with optional details', async () => {
    await toggleReviewReaction(7, 3, '👍');
    await reportReview(7, 3, 'spoilers', '  ');
    await reportReview(7, 3, 'other', ' Off-topic ad ');
    expect(post).toHaveBeenNthCalledWith(1, '/games/7/reviews/3/reactions', { emoji: '👍' });
    expect(post).toHaveBeenNthCalledWith(2, '/games/7/reviews/3/report', {
      reason: 'spoilers',
      details: null,
    });
    expect(post).toHaveBeenNthCalledWith(3, '/games/7/reviews/3/report', {
      reason: 'other',
      details: 'Off-topic ad',
    });
  });
});
