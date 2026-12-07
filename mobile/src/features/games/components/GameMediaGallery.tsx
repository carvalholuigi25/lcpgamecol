import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, RemoteImage, ScalePressable } from '@/components';
import { useTheme, type Theme } from '@/theme';

import {
  galleryImages,
  gamePosterSources,
  gameTrailers,
  IMAGE_SIZES,
  imageSources,
  type Trailer,
} from '../media';
import type { Game } from '../services';
import { TrailerPlayerModal } from './TrailerPlayerModal';

const THUMB_WIDTH = 220;
const THUMB_HEIGHT = Math.round((THUMB_WIDTH * 9) / 16);

/** In-app on native for YouTube and files; links (Vimeo, …) and web YouTube open outside. */
function playsInApp(trailer: Trailer): boolean {
  if (trailer.kind === 'file') return true;
  return trailer.kind === 'youtube' && Platform.OS !== 'web';
}

/**
 * Horizontal strips of screenshots (tap for a full-screen viewer) and trailers (tap to play).
 * The whole block fades in with the page section around it; the tiles themselves are not
 * animated on mount, since layout animations inside FlatList cells could leave them
 * invisible on Android.
 */
export function GameMediaGallery({ game }: { game: Game }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeGalleryStyles(theme);
  const images = galleryImages(game);
  const trailers = gameTrailers(game);
  const poster = gamePosterSources(game);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const playable = trailers.filter(playsInApp);
  const [playerIndex, setPlayerIndex] = useState<number | null>(null);

  const openTrailer = (trailer: Trailer) => {
    const index = playable.indexOf(trailer);
    if (index >= 0) setPlayerIndex(index);
    else void Linking.openURL(trailer.url);
  };

  if (images.length === 0 && trailers.length === 0) return null;

  return (
    <>
      {images.length > 0 ? (
        <>
          <Text style={shared.label}>{t('Screenshots')}</Text>
          <FlatList
            horizontal
            data={images}
            keyExtractor={(url) => url}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            renderItem={({ item, index }) => (
              <ScalePressable
                accessibilityRole="imagebutton"
                accessibilityLabel={`${t('Screenshots')} ${index + 1} / ${images.length}`}
                onPress={() => setViewerIndex(index)}
                style={styles.thumb}
              >
                <RemoteImage
                  sources={imageSources(item, [...IMAGE_SIZES.thumb])}
                  style={styles.fill}
                  showLoading
                  fallback={<Unavailable label={t('Image unavailable')} styles={styles} />}
                />
              </ScalePressable>
            )}
          />
        </>
      ) : null}

      {trailers.length > 0 ? (
        <>
          <Text style={shared.label}>{t('Trailers')}</Text>
          <FlatList
            horizontal
            data={trailers}
            keyExtractor={(trailer) => trailer.url}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            renderItem={({ item, index }) => (
              <TrailerThumb
                trailer={item}
                poster={poster}
                label={`${t('Trailer')} ${index + 1}`}
                inApp={playsInApp(item)}
                onPress={() => openTrailer(item)}
                styles={styles}
              />
            )}
          />
        </>
      ) : null}

      <ImageViewer images={images} index={viewerIndex} onClose={() => setViewerIndex(null)} />
      <TrailerPlayerModal
        title={game.title}
        trailers={playable}
        poster={poster}
        index={playerIndex}
        onClose={() => setPlayerIndex(null)}
      />
    </>
  );
}

function TrailerThumb({
  trailer,
  poster,
  label,
  inApp,
  onPress,
  styles,
}: {
  trailer: Trailer;
  poster: string[];
  label: string;
  inApp: boolean;
  onPress: () => void;
  styles: ReturnType<typeof makeGalleryStyles>;
}) {
  const { t } = useTranslation();
  // The video's own preview first; without one (files, links) the game's own images.
  const sources = [...trailer.thumbnails, ...poster];
  const source =
    trailer.kind === 'youtube' ? 'YouTube' : trailer.kind === 'file' ? t('Video') : t('Link');

  return (
    <ScalePressable
      accessibilityRole={inApp ? 'button' : 'link'}
      accessibilityLabel={`${label}, ${source}`}
      accessibilityHint={inApp ? undefined : trailer.url}
      onPress={onPress}
      style={styles.thumb}
    >
      <RemoteImage
        sources={sources}
        style={styles.fill}
        showLoading
        fallback={
          <View style={[styles.fill, styles.dark]}>
            <Unavailable label={t('Video')} styles={styles} dark icon="🎬" />
          </View>
        }
      />
      <View style={styles.playOverlay}>
        <View style={styles.playButton}>
          <Text style={[styles.playIcon, inApp && styles.playNudge]}>{inApp ? '▶' : '↗'}</Text>
        </View>
      </View>
      <View style={styles.sourceTag}>
        <Text style={styles.sourceTagText}>{source}</Text>
      </View>
    </ScalePressable>
  );
}

function Unavailable({
  label,
  styles,
  dark,
  icon = '🖼',
}: {
  label: string;
  styles: ReturnType<typeof makeGalleryStyles>;
  dark?: boolean;
  icon?: string;
}) {
  return (
    <View style={styles.unavailable}>
      <Text style={[styles.unavailableIcon, dark && styles.onDark]}>{icon}</Text>
      <Text style={[styles.unavailableText, dark && styles.onDark]}>{label}</Text>
    </View>
  );
}

/** Full-screen, swipeable screenshot viewer. `index` null keeps it closed. */
function ImageViewer({
  images,
  index,
  onClose,
}: {
  images: string[];
  index: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeGalleryStyles(theme);
  const insets = useSafeAreaInsets();
  // Pages are sized from the viewer's own box, not the window: on Android the modal can be
  // shorter than the window (status / navigation bars), which pushed images off-center.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [current, setCurrent] = useState(0);
  const [openedAt, setOpenedAt] = useState<number | null>(null);

  // Reset the counter whenever the viewer opens on a new image (derived, no effect needed).
  if (index !== openedAt) {
    setOpenedAt(index);
    if (index !== null) setCurrent(index);
  }

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size?.width || height !== size?.height) setSize({ width, height });
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (size) setCurrent(Math.round(event.nativeEvent.contentOffset.x / size.width));
  };

  return (
    <Modal
      visible={index !== null}
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.viewer} onLayout={onLayout}>
        {index !== null && size ? (
          <FlatList
            key={`${size.width}x${size.height}`} // re-layout pages after a rotation
            horizontal
            pagingEnabled
            data={images}
            keyExtractor={(url) => url}
            initialScrollIndex={Math.min(current, images.length - 1)}
            getItemLayout={(_, i) => ({ length: size.width, offset: size.width * i, index: i })}
            onMomentumScrollEnd={onScrollEnd}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={size}>
                <RemoteImage
                  // Full-screen: the largest IGDB size first, then smaller ones, then as stored.
                  sources={imageSources(item, [...IMAGE_SIZES.full])}
                  style={[size, styles.viewerImage]}
                  contentFit="contain"
                  showLoading
                  fallback={<Unavailable label={t('Image unavailable')} styles={styles} dark />}
                />
              </View>
            )}
          />
        ) : null}
        <View style={[styles.viewerBar, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Text style={styles.viewerCounter}>
            {current + 1} / {images.length}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
            onPress={onClose}
            hitSlop={12}
            style={styles.viewerClose}
          >
            <Text style={styles.viewerCloseText}>✕</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function makeGalleryStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    strip: { gap: spacing.sm },
    thumb: {
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    fill: { width: '100%', height: '100%' },
    dark: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#111' },
    unavailable: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
    unavailableIcon: { fontSize: 22, opacity: 0.6, color: colors.muted },
    unavailableText: { ...typography.caption, color: colors.muted },
    onDark: { color: 'rgba(255,255,255,0.7)' },
    playOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.25)',
    },
    playButton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    playIcon: { color: '#fff', fontSize: 20 },
    playNudge: { marginLeft: 3 },
    sourceTag: {
      position: 'absolute',
      left: spacing.sm,
      bottom: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(0,0,0,0.65)',
    },
    sourceTagText: { ...typography.caption, color: '#fff', fontWeight: '600' },
    viewer: { flex: 1, backgroundColor: '#000' },
    viewerImage: { backgroundColor: '#000' },
    viewerBar: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    viewerCounter: { ...typography.label, color: '#fff' },
    viewerClose: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.15)',
    },
    viewerCloseText: { color: '#fff', fontSize: 18 },
  });
}
