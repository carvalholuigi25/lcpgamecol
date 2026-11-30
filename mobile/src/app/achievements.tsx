import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View } from 'react-native';

import { Button, Chip, Loading, makeStyles } from '@/components';
import {
  AchievementTile,
  ProgressBar,
  fetchAchievements,
  sortAchievements,
  type Achievement,
} from '@/features/progress';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

type Filter = 'all' | 'unlocked' | 'locked';

const TILE_MIN = 150;

// Achievements: one-off milestones worked out from XP activity. `?username=` shows
// someone else's (opened from their profile).
export default function AchievementsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { username } = useLocalSearchParams<{ username?: string }>();
  const request = useRequest(`achievements:${username ?? ''}`, (signal) =>
    fetchAchievements(username, signal),
  );
  const [filter, setFilter] = useState<Filter>('all');
  const [width, setWidth] = useState(0);

  const items = useMemo(() => {
    const all = sortAchievements(request.data?.items ?? []);
    if (filter === 'all') return all;
    return all.filter((item) => (filter === 'unlocked' ? item.unlocked : !item.unlocked));
  }, [request.data, filter]);

  if (!request.data) {
    if (request.error) {
      return (
        <View style={[styles.screen, styles.centered]}>
          <Text style={styles.title}>{t('Could not load achievements.')}</Text>
          <Text style={styles.muted}>{request.error}</Text>
          <Button label={t('Try again')} onPress={request.retry} />
        </View>
      );
    }
    return <Loading />;
  }

  const { unlocked, total } = request.data;
  const gap = theme.spacing.md;
  const inner = Math.max(0, width - theme.spacing.lg * 2);
  const columns = Math.max(2, Math.min(5, Math.floor((inner + gap) / (TILE_MIN + gap))));
  const tileWidth = Math.floor((inner - gap * (columns - 1)) / columns);

  const header = (
    <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.md }}>
      <View style={[styles.card, { gap: theme.spacing.sm }]}>
        <Text style={styles.title}>
          🏆 {t('{unlocked} of {total} unlocked', { unlocked, total })}
          {username ? ` · ${username}` : ''}
        </Text>
        <ProgressBar value={total ? (unlocked / total) * 100 : 0} height={10} />
      </View>
      <View style={styles.row}>
        {(['all', 'unlocked', 'locked'] as const).map((value) => (
          <Chip
            key={value}
            label={{ all: t('All'), unlocked: t('Unlocked'), locked: t('Locked') }[value]}
            selected={filter === value}
            onPress={() => setFilter(value)}
            styles={styles}
          />
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.screen} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <FlatList<Achievement>
          key={`cols-${columns}`}
          data={items}
          keyExtractor={(item) => item.key}
          numColumns={columns}
          columnWrapperStyle={{ gap }}
          contentContainerStyle={{ padding: theme.spacing.lg, gap }}
          ListHeaderComponent={header}
          renderItem={({ item }) => <AchievementTile achievement={item} width={tileWidth} />}
          refreshing={request.refreshing}
          onRefresh={request.refresh}
          ListEmptyComponent={<Text style={styles.muted}>{t('Nothing here yet.')}</Text>}
        />
      ) : null}
    </View>
  );
}
