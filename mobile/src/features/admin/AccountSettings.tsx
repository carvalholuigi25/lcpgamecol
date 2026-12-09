import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';

import { api } from '@/api';
import { makeStyles } from '@/components';
import { useTimeZone } from '@/features/clock/timeZone';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

import { notify } from './confirm';

/** backend/auth/account_settings.py status() */
export type AccountSettings = {
  registration_enabled: boolean;
  sign_in_enabled: boolean;
  /** Whether new accounts can actually be made (the server's env switch can force it off). */
  registration_open: boolean;
  registration_locked_by_server: boolean;
  updated_by: string | null;
  updated_at: string | null;
};

export const fetchAccountSettings = (signal?: AbortSignal) =>
  api.get<AccountSettings>('/admin/account-settings', signal ? { signal } : {});

export const updateAccountSettings = (
  changes: Partial<Pick<AccountSettings, 'registration_enabled' | 'sign_in_enabled'>>,
) => api.put<AccountSettings>('/admin/account-settings', changes);

/**
 * Settings → Administration: let non-admins sign in, and let new accounts be created
 * (password registration and first-time Google / Microsoft sign-ins). Admins can always
 * sign in, so these switches can't lock everyone out.
 */
export function AccountSettingsFeature() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useTimeZone();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const request = useRequest('account-settings', fetchAccountSettings);
  const [saved, setSaved] = useState<AccountSettings | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const settings = saved ?? request.data;

  async function toggle(key: 'registration_enabled' | 'sign_in_enabled', value: boolean) {
    setBusy(key);
    try {
      setSaved(await updateAccountSettings({ [key]: value }));
    } catch (error) {
      notify(t('Could not save the setting.'), error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Text style={styles.label}>{t('Administration')}</Text>
      <View style={[styles.card, { gap: theme.spacing.md }]}>
        {!settings ? (
          <Text style={styles.muted}>{request.error ?? t('Loading…')}</Text>
        ) : (
          <>
            <SwitchRow
              title={t('Allow sign-in')}
              description={t(
                'When off, only administrators can sign in. People already signed in stay signed in.',
              )}
              value={settings.sign_in_enabled}
              busy={busy === 'sign_in_enabled'}
              onChange={(value) => void toggle('sign_in_enabled', value)}
              testID="admin-sign-in-switch"
            />
            <SwitchRow
              title={t('Allow new registrations')}
              description={
                settings.registration_locked_by_server
                  ? t(
                      'Registration is turned off on the server (AUTH_REGISTRATION_ENABLED), so this switch has no effect.',
                    )
                  : t('When off, nobody can create an account, including with Google or Microsoft.')
              }
              value={settings.registration_enabled}
              busy={busy === 'registration_enabled'}
              onChange={(value) => void toggle('registration_enabled', value)}
              testID="admin-registration-switch"
            />
            {settings.updated_by && settings.updated_at ? (
              <Text style={styles.muted}>
                {t('Last changed by {name} on {date}', {
                  name: settings.updated_by,
                  date: new Date(settings.updated_at).toLocaleString(i18n.language, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone,
                  }),
                })}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </>
  );
}

function SwitchRow({
  title,
  description,
  value,
  busy,
  onChange,
  testID,
}: {
  title: string;
  description: string;
  value: boolean;
  busy: boolean;
  onChange: (value: boolean) => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.spread}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.body}>{title}</Text>
        <Text style={styles.muted}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={busy}
        onValueChange={onChange}
        trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
        testID={testID}
      />
    </View>
  );
}
