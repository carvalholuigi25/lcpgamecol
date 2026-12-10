import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/auth';
import { screenBackground } from '@/components';
import { NotificationsProvider } from '@/features/notifications';
import { isAdmin } from '@/features/users';
import { i18n } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme';

// Auth screens draw their own frame (AuthLayout) with a "back to sign in" link.
const authScreenOptions = { headerShown: false } as const;

function ThemedStack() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, scheme } = theme;
  const { status, user } = useSession();
  const signedIn = status === 'signedIn';
  // Edge-to-edge draws the system navigation bar over the bottom of each screen; stack
  // screens end above it. Screens without a header (splash, sign-in, tabs) handle their own
  // insets and use `fullScreen` instead.
  const { bottom } = useSafeAreaInsets();
  const fullScreen = screenBackground(theme);
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          contentStyle: { ...fullScreen, paddingBottom: bottom },
        }}
      >
        {/* Splash: no header, fades into the tabs or the sign-in screen. */}
        <Stack.Screen
          name="index"
          options={{ headerShown: false, animation: 'fade', contentStyle: fullScreen }}
        />
        {/* Return address of Google / Microsoft sign-in (src/auth/oauth.ts); either state. */}
        <Stack.Screen
          name="oauth"
          options={{ headerShown: false, animation: 'none', contentStyle: fullScreen }}
        />

        {/* Signed out (once the stored session has been checked): only the auth screens. */}
        <Stack.Protected guard={!signedIn} redirectTo="/home">
          <Stack.Screen
            name="login"
            options={{ ...authScreenOptions, animation: 'fade', contentStyle: fullScreen }}
          />
          <Stack.Screen
            name="register"
            options={{ ...authScreenOptions, contentStyle: fullScreen }}
          />
          <Stack.Screen
            name="forgot-password"
            options={{ ...authScreenOptions, contentStyle: fullScreen }}
          />
        </Stack.Protected>

        {/* Signed in: the app itself. */}
        <Stack.Protected guard={signedIn} redirectTo="/login">
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false, animation: 'fade', contentStyle: fullScreen }}
          />
          <Stack.Screen name="games/index" options={{ title: t('Games') }} />
          <Stack.Screen name="games/[gameId]" options={{ title: t('Game details') }} />
          <Stack.Screen name="releases/index" options={{ title: t('Releases') }} />
          <Stack.Screen name="releases/[igdbId]" options={{ title: t('Release details') }} />
          <Stack.Screen name="user/index" options={{ title: t('Users') }} />
          <Stack.Screen name="user/[userId]" options={{ title: t('Profile') }} />
          <Stack.Screen name="xp" options={{ title: t('Level and XP') }} />
          <Stack.Screen name="achievements" options={{ title: t('Achievements') }} />
          <Stack.Screen name="notifications" options={{ title: t('Notifications') }} />
          <Stack.Screen name="feedback" options={{ title: t('Feedback') }} />
          <Stack.Screen name="security" options={{ title: t('Security') }} />
          <Stack.Screen name="about" options={{ title: t('About the app') }} />
          <Stack.Screen name="changelog" options={{ title: t('Changelog') }} />

          {/* Administrators only; the API enforces this too. */}
          <Stack.Protected guard={isAdmin(user)}>
            <Stack.Screen name="admin/index" options={{ title: t('Admin') }} />
            <Stack.Screen name="admin/moderation" options={{ title: t('Moderation') }} />
            <Stack.Screen name="admin/feedback" options={{ title: t('Feedback') }} />
            <Stack.Screen name="admin/users/[username]" options={{ title: t('Manage account') }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <SessionProvider>
            <NotificationsProvider>
              <ThemedStack />
            </NotificationsProvider>
          </SessionProvider>
        </ThemeProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
