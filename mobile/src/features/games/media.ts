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
  const sources = [
    game.screenshot_url,
    ...(game.screenshots ?? []),
    game.image_url,
    game.cover_image_url,
  ];
  return [
    ...new Set(
      sources.map((value) => resolveAssetUrl(value)).filter((url): url is string => !!url),
    ),
  ];
}

/** The video id of a youtube.com/watch, youtu.be, /embed/ or /shorts/ link; null otherwise. */
export function youtubeId(url: string): string | null {
  const match =
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([\w-]{11})/i.exec(
      url,
    );
  return match?.[1] ?? null;
}
