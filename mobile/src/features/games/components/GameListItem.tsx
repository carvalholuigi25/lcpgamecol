import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { detailBadges, releaseBadge } from '../badges';
import { formatRating, gameCoverUrl, type Game } from '../services';
import { GameBadgeRow } from './GameBadges';

export const GAME_ROW_HEIGHT = 96;

function GameListItemBase({ game, href }: { game: Game; href?: Href }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const cover = gameCoverUrl(game);
  const rating = formatRating(game.user_rating);
  const subtitle = [game.genre, game.release_year || null, game.developer_name || null]
    .filter(Boolean)
    .join(' · ');
  const status = releaseBadge(game);
  const badges = status ? [status, ...detailBadges(game)] : detailBadges(game);

  return (
    <Link
      href={href ?? { pathname: '/games/[gameId]', params: { gameId: String(game.id) } }}
      asChild
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={game.title}
        // `Link asChild` merges styles by spreading objects, so a style *function* (or array)
        // would be dropped: keep the outer style static and apply pressed feedback inside.
        style={styles.pressable}
      >
        {({ pressed }) => (
          <View style={[styles.row, pressed && styles.pressed]}>
            {cover ? (
              <Image
                source={cover}
                style={styles.cover}
                contentFit="cover"
                transition={150}
                recyclingKey={String(game.id)}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <View style={[styles.cover, styles.coverFallback]}>
                <Text style={styles.coverInitial}>{game.title.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.text}>
              {/* Rows have a fixed height (getItemLayout): with a subtitle and badges
                  under it, a second title line would spill into the next row. */}
              <Text style={styles.title} numberOfLines={subtitle && badges.length ? 1 : 2}>
                {game.title}
              </Text>
              {subtitle ? (
                <Text style={styles.muted} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              <GameBadgeRow badges={badges} max={4} wrap={false} />
            </View>
            {rating ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>★ {rating}</Text>
              </View>
            ) : null}
          </View>
        )}
      </Pressable>
    </Link>
  );
}

/** One row of the games list; tapping it opens /games/[gameId] (or `href`). */
export const GameListItem = memo(GameListItemBase);

function makeStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    pressable: { width: '100%' },
    row: {
      height: GAME_ROW_HEIGHT,
      overflow: 'hidden',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      backgroundColor: colors.background,
    },
    pressed: { backgroundColor: colors.primarySoft },
    cover: { width: 56, height: 76, borderRadius: radius.sm, backgroundColor: colors.surface },
    coverFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    coverInitial: { ...typography.title, color: colors.muted },
    text: { flex: 1, gap: 2 },
    title: { ...typography.body, fontWeight: '600', color: colors.text },
    muted: { ...typography.caption, color: colors.muted },
    badge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    badgeText: { ...typography.caption, fontWeight: '600', color: colors.primary },
  });
}
