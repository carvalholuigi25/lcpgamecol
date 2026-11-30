import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { resolveAssetUrl } from '@/api';
import { Dropdown, makeStyles } from '@/components';
import { flagPath, languageNames, supportedLanguages, type Language } from '@/i18n';
import { useTheme } from '@/theme';

/** The web picker's flag (public/images/flags), served by the API. */
export function LanguageFlag({ language }: { language: Language }) {
  const { colors } = useTheme();
  const uri = resolveAssetUrl(flagPath(language));
  return (
    <Image
      source={uri ? { uri } : null}
      style={{ width: 24, height: 16, borderRadius: 2, borderWidth: 1, borderColor: colors.border }}
      contentFit="cover"
      accessible={false}
    />
  );
}

function LanguagesFeature() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <>
      <Text style={styles.label}>{t('Language')}</Text>
      <Dropdown
        label={t('Language')}
        value={i18n.language as Language}
        options={supportedLanguages.map((language: Language) => ({
          value: language,
          label: languageNames[language],
          icon: <LanguageFlag language={language} />,
        }))}
        onChange={(language) => void i18n.changeLanguage(language)}
      />
    </>
  );
}

export { LanguagesFeature };
