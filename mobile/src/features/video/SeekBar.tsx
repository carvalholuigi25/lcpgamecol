import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { clamp, formatTime, SKIP_SECONDS } from './playback';

const HIT_HEIGHT = 32;
const THUMB = 14;

/**
 * Draggable progress bar. While dragging it shows the drag position and seeks once on
 * release; the track thickens and the thumb grows so the finger has something to follow.
 */
export function SeekBar({
  currentTime,
  buffered,
  duration,
  onSeek,
  color,
}: {
  currentTime: number;
  buffered: number;
  duration: number;
  onSeek: (seconds: number) => void;
  color: string;
}) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const enabled = duration > 0 && width > 0;
  const dragging = dragTime !== null;

  const fraction = duration > 0 ? clamp((dragTime ?? currentTime) / duration, 0, 1) : 0;
  const bufferedFraction = duration > 0 ? clamp(buffered / duration, 0, 1) : 0;

  const progress = useSharedValue(fraction);
  const loaded = useSharedValue(bufferedFraction);
  const active = useSharedValue(0);

  useEffect(() => {
    // Follow the finger exactly; glide between the player's time updates otherwise.
    progress.set(
      dragging ? fraction : withTiming(fraction, { duration: 260, easing: Easing.linear }),
    );
  }, [fraction, dragging, progress]);

  useEffect(() => {
    loaded.set(withTiming(bufferedFraction, { duration: 300 }));
  }, [bufferedFraction, loaded]);

  const trackStyle = useAnimatedStyle(() => ({
    height: interpolate(active.get(), [0, 1], [4, 8]),
  }));
  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  const bufferStyle = useAnimatedStyle(() => ({ width: `${loaded.get() * 100}%` }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.get() * width - THUMB / 2 },
      { scale: interpolate(active.get(), [0, 1], [1, 1.5]) },
    ],
  }));

  const timeAt = (event: GestureResponderEvent) =>
    clamp(event.nativeEvent.locationX / width, 0, 1) * duration;

  const start = (event: GestureResponderEvent) => {
    active.set(withTiming(1, { duration: 150 }));
    setDragTime(timeAt(event));
  };
  const finish = (event: GestureResponderEvent | null) => {
    active.set(withTiming(0, { duration: 200 }));
    if (event) onSeek(timeAt(event));
    setDragTime(null);
  };

  return (
    <View
      style={styles.hit}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => enabled}
      onMoveShouldSetResponder={() => enabled}
      onResponderGrant={start}
      onResponderMove={(event) => setDragTime(timeAt(event))}
      onResponderRelease={finish}
      onResponderTerminate={() => finish(null)}
      // Keep the drag when the finger strays vertically (e.g. inside a scroll view).
      onResponderTerminationRequest={() => false}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('Seek')}
      accessibilityValue={{
        min: 0,
        max: Math.round(duration),
        now: Math.round(currentTime),
        text: `${formatTime(currentTime)} / ${formatTime(duration)}`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const delta = nativeEvent.actionName === 'increment' ? SKIP_SECONDS : -SKIP_SECONDS;
        onSeek(clamp(currentTime + delta, 0, duration));
      }}
    >
      {/* Children ignore touches so locationX is always measured against the bar. */}
      <Animated.View style={[styles.track, trackStyle]} pointerEvents="none">
        <Animated.View style={[styles.buffer, bufferStyle]} />
        <Animated.View style={[styles.fill, { backgroundColor: color }, fillStyle]} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.thumb, { backgroundColor: color, opacity: enabled ? 1 : 0 }, thumbStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: HIT_HEIGHT, justifyContent: 'center' },
  track: {
    width: '100%',
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  buffer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
  },
});
