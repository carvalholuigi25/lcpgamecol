import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button, makeStyles } from '@/components';
import { cachedRelease, GameDetailsView, ReleaseLibraryActions } from '@/features/games';
import { useTheme } from '@/theme';

// Details of one IGDB release. The API has no "release by id" endpoint, so this shows the
// copy the releases list loaded; a cold deep link sends the user back to the list.
export default function ReleaseDetailsScreen() {
  const { t } = useTranslation();
  const styles = makeStyles(useTheme());
  const { igdbId } = useLocalSearchParams<{ igdbId: string }>();
  const id = Number(igdbId);
  const game = Number.isInteger(id) && id > 0 ? cachedRelease(id) : null;

  if (!game) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <Text style={styles.title}>{t('Release not found')}</Text>
        <Text style={[styles.muted, { textAlign: 'center' }]}>
          {t('Open it again from the releases list.')}
        </Text>
        <Button label={t('Releases')} onPress={() => router.replace('/releases')} />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: game.title }} />
      <GameDetailsView game={game} actions={<ReleaseLibraryActions igdbId={game.id} />} />
    </>
  );
}
