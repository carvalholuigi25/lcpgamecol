import * as Linking from 'expo-linking';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type RefAttributes,
} from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { Button } from '@/components';

import {
  INITIAL_PLAYBACK,
  VIDEO_LOAD_TIMEOUT_MS,
  type PlaybackActions,
  type PlaybackState,
} from './playback';
import { PlayerFrame } from './PlayerFrame';
import { VideoControls } from './VideoControls';
import {
  parseYouTubeMessage,
  YOUTUBE_PAGE_ORIGIN,
  youtubeCommandScript,
  youtubeErrorIsPermanent,
  youtubePlayerHtml,
  YT_STATE,
  type YouTubeCommand,
} from './youtubeHtml';

/** The part of the WebView instance this player uses. */
type WebViewHandle = { injectJavaScript: (script: string) => void };

// react-native-webview 14.0.1 types WebView as `Component<WebViewProps & P>` with
// `P = undefined`, which TypeScript 6 reduces to `never`; this alias restores the props.
const PlayerWebView = WebView as unknown as ComponentType<
  WebViewProps & RefAttributes<WebViewHandle>
>;

/**
 * A YouTube video through YouTube's own embedded player (IFrame API) with the app's
 * controls under it. Videos whose owners forbid embedding get a "Watch on YouTube" link.
 * Native only: react-native-webview has no web implementation.
 */
export function YouTubePlayer({
  videoId,
  url,
  accent,
  poster,
  autoPlay = true,
  onRetry,
}: {
  videoId: string;
  /** The watch page, for the fallback link. */
  url: string;
  accent: string;
  /** Images shown while YouTube's player loads, and behind the message if it fails. */
  poster?: string[];
  autoPlay?: boolean;
  /** Reloads the player; offered under the error message. */
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const webRef = useRef<WebViewHandle>(null);
  const [state, setState] = useState<PlaybackState>(INITIAL_PLAYBACK);
  // Until YouTube's player has loaded the WebView is blank (or white on some Androids).
  const [playerReady, setPlayerReady] = useState(false);
  const html = useMemo(() => youtubePlayerHtml(videoId, { autoPlay }), [videoId, autoPlay]);

  // YouTube's page can stall without an error (blocked network, a consent or "confirm
  // you're not a bot" page): give up after a while and offer a retry and the link.
  useEffect(() => {
    if (playerReady || state.error) return;
    const timer = setTimeout(
      () =>
        setState((prev) =>
          prev.error
            ? prev
            : { ...prev, status: 'error', error: t('The video took too long to load.') },
        ),
      VIDEO_LOAD_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [playerReady, state.error, t]);

  const send = (command: YouTubeCommand) =>
    webRef.current?.injectJavaScript(youtubeCommandScript(command));

  const onMessage = (event: WebViewMessageEvent) => {
    const message = parseYouTubeMessage(event.nativeEvent.data);
    if (!message) return;
    if (message.type === 'ready' || message.type === 'state') setPlayerReady(true);
    setState((prev) => {
      switch (message.type) {
        case 'ready':
          return {
            ...prev,
            status: prev.status === 'loading' ? 'ready' : prev.status,
            duration: message.duration,
            muted: message.muted,
          };
        case 'time':
          return {
            ...prev,
            currentTime: message.currentTime,
            duration: message.duration || prev.duration,
            buffered: message.buffered,
          };
        case 'muted':
          return { ...prev, muted: message.muted };
        case 'state':
          return {
            ...prev,
            playing: message.state === YT_STATE.PLAYING,
            status:
              message.state === YT_STATE.ENDED
                ? 'ended'
                : message.state === YT_STATE.BUFFERING
                  ? 'loading'
                  : 'ready',
            currentTime: message.state === YT_STATE.ENDED ? prev.duration : prev.currentTime,
          };
        case 'error':
          return {
            ...prev,
            status: 'error',
            playing: false,
            error: youtubeErrorIsPermanent(message.code)
              ? t('This video cannot be played in the app.')
              : t('This video cannot be played.'),
          };
      }
    });
  };

  const actions: PlaybackActions = {
    play: () => send({ type: 'play' }),
    pause: () => send({ type: 'pause' }),
    seekTo: (seconds) => {
      send({ type: 'seek', seconds });
      setState((prev) => ({
        ...prev,
        currentTime: seconds,
        status: prev.status === 'ended' && seconds < prev.duration ? 'ready' : prev.status,
      }));
    },
    setMuted: (muted) => send({ type: 'mute', muted }),
  };

  return (
    <>
      <PlayerFrame
        error={state.error}
        poster={poster}
        showPoster={!playerReady}
        onRetry={onRetry}
        retryLabel={t('Try again')}
        footer={<Button label={t('Watch on YouTube')} onPress={() => void Linking.openURL(url)} />}
      >
        <PlayerWebView
          ref={webRef}
          source={{ html, baseUrl: YOUTUBE_PAGE_ORIGIN }}
          style={styles.web}
          originWhitelist={['*']}
          onMessage={onMessage}
          javaScriptEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo={false}
          scrollEnabled={false}
          // Composite the page like a normal view, so it slides and clips with the sheet.
          androidLayerType="hardware"
          bounces={false}
          setSupportMultipleWindows={false}
          onHttpError={() =>
            setState((prev) => ({
              ...prev,
              status: 'error',
              error: t('This video cannot be played.'),
            }))
          }
          // Android may kill the WebView's renderer (low memory); show the fallback.
          onRenderProcessGone={() =>
            setState((prev) => ({
              ...prev,
              status: 'error',
              error: t('This video cannot be played.'),
            }))
          }
          onError={() =>
            setState((prev) => ({
              ...prev,
              status: 'error',
              error: t('This video cannot be played.'),
            }))
          }
          // The player's iframe loads freely; anything that would replace the page itself
          // (tapping the YouTube logo or title) opens outside the app instead.
          onShouldStartLoadWithRequest={(request: ShouldStartLoadRequest) => {
            if (request.isTopFrame === false) return true;
            if (isPlayerPage(request.url)) return true;
            void Linking.openURL(request.url);
            return false;
          }}
        />
      </PlayerFrame>
      <VideoControls state={state} actions={actions} accent={accent} />
    </>
  );
}

function isPlayerPage(url: string): boolean {
  return (
    url === 'about:blank' ||
    url.startsWith('data:') ||
    url === YOUTUBE_PAGE_ORIGIN ||
    url.startsWith(`${YOUTUBE_PAGE_ORIGIN}/`)
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#000' },
});
