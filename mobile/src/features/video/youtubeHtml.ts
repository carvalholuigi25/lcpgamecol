import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The page the YouTube player runs in. YouTube's IFrame API drives the video with its own
 * controls hidden (`controls: 0`); the app draws its controls under the picture and talks to
 * the page through `window.rnCommand(...)` (in) and `ReactNativeWebView.postMessage` (out).
 */

/** app.config.ts → android.package; used if the build's config cannot be read (tests). */
const FALLBACK_APP_ID = 'com.luiscardev29.lcpgamecolwapp';

type AppIds = { android?: { package?: string }; ios?: { bundleIdentifier?: string } };

/**
 * The origin the player page is loaded with, which becomes the embed's Referer. YouTube
 * refuses embeds without one ("error 153"), and asks native apps to send
 * `https://<app ID>`: the Android package or iOS bundle ID the store knows the app by,
 * the same in every environment (not a server address: no request goes there).
 * https://developers.google.com/youtube/terms/required-minimum-functionality#referer-format
 */
export function youtubePageOrigin(
  os: string = Platform.OS,
  config: AppIds | null | undefined = Constants.expoConfig,
): string {
  const appId =
    (os === 'ios' ? config?.ios?.bundleIdentifier : config?.android?.package) ??
    config?.android?.package ??
    FALLBACK_APP_ID;
  return `https://${appId.toLowerCase()}`;
}

export const YOUTUBE_PAGE_ORIGIN = youtubePageOrigin();

export type YouTubeMessage =
  | { type: 'ready'; duration: number; muted: boolean }
  /** YT.PlayerState: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. */
  | { type: 'state'; state: number }
  | { type: 'time'; currentTime: number; duration: number; buffered: number }
  | { type: 'muted'; muted: boolean }
  /** YouTube error code (2, 5, 100, 101, 150, …) or "network" when the API did not load. */
  | { type: 'error'; code: number | string };

export type YouTubeCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'seek'; seconds: number }
  | { type: 'mute'; muted: boolean };

export const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } as const;

/** JSON that is also safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export function youtubeCommandScript(command: YouTubeCommand): string {
  return `window.rnCommand && window.rnCommand(${scriptJson(command)}); true;`;
}

export function parseYouTubeMessage(data: string): YouTubeMessage | null {
  try {
    const message = JSON.parse(data) as YouTubeMessage;
    return message && typeof message.type === 'string' ? message : null;
  } catch {
    return null;
  }
}

/** Codes that mean "this video will never play embedded", not a passing hiccup. */
export function youtubeErrorIsPermanent(code: number | string): boolean {
  return code === 2 || code === 100 || code === 101 || code === 150 || code === 152 || code === 153;
}

export function youtubePlayerHtml(videoId: string, { autoPlay = true } = {}): string {
  const config = {
    videoId,
    host: 'https://www.youtube-nocookie.com',
    playerVars: {
      autoplay: autoPlay ? 1 : 0,
      controls: 0,
      playsinline: 1,
      rel: 0,
      fs: 0,
      iv_load_policy: 3,
      disablekb: 1,
      enablejsapi: 1,
      origin: YOUTUBE_PAGE_ORIGIN,
      widget_referrer: YOUTUBE_PAGE_ORIGIN,
    },
  };
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden}
#player{position:absolute;top:0;left:0;width:100%;height:100%}</style>
</head><body>
<div id="player"></div>
<script>
var player = null;
var config = ${scriptJson(config)};
function send(m) { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
function tick() {
  if (!player || !player.getCurrentTime) return;
  var d = player.getDuration() || 0;
  send({ type: 'time', currentTime: player.getCurrentTime() || 0, duration: d,
         buffered: (player.getVideoLoadedFraction() || 0) * d });
}
window.onYouTubeIframeAPIReady = function () {
  config.events = {
    onReady: function () {
      send({ type: 'ready', duration: player.getDuration() || 0, muted: player.isMuted() });
      setInterval(tick, 250);
    },
    onStateChange: function (e) { send({ type: 'state', state: e.data }); tick(); },
    onError: function (e) { send({ type: 'error', code: e.data }); }
  };
  player = new YT.Player('player', config);
};
window.rnCommand = function (c) {
  if (!player || !player.playVideo) return;
  if (c.type === 'play') player.playVideo();
  else if (c.type === 'pause') player.pauseVideo();
  else if (c.type === 'seek') { player.seekTo(c.seconds, true); tick(); }
  else if (c.type === 'mute') { if (c.muted) player.mute(); else player.unMute(); send({ type: 'muted', muted: c.muted }); }
};
</script>
<script src="https://www.youtube.com/iframe_api" onerror="send({type:'error',code:'network'})"></script>
</body></html>`;
}
