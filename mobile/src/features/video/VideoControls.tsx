import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import { ScalePressable } from '@/components';

import {
  formatTime,
  SKIP_SECONDS,
  skipTarget,
  type PlaybackActions,
  type PlaybackState,
} from './playback';
import { SeekBar } from './SeekBar';

/**
 * The app's own control bar, drawn under the video: seek bar with buffered range, skip
 * back/forward, play/pause (replay once ended), elapsed/total time, mute and, when the
 * backend has one, full screen.
 */
export function VideoControls({
  state,
  actions,
  accent,
}: {
  state: PlaybackState;
  actions: PlaybackActions;
  accent: string;
}) {
  const { t } = useTranslation();
  const ended = state.status === 'ended';
  const loading = state.status === 'loading';
  const disabled = state.status === 'error';

  const togglePlay = () => {
    if (ended) {
      actions.seekTo(0);
      actions.play();
    } else if (state.playing) actions.pause();
    else actions.play();
  };
  const skip = (delta: number) => actions.seekTo(skipTarget(state, delta));

  const playLabel = ended ? t('Replay') : state.playing ? t('Pause') : t('Play');
  const playIcon = ended ? '↺' : state.playing ? '❚❚' : '▶';

  return (
    <View
      style={[styles.bar, disabled && styles.disabled]}
      pointerEvents={disabled ? 'none' : 'auto'}
    >
      <SeekBar
        currentTime={state.currentTime}
        buffered={state.buffered}
        duration={state.duration}
        onSeek={actions.seekTo}
        color={accent}
      />
      <View style={styles.row}>
        <Text
          style={styles.time}
          accessibilityLabel={`${formatTime(state.currentTime)} / ${formatTime(state.duration)}`}
        >
          {formatTime(state.currentTime)}
          <Text style={styles.timeTotal}> / {formatTime(state.duration)}</Text>
        </Text>

        <View style={styles.center}>
          <ControlButton
            label={t('Back {count} seconds', { count: SKIP_SECONDS })}
            onPress={() => skip(-SKIP_SECONDS)}
          >
            <Text style={styles.icon}>«</Text>
            <Text style={styles.skipText}>{SKIP_SECONDS}</Text>
          </ControlButton>

          <ControlButton label={playLabel} onPress={togglePlay} big accent={accent}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              // Keyed by icon so the swap pops (zooms out, new one zooms in).
              <Animated.Text
                key={playIcon}
                entering={ZoomIn.springify().damping(14)}
                exiting={ZoomOut.duration(120)}
                style={[styles.playIcon, playIcon === '▶' && styles.playNudge]}
              >
                {playIcon}
              </Animated.Text>
            )}
          </ControlButton>

          <ControlButton
            label={t('Forward {count} seconds', { count: SKIP_SECONDS })}
            onPress={() => skip(SKIP_SECONDS)}
          >
            <Text style={styles.skipText}>{SKIP_SECONDS}</Text>
            <Text style={styles.icon}>»</Text>
          </ControlButton>
        </View>

        <View style={styles.end}>
          <ControlButton
            label={state.muted ? t('Unmute') : t('Mute')}
            onPress={() => actions.setMuted(!state.muted)}
          >
            <Animated.Text
              key={String(state.muted)}
              entering={ZoomIn.duration(160)}
              style={styles.icon}
            >
              {state.muted ? '🔇' : '🔊'}
            </Animated.Text>
          </ControlButton>
          {actions.enterFullscreen ? (
            <ControlButton label={t('Full screen')} onPress={actions.enterFullscreen}>
              <Text style={styles.icon}>⛶</Text>
            </ControlButton>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function ControlButton({
  label,
  onPress,
  big,
  accent,
  children,
}: {
  label: string;
  onPress: () => void;
  big?: boolean;
  accent?: string;
  children: React.ReactNode;
}) {
  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      pressedScale={big ? 0.88 : 0.9}
      style={[
        styles.button,
        big && styles.bigButton,
        big && accent ? { backgroundColor: accent } : null,
      ]}
    >
      {children}
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  disabled: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center' },
  time: { flex: 1, color: '#fff', fontSize: 13, fontVariant: ['tabular-nums'] },
  timeTotal: { color: 'rgba(255,255,255,0.6)' },
  center: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  end: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  button: {
    minWidth: 44,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  bigButton: { width: 56, height: 56, borderRadius: 28 },
  icon: { color: '#fff', fontSize: 18 },
  skipText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  playIcon: { color: '#fff', fontSize: 22, fontWeight: '700' },
  playNudge: { marginLeft: 3 },
});
