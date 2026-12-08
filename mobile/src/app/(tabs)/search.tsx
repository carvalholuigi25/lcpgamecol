import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/auth';
import { Button, Chip, Dropdown, makeStyles } from '@/components';
import {
  GAME_GENRES,
  GAME_PLATFORMS,
  GAME_SORTS,
  OfflineNotice,
  GameListItem,
  hasFilters,
  useGamesList,
  type Game,
  type GameFilters,
  type SortOrder,
} from '@/features/games';
import { fetchAdminUsers, fetchLeaderboard, filterUsers, isAdmin, UserRow } from '@/features/users';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useRequest } from '@/hooks/useRequest';
import { useTheme, type Theme } from '@/theme';

type Scope = 'games' | 'people';
/** 'default' uses the sort's natural direction. */
type OrderChoice = 'default' | SortOrder;
const ANY = 'any';
const FIRST_YEAR = 1970;

/** Release years offered by the filter, newest first (two years ahead for upcoming games). */
function releaseYears(now = new Date()): string[] {
  const last = now.getFullYear() + 2;
  return Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => String(last - i));
}

/** Sort, direction and filters for the games scope. */
type GameQuery = { sortIndex: number; order: OrderChoice; filters: GameFilters };
const defaultQuery: GameQuery = { sortIndex: 0, order: 'default', filters: {} };

function activeFilterCount({ sortIndex, order, filters }: GameQuery): number {
  return (
    (sortIndex !== 0 ? 1 : 0) +
    (order !== 'default' ? 1 : 0) +
    (filters.genre ? 1 : 0) +
    (filters.platform ? 1 : 0) +
    (filters.releaseYear ? 1 : 0)
  );
}

/** One person in the results, whichever list (admin users / leaderboard) it came from. */
type Person = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  email?: string | null;
  level: number;
  rank: string;
};

const gameKey = (game: Game) => String(game.id);
const renderGame: ListRenderItem<Game> = ({ item }) => <GameListItem game={item} />;

// Search tab: one query box over games (server-side title search, paged) and people
// (admins search every account; everyone else searches the community leaderboard).
export default function SearchScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const [scope, setScope] = useState<Scope>('games');
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), 350);
  const [gameQuery, setGameQuery] = useState<GameQuery>(defaultQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = activeFilterCount(gameQuery);
  const filtering = hasFilters(gameQuery.filters);

  return (
    <SafeAreaView style={shared.screen} edges={['top']}>
      <View style={styles.toolbar}>
        <Text style={shared.heading}>{t('Search')}</Text>
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon} accessibilityElementsHidden>
            ⌕
          </Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={scope === 'games' ? t('Search games') : t('Search users')}
            placeholderTextColor={theme.colors.muted}
            accessibilityLabel={scope === 'games' ? t('Search games') : t('Search users')}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={styles.searchInput}
            testID="search-input"
          />
        </View>
        <View style={shared.row} accessibilityRole="tablist">
          <Chip
            label={t('Games')}
            selected={scope === 'games'}
            onPress={() => setScope('games')}
            styles={shared}
          />
          <Chip
            label={t('People')}
            selected={scope === 'people'}
            onPress={() => setScope('people')}
            styles={shared}
          />
          {scope === 'games' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: filtersOpen }}
              accessibilityLabel={t('Filters and sorting')}
              onPress={() => setFiltersOpen((open) => !open)}
              style={[shared.chip, styles.filterButton, filterCount > 0 && shared.chipSelected]}
              testID="search-filters-toggle"
            >
              <Text style={[shared.chipText, filterCount > 0 && shared.chipTextSelected]}>
                {filterCount > 0 ? t('Filters ({count})', { count: filterCount }) : t('Filters')}{' '}
                {filtersOpen ? '▴' : '▾'}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {scope === 'games' && filtersOpen ? (
          <GameFiltersPanel value={gameQuery} onChange={setGameQuery} />
        ) : null}
      </View>

      {scope === 'games' ? (
        search || filtering ? (
          <GameResults
            search={search}
            query={gameQuery}
            onClear={() => {
              setQuery('');
              setGameQuery(defaultQuery);
            }}
          />
        ) : (
          <Hint text={t('Search your collection by title, or pick a genre, platform or year.')} />
        )
      ) : (
        <PeopleResults search={search} onClear={() => setQuery('')} />
      )}
    </SafeAreaView>
  );
}

/** Sort, direction, genre, platform and release year pickers for game results. */
function GameFiltersPanel({
  value,
  onChange,
}: {
  value: GameQuery;
  onChange: (next: GameQuery) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const [years] = useState(releaseYears);
  const setFilter = (patch: Partial<GameFilters>) =>
    onChange({ ...value, filters: { ...value.filters, ...patch } });
  const any = { value: ANY, label: t('Any') };

  return (
    <View style={styles.panel} testID="search-filters">
      <View style={styles.panelRow}>
        <Field label={t('Sort by')}>
          <Dropdown
            label={t('Sort by')}
            value={String(value.sortIndex)}
            options={GAME_SORTS.map((option, index) => ({
              value: String(index),
              label: t(option.label),
            }))}
            // A new sort starts from its natural direction.
            onChange={(index) => onChange({ ...value, sortIndex: Number(index), order: 'default' })}
          />
        </Field>
        <Field label={t('Order')}>
          <Dropdown<OrderChoice>
            label={t('Order')}
            value={value.order}
            options={[
              { value: 'default', label: t('Default') },
              { value: 'asc', label: `↑ ${t('Ascending')}` },
              { value: 'desc', label: `↓ ${t('Descending')}` },
            ]}
            onChange={(order) => onChange({ ...value, order })}
          />
        </Field>
      </View>
      <View style={styles.panelRow}>
        <Field label={t('Genre')}>
          <Dropdown
            label={t('Genre')}
            value={value.filters.genre ?? ANY}
            options={[
              any,
              ...GAME_GENRES.map((genre) => ({ value: genre.value, label: t(genre.label) })),
            ]}
            onChange={(genre) => setFilter({ genre: genre === ANY ? undefined : genre })}
          />
        </Field>
        <Field label={t('Platform')}>
          <Dropdown
            label={t('Platform')}
            value={value.filters.platform ?? ANY}
            options={[
              any,
              ...GAME_PLATFORMS.map((platform) => ({ value: platform, label: platform })),
            ]}
            onChange={(platform) =>
              setFilter({ platform: platform === ANY ? undefined : platform })
            }
          />
        </Field>
      </View>
      <View style={styles.panelRow}>
        <Field label={t('Release year')}>
          <Dropdown
            label={t('Release year')}
            value={value.filters.releaseYear ? String(value.filters.releaseYear) : ANY}
            options={[any, ...years.map((year) => ({ value: year, label: year }))]}
            onChange={(year) => setFilter({ releaseYear: year === ANY ? undefined : Number(year) })}
          />
        </Field>
        <View style={[styles.field, styles.resetField]}>
          <Button
            variant="link"
            label={t('Reset')}
            onPress={() => onChange(defaultQuery)}
            disabled={activeFilterCount(value) === 0}
          />
        </View>
      </View>
      <Text style={shared.muted}>
        {t('Filters apply to your library. Without a title they list every matching game.')}
      </Text>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const styles = makeScreenStyles(useTheme());
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

/**
 * Mounted only for a non-empty query or an active filter, so an empty box never loads the
 * whole collection.
 */
function GameResults({
  search,
  query,
  onClear,
}: {
  search: string;
  query: GameQuery;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const sortOption = GAME_SORTS[query.sortIndex] ?? GAME_SORTS[0]!;
  const order = query.order === 'default' ? sortOption.order : query.order;
  const {
    items,
    status,
    error,
    refreshing,
    loadingMore,
    hasMore,
    fromCache,
    refresh,
    retry,
    loadMore,
  } = useGamesList({ search, sort: sortOption.sort, order, filters: query.filters });

  if (status === 'loading') return <Spinner />;
  if (status === 'error') {
    return <ErrorState title={t('Could not load games.')} message={error} onRetry={retry} />;
  }

  return (
    <FlatList
      data={items}
      keyExtractor={gameKey}
      renderItem={renderGame}
      onEndReached={loadMore}
      onEndReachedThreshold={0.6}
      refreshing={refreshing}
      onRefresh={refresh}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews
      ItemSeparatorComponent={() => <View style={styles.gameSeparator} />}
      ListHeaderComponent={
        items.length || fromCache ? (
          <View>
            {fromCache ? <OfflineNotice error={error} /> : null}
            {items.length ? (
              <Text style={[shared.muted, styles.count]}>
                {search
                  ? hasMore
                    ? t('Results for “{query}”', { query: search })
                    : t('{count} results for “{query}”', { count: items.length, query: search })
                  : hasMore
                    ? t('Matching games')
                    : t('{count} matching games', { count: items.length })}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator style={styles.footer} color={theme.colors.primary} />
        ) : error && hasMore ? (
          <View style={[styles.footer, { alignItems: 'center', gap: theme.spacing.sm }]}>
            <Text style={shared.muted}>{error}</Text>
            <Chip label={t('Try again')} styles={shared} onPress={loadMore} />
          </View>
        ) : (
          <View style={styles.footer} />
        )
      }
      ListEmptyComponent={
        <Empty
          text={
            search
              ? t('No games match “{query}”', { query: search })
              : t('No games match these filters')
          }
          onClear={onClear}
        />
      }
    />
  );
}

/**
 * The API has no user search endpoint, so this filters the list the viewer may read:
 * every account for admins, the XP leaderboard for everyone else. Loaded once per scope.
 */
function PeopleResults({ search, onClear }: { search: string; onClear: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeScreenStyles(theme);
  const { user } = useSession();
  const admin = isAdmin(user);

  const { data, error, loading, refreshing, refresh, retry } = useRequest<Person[]>(
    admin ? 'search-admin-users' : 'search-leaderboard',
    async (signal) =>
      admin
        ? (await fetchAdminUsers(signal)).map((u) => ({
            ...u,
            level: u.rank.level,
            rank: u.rank.rank,
          }))
        : await fetchLeaderboard(signal),
  );

  const people = useMemo(() => filterUsers(data ?? [], search), [data, search]);

  if (loading) return <Spinner />;
  if (!data) {
    return <ErrorState title={t('Could not load users.')} message={error} onRetry={retry} />;
  }

  return (
    <FlatList
      data={people}
      keyExtractor={(p) => p.username}
      refreshing={refreshing}
      onRefresh={refresh}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ItemSeparatorComponent={() => <View style={styles.userSeparator} />}
      renderItem={({ item }) => (
        <UserRow
          username={item.username}
          displayName={item.display_name}
          avatarUrl={item.avatar_url}
          detail={t('Level {level} · {rank}', { level: item.level, rank: item.rank })}
          highlighted={item.username === user?.username}
        />
      )}
      ListEmptyComponent={
        search ? (
          <Empty text={t('No users match “{query}”', { query: search })} onClear={onClear} />
        ) : (
          <Hint text={t('Nobody has earned XP yet.')} />
        )
      }
    />
  );
}

function Spinner() {
  const theme = useTheme();
  return (
    <View style={makeStyles(theme).centered}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}

function Hint({ text }: { text: string }) {
  const theme = useTheme();
  const shared = makeStyles(theme);
  return (
    <View
      style={[shared.centered, { justifyContent: 'flex-start', paddingTop: theme.spacing.xxl }]}
    >
      <Text style={[shared.muted, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

function Empty({ text, onClear }: { text: string; onClear: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  return (
    <View style={[shared.centered, { paddingTop: theme.spacing.xxl * 2 }]}>
      <Text style={[shared.title, { textAlign: 'center' }]}>{text}</Text>
      <Button variant="link" label={t('Clear search')} onPress={onClear} />
    </View>
  );
}

function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const shared = makeStyles(useTheme());
  return (
    <View style={shared.centered}>
      <Text style={shared.title}>{title}</Text>
      {message ? <Text style={[shared.muted, { textAlign: 'center' }]}>{message}</Text> : null}
      <Button label={t('Try again')} onPress={onRetry} />
    </View>
  );
}

function makeScreenStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    toolbar: {
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchIcon: { ...typography.body, color: colors.muted },
    searchInput: { ...typography.body, flex: 1, color: colors.text, paddingVertical: spacing.sm },
    count: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
    gameSeparator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: spacing.lg + 56 + spacing.md,
    },
    userSeparator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: spacing.lg,
    },
    footer: { paddingVertical: spacing.xl },
    filterButton: { marginLeft: 'auto' },
    panel: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    panelRow: { flexDirection: 'row', gap: spacing.sm },
    field: { flex: 1, minWidth: 0, gap: spacing.xs },
    fieldLabel: { ...typography.caption, color: colors.muted },
    resetField: { justifyContent: 'flex-end', alignItems: 'flex-start' },
  });
}
