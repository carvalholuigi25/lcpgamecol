import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { makeStyles, Pill } from '@/components';
import { changeKindLabels, changelog, type ChangeKind } from '@/features/changelog/changelog';
import { useTheme } from '@/theme';

const kinds: ChangeKind[] = ['added', 'changed', 'fixed'];

// Opened by tapping the version three times in Settings.
export default function ChangelogScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const installed = Constants.expoConfig?.version;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { maxWidth: 720, width: '100%', alignSelf: 'center' },
      ]}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.muted}>{t('What is new in each version of the app.')}</Text>
      {changelog.map((release) => (
        <View
          key={release.version}
          style={[styles.card, { gap: theme.spacing.sm }]}
          testID={`release-${release.version}`}
        >
          <View style={styles.spread}>
            <Text style={styles.title} accessibilityRole="header">
              {t('Version {version}', { version: release.version })}
            </Text>
            {release.version === installed ? <Pill label={t('Installed')} tone="primary" /> : null}
          </View>
          {release.date ? (
            <Text style={styles.muted}>
              {new Date(`${release.date}T00:00:00Z`).toLocaleDateString(i18n.language, {
                dateStyle: 'long',
                timeZone: 'UTC',
              })}
            </Text>
          ) : null}
          {kinds.map((kind) => {
            const items = release.changes[kind];
            if (!items?.length) return null;
            return (
              <View key={kind} style={{ gap: theme.spacing.xs }}>
                <Text style={[styles.label, { marginTop: theme.spacing.xs }]}>
                  {t(changeKindLabels[kind])}
                </Text>
                {items.map((item) => (
                  <View key={item} style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                    <Text style={[styles.body, { color: theme.colors.primary }]}>•</Text>
                    <Text style={[styles.body, { flex: 1 }]}>{t(item)}</Text>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}
