import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { Button, RemoteImage } from '@/components';

/**
 * The 16:9 black box a video plays in. Until the first frame shows (and again if the video
 * fails) a poster covers it, so the box is never an empty black rectangle; an error message
 * sits on top when playback fails.
 */
export function PlayerFrame({
  error,
  children,
  footer,
  onRetry,
  retryLabel,
  poster = [],
  showPoster,
}: {
  error: string | null;
  children: ReactNode;
  /** Extra content under the error message (e.g. "Watch on YouTube"). */
  footer?: ReactNode;
  /** Shown as a "Try again" button under the error message when given. */
  onRetry?: (() => void) | undefined;
  retryLabel?: string;
  /** Images to try for the poster, best first. */
  poster?: string[] | undefined;
  /** Whether the video has not drawn a frame yet. */
  showPoster: boolean;
}) {
  const covered = showPoster || !!error;
  return (
    <View style={styles.frame}>
      {children}
      {covered ? (
        <Animated.View
          exiting={FadeOut.duration(250)}
          style={styles.layer}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <RemoteImage
            sources={poster}
            style={styles.fill}
            contentFit="cover"
            fallback={<View />}
          />
          {!error ? (
            <View style={[styles.layer, styles.center]}>
              <ActivityIndicator color="#fff" size="large" />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {error ? (
        <Animated.View entering={FadeIn} style={styles.error} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{error}</Text>
          <View style={styles.actions}>
            {onRetry && retryLabel ? (
              <Button label={retryLabel} variant="secondary" onPress={onRetry} />
            ) : null}
            {footer}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

type Feedback = { icon: 'play' | 'pause'; id: number } | null;

/** Briefly shows a play/pause badge where the picture was tapped. */
export function useTapFeedback() {
  const [current, setCurrent] = useState<Feedback>(null);
  const show = useCallback((icon: 'play' | 'pause') => {
    const id = Date.now();
    setCurrent({ icon, id });
    setTimeout(() => setCurrent((now) => (now?.id === id ? null : now)), 550);
  }, []);
  return { current, show };
}

export function TapFeedback({ feedback }: { feedback: ReturnType<typeof useTapFeedback> }) {
  const { current } = feedback;
  return (
    <View style={styles.feedbackLayer} pointerEvents="none">
      {current ? (
        <Animated.View
          key={current.id}
          entering={ZoomIn.springify().damping(12)}
          exiting={FadeOut.duration(250)}
          style={styles.feedback}
        >
          <Text style={[styles.feedbackIcon, current.icon === 'play' && { marginLeft: 4 }]}>
            {current.icon === 'play' ? '▶' : '❚❚'}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', overflow: 'hidden' },
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  fill: { width: '100%', height: '100%', backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  error: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.85)',
  },
  errorText: { color: '#fff', fontSize: 15, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  feedbackLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  feedbackIcon: { color: '#fff', fontSize: 28, fontWeight: '700' },
});
