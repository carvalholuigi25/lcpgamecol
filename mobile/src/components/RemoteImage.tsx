import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme';

/** A source that neither loads nor fails within this time is skipped (hung connection). */
export const IMAGE_LOAD_TIMEOUT_MS = 15_000;
/** Once every source failed, the list is tried again this much later (a network blip). */
export const IMAGE_RETRY_DELAY_MS = 3_000;

type LoadState = { key: string; index: number; attempt: number; loaded: boolean };

/**
 * A network image that tries `sources` in order (the next one when a URL fails, e.g. a
 * 404, an unreachable server, or no answer within IMAGE_LOAD_TIMEOUT_MS) and shows
 * `fallback` when none loads or none is given. When every source has failed the list is
 * tried again `retries` times, so a dropped connection does not leave the fallback up for
 * good. The theme's surface color (and, with `showLoading`, a spinner) fills the box while
 * it loads.
 */
export function RemoteImage({
  sources,
  style,
  contentFit = 'cover',
  transition = 200,
  blurRadius,
  fallback,
  accessibilityLabel,
  onFailed,
  showLoading = false,
  retries = 1,
  timeoutMs = IMAGE_LOAD_TIMEOUT_MS,
}: {
  sources: (string | null | undefined)[];
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  transition?: number;
  blurRadius?: number;
  /** Shown in place of the image when every source fails; defaults to a muted icon. */
  fallback?: ReactNode;
  accessibilityLabel?: string;
  /** Called once every source has failed (on the last attempt). */
  onFailed?: () => void;
  /**
   * Show a spinner over the box until the image has loaded. The image then fills a box
   * drawn from `style`, so use it with plain sizes (no borders or padding).
   */
  showLoading?: boolean;
  /** How many times to start over from the first source after all of them failed. */
  retries?: number;
  timeoutMs?: number;
}) {
  const { colors } = useTheme();
  const urls = [
    ...new Set(sources.map((url) => url?.trim()).filter((url): url is string => !!url)),
  ];
  const key = urls.join('\n');
  const [state, setState] = useState<LoadState>({ key, index: 0, attempt: 0, loaded: false });
  // A new list of sources starts again from the first (derived, no effect needed).
  const current: LoadState =
    state.key === key ? state : { key, index: 0, attempt: 0, loaded: false };
  if (state.key !== key) setState(current);
  const { index, attempt, loaded } = current;
  const url = urls[index];
  const exhausted = !url && urls.length > 0;
  const willRetry = exhausted && attempt < retries;

  const fail = (failedIndex: number) =>
    setState((prev) => {
      // Ignore late errors / timeouts from a source we already moved past.
      if (prev.key !== key || prev.index !== failedIndex || prev.loaded) return prev;
      return { ...prev, index: failedIndex + 1 };
    });

  // A source that hangs (no load, no error) is treated as failed after `timeoutMs`.
  useEffect(() => {
    if (!url || loaded || timeoutMs <= 0) return;
    const timer = setTimeout(() => fail(index), timeoutMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fail` only reads state through setState
  }, [key, index, attempt, loaded, timeoutMs]);

  // Every source failed: try the whole list again a little later.
  useEffect(() => {
    if (!willRetry) return;
    const timer = setTimeout(
      () =>
        setState((prev) =>
          prev.key === key ? { key, index: 0, attempt: prev.attempt + 1, loaded: false } : prev,
        ),
      IMAGE_RETRY_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [willRetry, key]);

  // Report the final failure once, after the last retry.
  const failedForGood = exhausted && !willRetry;
  useEffect(() => {
    if (failedForGood) onFailed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- report once per source list
  }, [failedForGood, key]);

  if (!url) {
    return (
      <View
        style={[
          { backgroundColor: colors.surface },
          style as StyleProp<ViewStyle>,
          styles.fallback,
        ]}
        {...(accessibilityLabel ? { accessibilityLabel } : {})}
      >
        {fallback ?? <Text style={[styles.icon, { color: colors.muted }]}>🖼</Text>}
      </View>
    );
  }

  const image = (
    <Image
      key={`${attempt}:${url}`}
      source={url}
      style={
        showLoading
          ? [{ backgroundColor: colors.surface }, StyleSheet.absoluteFill]
          : [{ backgroundColor: colors.surface }, style]
      }
      contentFit={contentFit}
      transition={transition}
      blurRadius={blurRadius ?? 0}
      cachePolicy="memory-disk"
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      accessibilityIgnoresInvertColors
      onLoad={() =>
        setState((prev) =>
          prev.key === key && prev.index === index ? { ...prev, loaded: true } : prev,
        )
      }
      onError={() => fail(index)}
    />
  );

  if (!showLoading) return image;

  // The same tree before and after loading, so the image is not remounted when it appears.
  return (
    <View
      style={[
        { backgroundColor: colors.surface },
        style as StyleProp<ViewStyle>,
        styles.loadingBox,
      ]}
    >
      {image}
      {!loaded ? (
        <View style={styles.loadingLayer} pointerEvents="none">
          <ActivityIndicator color={colors.muted} testID="remote-image-loading" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  icon: { fontSize: 24, opacity: 0.6 },
  // The wrapper takes the image's box; the image fills it.
  loadingBox: { overflow: 'hidden' },
  loadingLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
