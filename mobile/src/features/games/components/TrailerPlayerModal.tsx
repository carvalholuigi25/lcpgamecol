import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScalePressable } from '@/components';
import { FileVideoPlayer, YouTubePlayer } from '@/features/video';
import { useTheme } from '@/theme';

import type { Trailer } from '../media';

/**
 * Full-screen trailer player for the trailers that play in the app (YouTube and video
 * files). `index` null keeps it closed; prev / next switch trailers without closing.
 */
export function TrailerPlayerModal({
  title,
  trailers,
  poster,
  index,
  onClose,
}: {
  title: string;
  trailers: Trailer[];
  /** The game's own images, the poster for trailers without a preview of their own. */
  poster: string[];
  index: number | null;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={index !== null}
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {index !== null ? (
        <PlayerSheet
          title={title}
          trailers={trailers}
          poster={poster}
          startIndex={index}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function PlayerSheet({
  title,
  trailers,
  poster,
  startIndex,
  onClose,
}: {
  title: string;
  trailers: Trailer[];
  poster: string[];
  startIndex: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [current, setCurrent] = useState(startIndex);
  // Bumped by "Try again": a new key mounts a fresh player for the same trailer.
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);
  const trailer = trailers[current];
  if (!trailer) return null;

  // Fit 16:9 plus the control bar (~100) into the screen, in either orientation.
  const playerWidth = Math.min(width, ((height - insets.top - insets.bottom - 100) * 16) / 9);
  const many = trailers.length > 1;
  const trailerPoster = [...trailer.thumbnails, ...poster];

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Animated.View entering={FadeInDown.delay(150)} style={styles.topBar}>
        <View style={styles.titleBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {many ? (
            <Text style={styles.counter}>
              {t('Trailer')} {current + 1} / {trailers.length}
            </Text>
          ) : null}
        </View>
        <RoundButton label={t('Close')} onPress={onClose}>
          ✕
        </RoundButton>
      </Animated.View>

      <Animated.View
        entering={SlideInDown.springify().damping(18)}
        style={[styles.stage, { width: playerWidth }]}
      >
        {/* Keyed by URL: a new trailer mounts a fresh player, which fades in. */}
        <Animated.View key={`${trailer.url}#${attempt}`} entering={FadeIn.duration(250)}>
          {trailer.kind === 'youtube' && trailer.youtubeId ? (
            <YouTubePlayer
              videoId={trailer.youtubeId}
              url={trailer.url}
              accent={colors.primary}
              poster={trailerPoster}
              onRetry={retry}
            />
          ) : (
            <FileVideoPlayer
              url={trailer.url}
              accent={colors.primary}
              poster={trailerPoster}
              onRetry={retry}
            />
          )}
        </Animated.View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(250)} style={styles.bottomBar}>
        {many ? (
          <RoundButton
            label={t('Previous trailer')}
            onPress={() => setCurrent((i) => (i - 1 + trailers.length) % trailers.length)}
          >
            ‹
          </RoundButton>
        ) : (
          <View />
        )}
        <ScalePressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(trailer.url)}
          style={styles.openLink}
        >
          <Text style={styles.openLinkText}>
            {trailer.kind === 'youtube' ? t('Watch on YouTube') : t('Open video link')} ↗
          </Text>
        </ScalePressable>
        {many ? (
          <RoundButton
            label={t('Next trailer')}
            onPress={() => setCurrent((i) => (i + 1) % trailers.length)}
          >
            ›
          </RoundButton>
        ) : (
          <View />
        )}
      </Animated.View>
    </View>
  );
}

function RoundButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: string;
}) {
  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      pressedScale={0.85}
      style={styles.round}
    >
      <Text style={styles.roundText}>{children}</Text>
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  titleBlock: { flex: 1, minWidth: 0 },
  title: { color: '#fff', fontSize: 17, fontWeight: '700' },
  counter: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
  stage: { alignSelf: 'center' },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 56,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  roundText: { color: '#fff', fontSize: 22, lineHeight: 26 },
  openLink: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  openLinkText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
