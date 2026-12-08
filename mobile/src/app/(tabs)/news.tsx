import * as WebBrowser from 'expo-web-browser';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, makeStyles } from '@/components';
import {
  ALL_SOURCES,
  NEWS_SOURCES,
  NewsListItem,
  findSource,
  searchNews,
  useNews,
  type NewsItem,
} from '@/features/news';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { readPreference, writePreference } from '@/storage/preferences';
import { useTheme, type Theme } from '@/theme';

const keyExtractor = (item: NewsItem) => item.id;

function savedSource(): string {
  const saved = readPreference('newsSource');
  return saved && findSource(saved) ? saved : ALL_SOURCES;
}

// Latest gaming news from public RSS feeds, all sources merged or one at a time, with a
// search over the loaded articles.
export default function NewsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeScreenStyles(theme);
  const [sourceId, setSourceIdState] = useState(savedSource);
  const { data, error, loading, refreshing, refresh, retry } = useNews(sourceId);
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), 200);
  const items = useMemo(() => (data ? searchNews(data.items, search) : []), [data, search]);

  const setSourceId = (next: string) => {
    setSourceIdState(next);
    writePreference('newsSource', next);
  };

  const openArticle = useCallback(
    (item: NewsItem) => {
      WebBrowser.openBrowserAsync(item.link, {
        toolbarColor: theme.colors.surface,
        controlsColor: theme.colors.primary,
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      }).catch(() => Linking.openURL(item.link));
    },
    [theme.colors.surface, theme.colors.primary],
  );

  const renderItem: ListRenderItem<NewsItem> = useCallback(
    ({ item }) => <NewsListItem item={item} onOpen={openArticle} />,
    [openArticle],
  );

  const sources = [{ id: ALL_SOURCES, name: t('All') }, ...NEWS_SOURCES];

  let body;
  if (loading) {
    body = (
      <View style={shared.centered}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  } else if (!data) {
    body = (
      <View style={shared.centered}>
        <Text style={shared.title}>{t('Could not load news.')}</Text>
        {error ? <Text style={[shared.muted, styles.center]}>{error}</Text> : null}
        <Button label={t('Try again')} onPress={retry} />
      </View>
    );
  } else {
    const notice = data.fromCache
      ? `${t('Showing saved news from this device.')}${
          data.error ? ` ${t('Could not refresh: {error}', { error: data.error })}` : ''
        }`
      : data.failedSources.length
        ? t('Could not load: {sources}', { sources: data.failedSources.join(', ') })
        : null;
    body = (
      <FlatList
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        refreshing={refreshing}
        onRefresh={refresh}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          notice ? (
            <View style={styles.notice} accessibilityLiveRegion="polite">
              <Text style={shared.body}>{notice}</Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={<View style={styles.footer} />}
        ListEmptyComponent={
          <View style={[shared.centered, styles.empty]}>
            <Text style={[shared.title, styles.center]}>
              {search ? t('No news matches “{query}”', { query: search }) : t('No news found.')}
            </Text>
            {search ? (
              <Button label={t('Clear search')} variant="secondary" onPress={() => setQuery('')} />
            ) : null}
          </View>
        }
      />
    );
  }

  return (
    <SafeAreaView style={shared.screen} edges={['top']}>
      <View style={styles.toolbar}>
        <Text style={[shared.heading, styles.heading]} accessibilityRole="header">
          {t('Game news')}
        </Text>
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon} accessibilityElementsHidden>
            ⌕
          </Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search news')}
            placeholderTextColor={theme.colors.muted}
            accessibilityLabel={t('Search news')}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
            testID="news-search-input"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel={t('Clear search')}
              hitSlop={12}
            >
              <Text style={styles.searchIcon}>✕</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityRole="tablist"
        >
          {sources.map((source) => (
            <Chip
              key={source.id}
              label={source.name}
              selected={source.id === sourceId}
              onPress={() => setSourceId(source.id)}
              styles={shared}
            />
          ))}
        </ScrollView>
      </View>
      {body}
    </SafeAreaView>
  );
}

function makeScreenStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    toolbar: {
      gap: spacing.sm,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    heading: { paddingHorizontal: spacing.lg },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginHorizontal: spacing.lg,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchIcon: { ...typography.body, color: colors.muted },
    searchInput: { ...typography.body, flex: 1, color: colors.text, paddingVertical: spacing.sm },
    chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
    center: { textAlign: 'center' },
    notice: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.sm,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
      padding: spacing.sm,
    },
    separator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginHorizontal: spacing.lg,
    },
    empty: { paddingTop: spacing.xxl * 2 },
    footer: { paddingVertical: spacing.xl },
  });
}
