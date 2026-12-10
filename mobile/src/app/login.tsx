import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { fetchAuthSettings, type TwoFactorChallenge } from '@/auth';
import { Button } from '@/components';
import { AuthLayout, FormMessage, LoginForm, SocialSignIn, TwoFactorForm } from '@/features/auth';
import { useRequest } from '@/hooks/useRequest';

// Sign-in screen: passkey, Google / Microsoft, or username + password (and a 2FA code
// when the account uses it). Once signed in, the route guards in _layout.tsx move the
// user to /home. Registering and password recovery live on their own screens.
export default function LoginScreen() {
  const { t } = useTranslation();
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  // Admins can close sign-in (for non-admins) and registration from Settings.
  const settings = useRequest('auth-settings', fetchAuthSettings).data;

  if (challenge) {
    return (
      <AuthLayout title={t('Two-step verification')} subtitle={t('LCP Game Collection')}>
        <TwoFactorForm challenge={challenge} onCancel={() => setChallenge(null)} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Sign in')}
      subtitle={t('LCP Game Collection')}
      footer={
        <>
          <Button
            variant="link"
            label={t('Forgot your password?')}
            onPress={() => router.push('/forgot-password')}
          />
          {settings?.registration_open === false ? null : (
            <Button
              variant="link"
              label={t('Create an account')}
              onPress={() => router.push('/register')}
            />
          )}
        </>
      }
    >
      {settings?.sign_in_enabled === false ? (
        <FormMessage
          message={t('Sign-in is turned off for now. Only administrators can sign in.')}
          testID="sign-in-closed"
        />
      ) : null}
      <SocialSignIn onTwoFactor={setChallenge} />
      <LoginForm onTwoFactor={setChallenge} />
    </AuthLayout>
  );
}
