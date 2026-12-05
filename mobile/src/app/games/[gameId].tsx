import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Chip, Loading, makeStyles } from '@/components';
import {
  GameDetailsView,
  GameListActions,
  GameReviews,
  OfflineNotice,
  useGame,
} from '@/features/games';
import { useTheme } from '@/theme';

export default function GameDetailsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { gameId } = useLocalSearchParams<{ gameId: string }>();
  const { game, loading, error, notFound, fromCache, retry } = useGame(gameId);

  if (loading) return <Loading label={t('Loading…')} />;

  if (!game) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <Text style={styles.title}>
          {notFound ? t('Game not found') : t('Could not load this game.')}
        </Text>
        {!notFound && error ? <Text style={styles.muted}>{error}</Text> : null}
        {!notFound ? <Chip label={t('Try again')} styles={styles} onPress={retry} /> : null}
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: game.title }} />
      {fromCache ? <OfflineNotice /> : null}
      <GameDetailsView game={game} actions={<GameListActions gameId={game.id} />}>
        <GameReviews gameId={game.id} />
      </GameDetailsView>
    </>
  );
}
