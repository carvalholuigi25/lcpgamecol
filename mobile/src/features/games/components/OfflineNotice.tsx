import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

export function OfflineNotice({ error }: { error?: string | null } = {}) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        {
          backgroundColor: colors.primarySoft,
          borderRadius: radius.sm,
          marginHorizontal: spacing.lg,
          marginTop: spacing.sm,
          padding: spacing.sm,
        },
      ]}
    >
      <Text style={{ color: colors.text }}>
        {t('Showing saved games from this device.')}
        {error ? ` ${t('Could not refresh: {error}', { error })}` : ''}
      </Text>
    </View>
  );
}
