import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { Button, Loading, makeStyles } from '@/components';
import { ProgressBar, RankBadge, fetchMyXp, rankEmoji, type Rank } from '@/features/progress';
import { useTimeZone } from '@/features/clock/timeZone';
import { fetchLeaderboard } from '@/features/users';
import { useSession } from '@/auth';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

const LEADERBOARD_PREVIEW = 5;

// Level, rank and XP: progress to the next level, recent XP, ways to earn it, ranks and
// the top of the leaderboard.
export default function XpScreen() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useTimeZone();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { user } = useSession();
  const xp = useRequest('my-xp', fetchMyXp);
  const board = useRequest('leaderboard', fetchLeaderboard);

  const me = xp.data;
  if (!me) {
    if (xp.error) {
      return (
        <View style={[styles.screen, styles.centered]}>
          <Text style={styles.title}>{t('Could not load your XP.')}</Text>
          <Text style={styles.muted}>{xp.error}</Text>
          <Button label={t('Try again')} onPress={xp.retry} />
        </View>
      );
    }
    return <Loading />;
  }

  const toNext = me.next_level_xp !== null ? me.next_level_xp - me.xp : null;
  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { maxWidth: 720, width: '100%', alignSelf: 'center' },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={xp.refreshing}
          onRefresh={() => {
            xp.refresh();
            board.refresh();
          }}
          tintColor={theme.colors.primary}
        />
      }
    >
      <View style={[styles.card, { alignItems: 'center', gap: theme.spacing.sm }]}>
        <RankBadge rankKey={me.rank_key} size={88} />
        <Text style={styles.heading}>{t(me.rank)}</Text>
        <Text style={styles.body}>
          {t('Level {level}', { level: me.level })} · {t('{xp} XP', { xp: me.xp })}
        </Text>
        <View style={{ alignSelf: 'stretch', gap: theme.spacing.xs }}>
          <ProgressBar
            value={me.progress}
            height={12}
            label={t('{progress}% of the way to the next level', { progress: me.progress })}
          />
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            {toNext !== null
              ? t('{xp} XP to level {level}', { xp: toNext, level: me.level + 1 })
              : t('Maximum level reached!')}
            {me.next_rank
              ? ` · ${t('Next rank: {rank} at level {level}', { rank: t(me.next_rank.name), level: me.next_rank.level })}`
              : ''}
          </Text>
        </View>
        <Button
          variant="secondary"
          label={`🏆 ${t('Achievements')}`}
          onPress={() => router.push('/achievements')}
        />
      </View>

      <Text style={styles.title}>{t('Recent XP')}</Text>
      <View style={[styles.card, { gap: theme.spacing.sm }]}>
        {me.recent.length === 0 ? (
          <Text style={styles.muted}>
            {t('Nothing yet. Review a game or add one to your wishlist to start.')}
          </Text>
        ) : (
          me.recent.map((event, index) => (
            <View key={`${event.created_at}-${index}`} style={styles.spread}>
              <View style={{ flex: 1 }}>
                <Text style={styles.body}>{t(event.label)}</Text>
                <Text style={styles.muted}>{time(event.created_at)}</Text>
              </View>
              <Text style={[styles.body, { color: theme.colors.primary, fontWeight: '700' }]}>
                +{event.xp}
              </Text>
            </View>
          ))
        )}
      </View>

      <Text style={styles.title}>{t('Ways to earn XP')}</Text>
      <View style={[styles.card, { gap: theme.spacing.sm }]}>
        {me.actions.map((action) => (
          <View key={action.action} style={styles.spread}>
            <View style={{ flex: 1 }}>
              <Text style={styles.body}>{t(action.label)}</Text>
              {action.daily_limit ? (
                <Text style={styles.muted}>
                  {t('Up to {count} times a day', { count: action.daily_limit })}
                </Text>
              ) : null}
            </View>
            <Text style={[styles.body, { fontWeight: '700' }]}>{action.xp} XP</Text>
          </View>
        ))}
      </View>

      <Text style={styles.title}>{t('Ranks')}</Text>
      <RanksGrid ranks={me.ranks} level={me.level} currentKey={me.rank_key} />

      <Text style={styles.title}>{t('Leaderboard')}</Text>
      <View style={[styles.card, { gap: theme.spacing.sm }]}>
        {(board.data ?? []).slice(0, LEADERBOARD_PREVIEW).map((entry) => {
          const mine = user?.username.toLowerCase() === entry.username.toLowerCase();
          return (
            <View key={entry.username} style={styles.spread}>
              <Text style={[styles.body, { width: 32, fontWeight: '700' }]}>
                {['🥇', '🥈', '🥉'][entry.position - 1] ?? `#${entry.position}`}
              </Text>
              <Text
                style={[
                  styles.body,
                  { flex: 1 },
                  mine && { color: theme.colors.primary, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {entry.display_name || entry.username}
                {mine ? ` (${t('you')})` : ''}
              </Text>
              <Text style={styles.muted}>
                {rankEmoji[entry.rank_key] ?? ''} Lv {entry.level} · {entry.xp} XP
              </Text>
            </View>
          );
        })}
        {board.data && board.data.length === 0 ? (
          <Text style={styles.muted}>{t('No one has XP yet.')}</Text>
        ) : null}
        <Button variant="link" label={t('See everyone')} onPress={() => router.push('/user')} />
      </View>
    </ScrollView>
  );
}

/** Narrowest rank cell; the grid fits as many columns as it can (3–6) and shares the rest. */
const RANK_CELL_MIN = 84;
const RANK_EMOJI_BOX = 40;

/**
 * Every rank in an even grid: equal columns that fill the card, a fixed emoji box so the
 * larger current-rank emoji does not push its row out of line, and names that may wrap.
 */
function RanksGrid({
  ranks,
  level,
  currentKey,
}: {
  ranks: Rank[];
  level: number;
  currentKey: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { spacing, radius, colors } = theme;
  const [width, setWidth] = useState(0);
  const columns = Math.min(6, Math.max(3, Math.floor(width / RANK_CELL_MIN)));
  // Floor so rounding never pushes the last column onto a new row.
  const cellWidth = width ? Math.floor(width / columns) : 0;

  return (
    <View style={[styles.card, { paddingHorizontal: spacing.sm }]}>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {cellWidth
          ? ranks.map((rank) => {
              const reached = level >= rank.level;
              const current = rank.key === currentKey;
              return (
                <View
                  key={rank.key}
                  style={{ width: cellWidth, padding: spacing.xs }}
                  accessible
                  accessibilityLabel={`${t(rank.name)}, ${t('level {level}', { level: rank.level })}${current ? `, ${t('your rank')}` : ''}`}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      gap: 2,
                      paddingVertical: spacing.sm,
                      paddingHorizontal: spacing.xs,
                      borderRadius: radius.md,
                      opacity: reached ? 1 : 0.45,
                      ...(current ? { backgroundColor: colors.primarySoft } : {}),
                    }}
                  >
                    <View
                      style={{
                        height: RANK_EMOJI_BOX,
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: current ? 32 : 26 }}>
                        {rankEmoji[rank.key] ?? '⭐'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.muted,
                        { textAlign: 'center' },
                        current && { color: colors.primary, fontWeight: '700' },
                      ]}
                      numberOfLines={2}
                    >
                      {t(rank.name)}
                    </Text>
                    <Text style={styles.muted}>Lv {rank.level}</Text>
                  </View>
                </View>
              );
            })
          : null}
      </View>
    </View>
  );
}
