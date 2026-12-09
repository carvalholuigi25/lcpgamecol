import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Animated, Image, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/auth';
import { Chip, makeStyles } from '@/components';
import { isAdmin } from '@/features/users';
import { useTheme } from '@/theme';
import { useState, useEffect } from 'react';

// Main screen the splash hands over to.
export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { reduceMotion } = theme;
  const { user } = useSession();
  const [fade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: reduceMotion ? 0 : 500,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [fade, reduceMotion]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.containerHome}>
        <Animated.View style={[styles.brand, { opacity: fade }]}>
          <Image
            source={require('@assets/splash-icon.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.heading}>{t('Game Shelf')}</Text>
          <Text style={styles.muted}>{t('Your collection')}</Text>
        </Animated.View>

        <View style={styles.rowHome}>
          <Link href="/games" asChild>
            <Chip label={t('Games')} styles={styles} />
          </Link>
          <Link href="/releases" asChild>
            <Chip label={t('Releases')} styles={styles} />
          </Link>
          <Link href="/user" asChild>
            <Chip label={isAdmin(user) ? t('Users') : t('Community')} styles={styles} />
          </Link>
          {isAdmin(user) ? (
            <Link href="/admin" asChild>
              <Chip label={t('Admin')} styles={styles} />
            </Link>
          ) : null}
          <Link href="/about" asChild>
            <Chip label={t('About the app')} styles={styles} />
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
