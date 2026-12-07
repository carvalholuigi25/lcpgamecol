import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

/**
 * A network image that tries `sources` in order (the next one when a URL fails, e.g. a
 * 404 or an unreachable server) and shows `fallback` when none loads or none is given.
 * The theme's surface color fills the box while it loads.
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
}: {
  sources: (string | null | undefined)[];
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  transition?: number;
  blurRadius?: number;
  /** Shown in place of the image when every source fails; defaults to a muted icon. */
  fallback?: ReactNode;
  accessibilityLabel?: string;
  /** Called once every source has failed. */
  onFailed?: () => void;
}) {
  const { colors } = useTheme();
  const urls = [...new Set(sources.filter((url): url is string => !!url))];
  const key = urls.join('\n');
  const [state, setState] = useState({ key, index: 0 });
  // A new list of sources starts again from the first (derived, no effect needed).
  if (state.key !== key) setState({ key, index: 0 });
  const index = state.key === key ? state.index : 0;
  const url = urls[index];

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

  return (
    <Image
      key={url}
      source={url}
      style={[{ backgroundColor: colors.surface }, style]}
      contentFit={contentFit}
      transition={transition}
      blurRadius={blurRadius ?? 0}
      cachePolicy="memory-disk"
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      accessibilityIgnoresInvertColors
      onError={() => {
        const next = index + 1;
        setState({ key, index: next });
        if (next >= urls.length) onFailed?.();
      }}
    />
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  icon: { fontSize: 24, opacity: 0.6 },
});
