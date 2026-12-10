import { Link, useIsFocused, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/auth';
import { Chip, makeStyles } from '@/components';
import { IntroItem, useHomeIntro } from '@/features/home/homeIntro';
import { isAdmin } from '@/features/users';
import { useTheme } from '@/theme';

/** Frames 0–2 are the logo, title and subtitle; the shortcut chips come after them. */
const FIRST_CHIP = 3;

// Main screen the splash hands over to.
export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { user } = useSession();
  const focused = useIsFocused();

  const admin = isAdmin(user);
  const shortcuts: { href: Href; label: string }[] = [
    { href: '/games', label: t('Games') },
    { href: '/releases', label: t('Releases') },
    { href: '/user', label: admin ? t('Users') : t('Community') },
    ...(admin ? [{ href: '/admin' as const, label: t('Admin') }] : []),
    { href: '/about', label: t('About the app') },
  ];

  const intro = useHomeIntro(FIRST_CHIP + shortcuts.length, !theme.reduceMotion, focused);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.containerHome}>
        <View style={styles.brand}>
          <IntroItem intro={intro} index={0}>
            <Image
              source={require('@assets/splash-icon.png')}
              style={styles.logo}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </IntroItem>
          <IntroItem intro={intro} index={1}>
            <Text style={styles.heading}>{t('LCP Game Collection')}</Text>
          </IntroItem>
          <IntroItem intro={intro} index={2}>
            <Text style={styles.muted}>{t('Your collection')}</Text>
          </IntroItem>
        </View>

        <View style={styles.rowHome}>
          {shortcuts.map((shortcut, index) => (
            <IntroItem key={String(shortcut.href)} intro={intro} index={FIRST_CHIP + index}>
              <Link href={shortcut.href} asChild>
                <Chip label={shortcut.label} styles={styles} />
              </Link>
            </IntroItem>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
