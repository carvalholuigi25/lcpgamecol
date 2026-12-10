import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { useTranslation } from 'react-i18next';
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip, makeStyles } from '@/components';
import { API_URL } from '@/config';
import { languageNames, isSupportedLanguage } from '@/i18n';
import { useTheme, type Theme } from '@/theme';

const platformNames: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
  windows: 'Windows',
  macos: 'macOS',
};

// What the app is, which build is running and which server it talks to.
export default function AboutScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeAboutStyles(theme);

  const version = Constants.expoConfig?.version ?? '—';
  const platform = `${platformNames[Platform.OS] ?? Platform.OS} ${Platform.Version ?? ''}`.trim();
  const update =
    Platform.OS === 'web' || !Updates.isEnabled || Updates.isEmbeddedLaunch
      ? t('Built-in')
      : (Updates.createdAt?.toLocaleDateString() ?? (Updates.updateId?.slice(0, 8) || '—'));
  const language = isSupportedLanguage(i18n.language)
    ? languageNames[i18n.language]
    : i18n.language;

  const facts: [string, string][] = [
    [t('Version'), version],
    [t('Update'), update],
    [t('Platform'), platform],
    [t('Language'), language],
    [t('Server'), API_URL],
  ];

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={[shared.container, styles.content]}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={shared.brand}>
        <Image
          source={require('@assets/splash-icon.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <Text style={shared.heading} accessibilityRole="header">
          {t('LCP Game Collection')}
        </Text>
        <Text style={shared.muted}>{t('Version {version}', { version })}</Text>
      </View>

      <Text style={shared.body}>
        {t(
          'LCP Game Collection keeps all your games in one place: browse and search the library, follow new and upcoming releases, keep a wishlist and favorites, review games and earn XP and achievements along the way.',
        )}
      </Text>

      <View style={shared.card}>
        {facts.map(([label, value], index) => (
          <View key={label} style={[styles.fact, index > 0 && styles.factDivider]}>
            <Text style={shared.muted}>{label}</Text>
            <Text style={styles.factValue} numberOfLines={1} selectable>
              {value}
            </Text>
          </View>
        ))}
      </View>

      <Text style={shared.label}>{t('Links')}</Text>
      <View style={shared.row}>
        <Chip
          label={`🌐 ${t('Website')}`}
          styles={shared}
          onPress={() => void Linking.openURL(API_URL)}
        />
        <Chip
          label={`📖 ${t('API docs')}`}
          styles={shared}
          onPress={() => void Linking.openURL(`${API_URL}/docs`)}
        />
        <Chip
          label={`💬 ${t('Feedback')}`}
          styles={shared}
          onPress={() => router.push('/feedback')}
        />
      </View>

      <Text style={[shared.muted, styles.footer]}>
        {t('Game data and release information provided by IGDB.')}
      </Text>
    </ScrollView>
  );
}

function makeAboutStyles({ colors, spacing, typography }: Theme) {
  return StyleSheet.create({
    content: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: spacing.md },
    logo: { width: 96, height: 96 },
    fact: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    factDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    factValue: { ...typography.label, color: colors.text, flexShrink: 1, textAlign: 'right' },
    footer: { textAlign: 'center', marginTop: spacing.lg },
  });
}
