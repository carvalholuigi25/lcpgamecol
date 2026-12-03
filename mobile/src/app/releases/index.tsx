import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItem,
} from 'react-native';

import { Button, Chip, Dropdown, makeStyles } from '@/components';
import {
  GameListItem,
  Pagination,
  RELEASE_SORTS,
  RELEASE_WINDOWS,
  useReleasesList,
  useReleasesPage,
  type Game,
  type ReleaseSort,
} from '@/features/games';
import { readPreference, writePreference } from '@/storage/preferences';
import { useTheme, type Theme } from '@/theme';

/** How more releases load: endless scrolling, or numbered pages. */
type ListMode = 'infinite' | 'pages';
const PAGE_SIZES = ['12', '24', '48'] as const;
type PageSize = (typeof PAGE_SIZES)[number];

type Query = { daysAgo: number; sort: ReleaseSort };

const keyExtractor = (game: Game) => String(game.id);
const renderRelease: ListRenderItem<Game> = ({ item }) => (
  <GameListItem
    game={item}
    href={{ pathname: '/releases/[igdbId]', params: { igdbId: String(item.id) } }}
  />
);

function savedMode(): ListMode {
  return readPreference('releasesListMode') === 'pages' ? 'pages' : 'infinite';
}

// New and upcoming games from IGDB (the web "Releases" page), newest window first.
export default function ReleasesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const [windowKey, setWindowKey] = useState(RELEASE_WINDOWS[0]!.key);
  const [sort, setSort] = useState<ReleaseSort>('release_date');
  const [mode, setModeState] = useState<ListMode>(savedMode);
  const [pageSize, setPageSize] = useState<PageSize>('24');
  const daysAgo = RELEASE_WINDOWS.find((w) => w.key === windowKey)?.daysAgo ?? 0;
  const query: Query = { daysAgo, sort };

  const setMode = (next: ListMode) => {
    setModeState(next);
    writePreference('releasesListMode', next);
  };

  return (
    <View style={shared.screen}>
      <View style={styles.toolbar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityRole="tablist"
        >
          {RELEASE_WINDOWS.map((option) => (
            <Chip
              key={option.key}
              label={t(option.label)}
              selected={option.key === windowKey}
              onPress={() => setWindowKey(option.key)}
              styles={shared}
            />
          ))}
        </ScrollView>
        <View style={styles.optionsRow}>
          <View style={styles.grow}>
            <Dropdown
              label={t('Sort by')}
              value={sort}
              options={RELEASE_SORTS.map((option) => ({
                value: option.sort,
                label: `⇅  ${t(option.label)}`,
              }))}
              onChange={setSort}
            />
          </View>
          <View style={styles.grow}>
            <Dropdown
              label={t('Loading mode')}
              value={mode}
              options={[
                { value: 'infinite', label: `∞  ${t('Infinite scroll')}` },
                { value: 'pages', label: `📄  ${t('Pagination')}` },
              ]}
              onChange={setMode}
            />
          </View>
        </View>
        {mode === 'pages' ? (
          <View style={styles.optionsRow}>
            <View style={styles.grow}>
              <Dropdown
                label={t('Games per page')}
                value={pageSize}
                options={PAGE_SIZES.map((size) => ({
                  value: size,
                  label: t('{count} per page', { count: Number(size) }),
                }))}
                onChange={setPageSize}
              />
            </View>
          </View>
        ) : null}
      </View>

      {mode === 'pages' ? (
        <PagedReleases query={query} pageSize={Number(pageSize)} />
      ) : (
        <InfiniteReleases query={query} />
      )}
    </View>
  );
}

/** Endless list: the next page loads when the end comes into view. */
function InfiniteReleases({ query }: { query: Query }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const {
    items,
    total,
    status,
    error,
    refreshing,
    loadingMore,
    hasMore,
    refresh,
    retry,
    loadMore,
  } = useReleasesList(query);

  if (status !== 'ready') return <StatusView status={status} error={error} onRetry={retry} />;

  return (
    <ReleasesListView
      items={items}
      header={items.length && total !== null ? t('{count} releases', { count: total }) : null}
      footer={
        loadingMore ? (
          <ActivityIndicator style={styles.footer} color={theme.colors.primary} />
        ) : error && hasMore ? (
          <View style={[styles.footer, styles.footerError]}>
            <Text style={shared.muted}>{error}</Text>
            <Chip label={t('Try again')} styles={shared} onPress={loadMore} />
          </View>
        ) : (
          <View style={styles.footer} />
        )
      }
      refreshing={refreshing}
      onRefresh={refresh}
      onEndReached={loadMore}
    />
  );
}

/** Numbered pages with a pagination bar under the list. */
function PagedReleases({ query, pageSize }: { query: Query; pageSize: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeScreenStyles(theme);
  const listRef = useRef<FlatList<Game>>(null);
  const releases = useReleasesPage({ ...query, pageSize });
  const { goTo } = releases;

  const changePage = useCallback(
    (page: number) => {
      goTo(page);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    },
    [goTo],
  );

  if (releases.status !== 'ready') {
    return <StatusView status={releases.status} error={releases.error} onRetry={releases.retry} />;
  }

  const first = (releases.page - 1) * pageSize + 1;
  const last = first + releases.items.length - 1;
  const showBar = releases.hasPrevious || releases.hasNext;

  return (
    <ReleasesListView
      listRef={listRef}
      items={releases.items}
      header={
        releases.items.length && releases.total !== null
          ? t('{first}–{last} of {count} releases', { first, last, count: releases.total })
          : null
      }
      footer={
        showBar ? (
          <Pagination
            page={releases.page}
            pageCount={releases.pageCount}
            hasPrevious={releases.hasPrevious}
            hasNext={releases.hasNext}
            onChange={changePage}
          />
        ) : (
          <View style={styles.footer} />
        )
      }
      refreshing={releases.refreshing}
      onRefresh={releases.refresh}
    />
  );
}

function StatusView({
  status,
  error,
  onRetry,
}: {
  status: 'loading' | 'error';
  error: string | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  if (status === 'loading') {
    return (
      <View style={shared.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }
  return (
    <View style={shared.centered}>
      <Text style={shared.title}>{t('Could not load releases.')}</Text>
      {error ? <Text style={[shared.muted, { textAlign: 'center' }]}>{error}</Text> : null}
      <Button label={t('Try again')} onPress={onRetry} />
    </View>
  );
}

/** The list itself, shared by both loading modes. */
function ReleasesListView({
  listRef,
  items,
  header,
  footer,
  refreshing,
  onRefresh,
  onEndReached,
}: {
  listRef?: React.Ref<FlatList<Game>>;
  items: Game[];
  header: string | null;
  footer: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
  onEndReached?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  return (
    <FlatList
      ref={listRef}
      data={items}
      keyExtractor={keyExtractor}
      renderItem={renderRelease}
      {...(onEndReached ? { onEndReached, onEndReachedThreshold: 0.6 } : {})}
      refreshing={refreshing}
      onRefresh={onRefresh}
      removeClippedSubviews
      initialNumToRender={12}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={
        header ? <Text style={[shared.muted, styles.count]}>{header}</Text> : undefined
      }
      ListFooterComponent={<>{footer}</>}
      ListEmptyComponent={
        <View style={[shared.centered, { paddingTop: theme.spacing.xxl * 2 }]}>
          <Text style={shared.title}>{t('No releases found.')}</Text>
        </View>
      }
    />
  );
}

function makeScreenStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    toolbar: {
      gap: spacing.sm,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
    optionsRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg },
    grow: { flex: 1, minWidth: 0 },
    count: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
    separator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: spacing.lg + 56 + spacing.md,
    },
    footer: { paddingVertical: spacing.xl },
    footerError: { alignItems: 'center', gap: spacing.sm },
  });
}
