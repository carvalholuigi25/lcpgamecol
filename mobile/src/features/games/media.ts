import { resolveAssetUrl } from '@/api';

import type { Game } from './services';

/**
 * How a trailer plays: `youtube` in the in-app YouTube player, `file` (an mp4, webm, mov or
 * HLS stream, or an upload on our server) in the in-app video player, anything else (Vimeo,
 * other sites) by opening the link.
 */
export type TrailerKind = 'youtube' | 'file' | 'external';

export type Trailer = {
  /** The link to open (YouTube watch page or any other video URL). */
  url: string;
  /**
   * Preview images to try in order (YouTube only; empty otherwise): 16:9 sizes first, so
   * the tile is not letterboxed, then the 4:3 one every video has.
   */
  thumbnails: string[];
  kind: TrailerKind;
  /** The 11-character video id when `kind` is `youtube`. */
  youtubeId: string | null;
};

const VIDEO_FILE = /\.(mp4|m4v|mov|webm|m3u8|ogv)(?:[?#]|$)/i;

export function trailerKind(url: string): TrailerKind {
  if (youtubeId(url)) return 'youtube';
  if (VIDEO_FILE.test(url) || /^\/?uploads\//i.test(url)) return 'file';
  return 'external';
}

/**
 * Screenshots for the gallery: the `screenshots` list, falling back to the single
 * `screenshot_url`. Resolved against the asset base URL, without duplicates.
 */
export function galleryImages(game: Pick<Game, 'screenshots' | 'screenshot_url'>): string[] {
  const sources = game.screenshots?.length ? game.screenshots : [game.screenshot_url];
  const urls = sources.map((value) => resolveAssetUrl(value)).filter((url): url is string => !!url);
  return [...new Set(urls)];
}

const IGDB_SIZE = /^(https?:\/\/images\.igdb\.com\/igdb\/image\/upload\/)t_[a-z0-9_]+(\/)/i;

/** The same IGDB image in another size ("t_thumb" → "t_1080p"); null for other hosts. */
export function igdbImageSize(url: string, size: string): string | null {
  return IGDB_SIZE.test(url) ? url.replace(IGDB_SIZE, `$1t_${size}$2`) : null;
}

/**
 * Sources to try for one image, best first: the IGDB `sizes` (when it is an IGDB image),
 * then the stored URL as given, so a size IGDB lacks still falls back to the original.
 */
export function imageSources(url: string, sizes: string[]): string[] {
  const sized = sizes.map((size) => igdbImageSize(url, size));
  return [...new Set([...sized, url].filter((value): value is string => !!value))];
}

/** IGDB sizes per use: tiles in the strip, the full-screen viewer, the cover, the hero. */
export const IMAGE_SIZES = {
  thumb: ['screenshot_med_2x', 'screenshot_big'],
  full: ['1080p', '720p', 'screenshot_huge'],
  cover: ['cover_big_2x', 'cover_big'],
  hero: ['screenshot_huge', '720p'],
} as const satisfies Record<string, string[]>;

/** Trailers for the gallery: the `trailers` list, falling back to the single `trailer_url`. */
export function gameTrailers(game: Pick<Game, 'trailers' | 'trailer_url'>): Trailer[] {
  const sources = game.trailers?.length ? game.trailers : [game.trailer_url];
  const urls = [...new Set(sources.map((value) => value?.trim()).filter((url) => !!url))];
  return urls.map((raw) => {
    const id = youtubeId(raw!);
    const kind = trailerKind(raw!);
    // Uploads are stored as paths on our server ("/uploads/x.mp4").
    const url = kind === 'file' ? (resolveAssetUrl(raw) ?? raw!) : raw!;
    return { url, thumbnails: id ? youtubeThumbnails(id) : [], kind, youtubeId: id };
  });
}

/**
 * YouTube preview images, best first. `hq720` (1280×720) is missing for some older videos
 * and `mqdefault` (320×180) is small but always 16:9; `hqdefault` (480×360) always exists
 * but has black bars above and below.
 */
export function youtubeThumbnails(id: string): string[] {
  return ['hq720', 'mqdefault', 'hqdefault'].map(
    (name) => `https://i.ytimg.com/vi/${id}/${name}.jpg`,
  );
}

/**
 * Wide images of the game, best first, for places that need *something* to show: the hero,
 * and the poster behind a trailer that has no preview of its own. Ends with the cover.
 */
export function gamePosterSources(
  game: Pick<Game, 'screenshot_url' | 'screenshots' | 'image_url' | 'cover_image_url'>,
): string[] {
  const wide = [game.screenshot_url, ...(game.screenshots ?? [])]
    .map((value) => resolveAssetUrl(value))
    .filter((url): url is string => !!url)
    // Screenshots are stored mid-sized; the hero is as wide as the screen.
    .flatMap((url) => imageSources(url, [...IMAGE_SIZES.hero]));
  const covers = [game.image_url, game.cover_image_url].map((value) => resolveAssetUrl(value));
  return [...new Set([...wide, ...covers].filter((url): url is string => !!url))];
}

/** The video id of a youtube.com/watch, youtu.be, /embed/ or /shorts/ link; null otherwise. */
export function youtubeId(url: string): string | null {
  const match =
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([\w-]{11})/i.exec(
      url,
    );
  return match?.[1] ?? null;
}
