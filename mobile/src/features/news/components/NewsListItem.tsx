import { Image } from 'expo-image';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { findSource } from '../feeds';
import type { NewsItem } from '../parseFeed';

/** "5 min ago", "3 h ago", then a short date. */
export function useTimeAgo() {
  const { t, i18n } = useTranslation();
  return (time: number | null, now = Date.now()): string | null => {
    if (time === null) return null;
    const minutes = Math.max(0, Math.round((now - time) / 60_000));
    if (minutes < 1) return t('Just now');
    if (minutes < 60) return t('{count} min ago', { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t('{count} h ago', { count: hours });
    try {
      return new Date(time).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
    } catch {
      return new Date(time).toLocaleDateString();
    }
  };
}

function NewsListItemBase({ item, onOpen }: { item: NewsItem; onOpen: (item: NewsItem) => void }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const timeAgo = useTimeAgo();
  const meta = [findSource(item.sourceId)?.name, timeAgo(item.publishedAt)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${item.title}. ${meta}`}
      onPress={() => onOpen(item)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
        <Text style={styles.title} numberOfLines={3}>
          {item.title}
        </Text>
        {item.summary ? (
          <Text style={styles.summary} numberOfLines={2}>
            {item.summary}
          </Text>
        ) : null}
      </View>
      {item.imageUrl ? (
        <Image
          source={item.imageUrl}
          style={styles.image}
          contentFit="cover"
          transition={150}
          recyclingKey={item.id}
          cachePolicy="memory-disk"
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </Pressable>
  );
}

/** One article row; tapping it opens the article in the in-app browser. */
export const NewsListItem = memo(NewsListItemBase);

function makeStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: colors.background,
    },
    pressed: { backgroundColor: colors.primarySoft },
    text: { flex: 1, gap: spacing.xs },
    meta: { ...typography.caption, fontWeight: '600', color: colors.primary },
    title: { ...typography.body, fontWeight: '600', color: colors.text },
    summary: { ...typography.caption, color: colors.muted },
    image: {
      width: 96,
      height: 72,
      borderRadius: radius.sm,
      backgroundColor: colors.surface,
    },
  });
}
