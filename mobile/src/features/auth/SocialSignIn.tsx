import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, ActivityIndicator } from 'react-native';

import {
  fetchOAuthProviders,
  PasskeyCancelledError,
  passkeysSupported,
  useSession,
  type LoginResult,
  type OAuthProvider,
  type TwoFactorChallenge,
} from '@/auth';
import { useRequest } from '@/hooks/useRequest';
import { useTheme, type Theme } from '@/theme';

import { authErrorMessage } from './authErrorMessage';
import { FormMessage } from './FormMessage';

/** Brand marks drawn with text, so no image assets are needed. */
const providerMarks: Record<string, { mark: string; color: string }> = {
  google: { mark: 'G', color: '#4285F4' },
  microsoft: { mark: '⊞', color: '#00A4EF' },
};

type SocialSignInProps = {
  onTwoFactor: (challenge: TwoFactorChallenge) => void;
  /** Hide the passkey button (e.g. on the register screen). */
  passkey?: boolean;
};

/** "Continue with Google / Microsoft" and "Sign in with a passkey", above the password form. */
export function SocialSignIn({ onTwoFactor, passkey = true }: SocialSignInProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeSocialStyles(theme);
  const { signInWithOAuth, signInWithPasskey } = useSession();
  const providers = useRequest('oauth-providers', fetchOAuthProviders);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canUsePasskey = passkey && passkeysSupported();

  const reasons: Record<string, string> = {
    'registration-closed': t(
      'New accounts are closed for now, so this sign-in could not create one.',
    ),
    'sign-in-closed': t('Sign-in is turned off for now. Try again later.'),
    provider: t('This sign-in option is not set up on the server.'),
  };

  function handle(result: LoginResult) {
    if (result.kind === 'twoFactor') onTwoFactor(result.challenge);
  }

  async function oauth(provider: OAuthProvider) {
    setBusy(provider.id);
    setError(null);
    try {
      const result = await signInWithOAuth(provider.id);
      if (result.kind === 'error') {
        setError(
          reasons[result.reason] ??
            t('Could not sign in with {provider}.', { provider: provider.name }),
        );
      } else if (result.kind !== 'cancelled') {
        handle(result);
      }
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function withPasskey() {
    setBusy('passkey');
    setError(null);
    try {
      handle(await signInWithPasskey());
    } catch (err) {
      if (!(err instanceof PasskeyCancelledError)) setError(authErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  const list = providers.data ?? [];
  if (!list.length && !canUsePasskey) return null;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {canUsePasskey ? (
        <SocialButton
          mark="🔑"
          label={t('Sign in with a passkey')}
          busy={busy === 'passkey'}
          disabled={busy !== null}
          onPress={() => void withPasskey()}
          styles={styles}
          theme={theme}
          testID="sign-in-passkey"
        />
      ) : null}
      {list.map((provider) => (
        <SocialButton
          key={provider.id}
          mark={providerMarks[provider.id]?.mark ?? provider.name.slice(0, 1)}
          markColor={providerMarks[provider.id]?.color}
          label={t('Continue with {provider}', { provider: provider.name })}
          busy={busy === provider.id}
          disabled={busy !== null}
          onPress={() => void oauth(provider)}
          styles={styles}
          theme={theme}
          testID={`sign-in-${provider.id}`}
        />
      ))}
      <FormMessage message={error} testID="social-error" />
      <View
        style={styles.divider}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.line} />
        <Text style={styles.or}>{t('or')}</Text>
        <View style={styles.line} />
      </View>
    </View>
  );
}

function SocialButton({
  mark,
  markColor,
  label,
  busy,
  disabled,
  onPress,
  styles,
  theme,
  testID,
}: {
  mark: string;
  markColor?: string | undefined;
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  styles: ReturnType<typeof makeSocialStyles>;
  theme: Theme;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && !busy && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={theme.colors.primary} />
      ) : (
        <>
          <Text style={[styles.mark, markColor ? { color: markColor } : null]}>{mark}</Text>
          <Text style={styles.label}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

function makeSocialStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    button: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.lg,
    },
    pressed: { opacity: 0.8 },
    disabled: { opacity: 0.5 },
    mark: { ...typography.title, fontWeight: '700', color: colors.text },
    label: { ...typography.body, fontWeight: '600', color: colors.text },
    divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
    line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    or: { ...typography.caption, color: colors.muted },
  });
}
