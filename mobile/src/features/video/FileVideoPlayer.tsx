import { useEvent, useEventListener } from 'expo';
import * as Linking from 'expo-linking';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components';

import { clamp, type PlaybackActions, type PlaybackState } from './playback';
import { PlayerFrame, TapFeedback, useTapFeedback } from './PlayerFrame';
import { VideoControls } from './VideoControls';

// The player is a native object driven by assigning its properties; doing that through
// helpers keeps the component itself free of mutations (React Compiler lint).
function seekPlayer(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}
function mutePlayer(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

/** A video file or HLS stream in expo-video, with the app's own controls. */
export function FileVideoPlayer({
  url,
  accent,
  poster,
  autoPlay = true,
}: {
  url: string;
  accent: string;
  /** Images shown until the first frame, and behind the message if the video fails. */
  poster?: string[];
  autoPlay?: boolean;
}) {
  const { t } = useTranslation();
  const viewRef = useRef<VideoView>(null);
  const player = useVideoPlayer(url, (created) => {
    created.timeUpdateEventInterval = 0.25;
    if (autoPlay) created.play();
  });

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const { status, error } = useEvent(player, 'statusChange', { status: player.status });
  const [time, setTime] = useState({ currentTime: 0, buffered: 0 });
  const [duration, setDuration] = useState(0);
  const [ended, setEnded] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const feedback = useTapFeedback();

  useEventListener(player, 'timeUpdate', ({ currentTime, bufferedPosition }) =>
    setTime({ currentTime, buffered: Math.max(0, bufferedPosition) }),
  );
  useEventListener(player, 'sourceLoad', (payload) => setDuration(payload.duration));
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'playingChange', ({ isPlaying: playing }) => {
    if (playing) setEnded(false);
  });

  const state: PlaybackState = {
    status:
      status === 'error'
        ? 'error'
        : ended
          ? 'ended'
          : status === 'loading' || status === 'idle'
            ? 'loading'
            : 'ready',
    playing: isPlaying,
    currentTime: time.currentTime,
    duration: duration || player.duration || 0,
    buffered: time.buffered,
    muted,
    error: error ? t('This video cannot be played.') : null,
  };

  const actions: PlaybackActions = {
    play: () => {
      if (ended) player.replay();
      else player.play();
    },
    pause: () => player.pause(),
    seekTo: (seconds) => {
      const target = clamp(seconds, 0, state.duration || seconds);
      seekPlayer(player, target);
      // Show the new position right away instead of waiting for the next timeUpdate.
      setTime((prev) => ({ ...prev, currentTime: target }));
      if (target < state.duration) setEnded(false);
    },
    setMuted: (next) => {
      mutePlayer(player, next);
    },
    enterFullscreen: () => void viewRef.current?.enterFullscreen().catch(() => {}),
  };

  const togglePlay = () => {
    feedback.show(isPlaying ? 'pause' : 'play');
    if (isPlaying) actions.pause();
    else actions.play();
  };

  return (
    <View>
      <PlayerFrame
        error={state.error}
        poster={poster}
        // Some streams never report a first frame (e.g. audio only): playback moving on
        // is proof enough that there is something to show.
        showPoster={!firstFrame && time.currentTime < 0.5}
        footer={<Button label={t('Open video link')} onPress={() => void Linking.openURL(url)} />}
      >
        <VideoView
          ref={viewRef}
          player={player}
          style={StyleSheet.absoluteFill}
          nativeControls={false}
          contentFit="contain"
          fullscreenOptions={{ enable: true }}
          // Android's default SurfaceView ignores transforms and clipping, so in the sliding,
          // rounded player sheet the picture showed out of place or black. TextureView is
          // composited like any other view.
          surfaceType="textureView"
          onFirstFrameRender={() => setFirstFrame(true)}
        />
        {/* Tap the picture to play / pause; a pulse confirms it. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={togglePlay}
          accessible={false}
          importantForAccessibility="no"
        >
          <TapFeedback feedback={feedback} />
        </Pressable>
      </PlayerFrame>
      <VideoControls state={state} actions={actions} accent={accent} />
    </View>
  );
}
