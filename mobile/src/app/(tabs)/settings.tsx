import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/auth';
import { Button, makeStyles } from '@/components';
import {
  AccessibilityFeature,
  ClockFeature,
  LanguagesFeature,
  ThemesFeature,
  UpdatesFeature,
} from '@/features';
import { AccountSettingsFeature, SectionLink } from '@/features/admin';
import { useNotificationsBadge } from '@/features/notifications';
import { fetchMyXp, ProgressBar, RankBadge } from '@/features/progress';
import { isAdmin } from '@/features/users';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { user, signOut } = useSession();
  const { unread } = useNotificationsBadge();
  const xp = useRequest(user ? `my-xp:${user.username}` : null, fetchMyXp);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      // The route guards in _layout.tsx send the user to /login afterwards.
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { maxWidth: 720, width: '100%', alignSelf: 'center' },
        ]}
      >
        <Text style={styles.heading}>{t('Settings')}</Text>

        {/* Account summary: who you are and your level. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Level and XP')}
          onPress={() => router.push('/xp')}
          style={({ pressed }) => [styles.card, styles.spread, pressed && { opacity: 0.85 }]}
        >
          {xp.data ? (
            <RankBadge rankKey={xp.data.rank_key} level={xp.data.level} size={52} />
          ) : null}
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <Text style={styles.title} numberOfLines={1}>
              {user ? user.username : t('Signed in')}
            </Text>
            {xp.data ? (
              <>
                <Text style={styles.muted}>
                  {t(xp.data.rank)} · {t('{xp} XP', { xp: xp.data.xp })}
                </Text>
                <ProgressBar value={xp.data.progress} />
              </>
            ) : (
              <Text style={styles.muted}>{t('Signed in')}</Text>
            )}
          </View>
          <Text style={[styles.title, { color: theme.colors.muted }]}>›</Text>
        </Pressable>

        <View style={{ gap: theme.spacing.sm }}>
          <SectionLink
            title={`🔔 ${t('Notifications')}`}
            description={unread ? t('{count} unread', { count: unread }) : t('All caught up')}
            {...(unread ? { badge: unread } : {})}
            onPress={() => router.push('/notifications')}
          />
          <SectionLink
            title={`🏆 ${t('Achievements')}`}
            description={t('Milestones you have unlocked')}
            onPress={() => router.push('/achievements')}
          />
          <SectionLink
            title={`⭐ ${t('Level and XP')}`}
            description={t('Your rank, recent XP and the leaderboard')}
            onPress={() => router.push('/xp')}
          />
          <SectionLink
            title={`🛡️ ${t('Security')}`}
            description={t('Passkeys and two-step sign-in')}
            onPress={() => router.push('/security')}
          />
          <SectionLink
            title={`💬 ${t('Feedback')}`}
            description={t('Report a bug or suggest an idea')}
            onPress={() => router.push('/feedback')}
          />
          <SectionLink
            title={`ℹ️ ${t('About the app')}`}
            description={t('Version, server and app information')}
            onPress={() => router.push('/about')}
          />
          {user ? (
            <SectionLink
              title={`👤 ${t('View my profile')}`}
              description={t('How others see you')}
              onPress={() =>
                router.push({ pathname: '/user/[userId]', params: { userId: user.username } })
              }
            />
          ) : null}
        </View>

        <ClockFeature />
        <ThemesFeature />
        <AccessibilityFeature />
        <LanguagesFeature />
        <UpdatesFeature />

        {isAdmin(user) ? <AccountSettingsFeature /> : null}

        <Text style={styles.label}>{t('Account')}</Text>
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={styles.body}>
            {user ? t('Signed in as {name}', { name: user.username }) : t('Signed in')}
          </Text>
          <Button label={t('Sign out')} onPress={() => void handleSignOut()} loading={signingOut} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
