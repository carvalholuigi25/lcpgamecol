import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { fetchAuthSettings } from '@/auth';
import { Button } from '@/components';
import { AuthLayout, FormMessage, RegisterForm } from '@/features/auth';
import { useRequest } from '@/hooks/useRequest';

function backToSignIn() {
  if (router.canGoBack()) router.back();
  else router.replace('/login');
}

// Create-account screen. After registering, the new account is signed in and the route
// guards in _layout.tsx move on to /home. Administrators can close registration from
// Settings; the form is then replaced by a notice (the server refuses it anyway).
export default function RegisterScreen() {
  const { t } = useTranslation();
  const settings = useRequest('auth-settings', fetchAuthSettings).data;
  const closed = settings?.registration_open === false;

  return (
    <AuthLayout
      title={t('Create an account')}
      subtitle={t('Start your game collection.')}
      footer={
        <Button
          variant="link"
          label={t('Already have an account? Sign in')}
          onPress={backToSignIn}
        />
      }
    >
      {closed ? (
        <FormMessage
          message={t('New accounts are closed for now. Ask an administrator, or try again later.')}
          testID="registration-closed"
        />
      ) : (
        <RegisterForm onNeedsSignIn={backToSignIn} />
      )}
    </AuthLayout>
  );
}
