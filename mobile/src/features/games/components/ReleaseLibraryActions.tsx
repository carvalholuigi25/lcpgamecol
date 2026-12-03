import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Chip, makeStyles } from '@/components';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

import { fetchIgdbStatus, importIgdbGame, type IgdbStatus } from '../releases';
import { errorMessage } from '../services';
import { GameListActions } from './GameListActions';

/**
 * For an IGDB release: "Add to library" until it is imported, then the wishlist and
 * favorite toggles of the library copy and a link to its page (with reviews).
 */
export function ReleaseLibraryActions({ igdbId }: { igdbId: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const status = useRequest(`igdb-status:${igdbId}`, (signal) => fetchIgdbStatus(igdbId, signal));
  const [imported, setImported] = useState<IgdbStatus | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gameId = imported?.game_id ?? status.data?.game_id ?? null;

  async function addToLibrary() {
    setImporting(true);
    setError(null);
    try {
      setImported(await importIgdbGame(igdbId));
    } catch (err) {
      setError(t(errorMessage(err)));
    } finally {
      setImporting(false);
    }
  }

  if (status.loading) {
    return <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 12 }} />;
  }

  if (gameId !== null) {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <GameListActions gameId={gameId} />
        <Button
          variant="link"
          label={t('Open in your library')}
          onPress={() =>
            router.push({ pathname: '/games/[gameId]', params: { gameId: String(gameId) } })
          }
        />
      </View>
    );
  }

  if (!status.data) {
    return (
      <View style={[shared.row, { alignItems: 'center' }]}>
        <Text style={shared.muted}>{t('Could not check your library.')}</Text>
        <Chip label={t('Try again')} styles={shared} onPress={status.retry} />
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Button
        label={`＋ ${t('Add to library')}`}
        onPress={() => void addToLibrary()}
        loading={importing}
      />
      <Text style={shared.muted}>
        {error ?? t('Adding it lets you wishlist, favorite and review it.')}
      </Text>
    </View>
  );
}
