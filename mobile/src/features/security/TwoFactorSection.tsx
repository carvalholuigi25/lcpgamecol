import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, View } from 'react-native';

import { Button, makeStyles, TextField } from '@/components';
import { authErrorMessage, FormMessage, PasswordField } from '@/features/auth';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

import {
  disableTwoFactor,
  enableTwoFactor,
  fetchTwoFactor,
  newRecoveryCodes,
  qrImageUri,
  startTwoFactorSetup,
  type TwoFactorSetup,
  type TwoFactorStatus,
} from './services';

type Step =
  | { kind: 'idle' }
  | { kind: 'setup'; setup: TwoFactorSetup }
  | { kind: 'password'; action: 'disable' | 'codes' }
  | { kind: 'codes'; codes: string[] };

/** Turn two-step sign-in on (authenticator app or email) or off, and manage recovery codes. */
export function TwoFactorSection() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const request = useRequest('two-factor', fetchTwoFactor);
  const [override, setOverride] = useState<TwoFactorStatus | null>(null);
  const status = override ?? request.data;

  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const reset = () => {
    setStep({ kind: 'idle' });
    setCode('');
    setPassword('');
    setError(null);
  };

  if (!status) {
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>{request.error ?? t('Loading…')}</Text>
      </View>
    );
  }

  const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' }) : '';

  // Recovery codes are shown once, right after turning 2FA on or making new ones.
  if (step.kind === 'codes') {
    return (
      <View style={[styles.card, { gap: theme.spacing.md }]}>
        <Text style={styles.title}>{t('Your recovery codes')}</Text>
        <Text style={styles.body}>
          {t(
            'Each code works once if you lose your phone. Save them somewhere safe: they are not shown again.',
          )}
        </Text>
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          {step.codes.map((recovery) => (
            <Text
              key={recovery}
              selectable
              style={[styles.body, { fontFamily: 'monospace', minWidth: 120 }]}
            >
              {recovery}
            </Text>
          ))}
        </View>
        <Button label={t('I saved them')} onPress={reset} />
      </View>
    );
  }

  if (step.kind === 'setup') {
    const { setup } = step;
    const qr = setup.method === 'totp' ? qrImageUri(setup, Platform.OS) : null;
    return (
      <View style={[styles.card, { gap: theme.spacing.md }]}>
        {setup.method === 'totp' ? (
          <>
            <Text style={styles.body}>
              {t(
                'Scan this code with an authenticator app, or enter the key by hand. Then type the 6-digit code it shows.',
              )}
            </Text>
            {qr ? (
              <Image
                source={{ uri: qr }}
                // QR codes need a light quiet zone around them, whatever the theme.
                style={{
                  width: 200,
                  height: 200,
                  alignSelf: 'center',
                  backgroundColor: '#ffffff',
                  borderRadius: theme.radius.sm,
                }}
                contentFit="contain"
                accessibilityLabel={t('QR code for your authenticator app')}
                testID="two-factor-qr"
              />
            ) : null}
            <Text
              selectable
              style={[styles.body, { fontFamily: 'monospace', textAlign: 'center' }]}
            >
              {setup.secret.replace(/(.{4})/g, '$1 ').trim()}
            </Text>
            <Button
              variant="link"
              label={t('Open in an authenticator app on this device')}
              onPress={() => void Linking.openURL(setup.otpauth_uri).catch(() => undefined)}
            />
          </>
        ) : (
          <Text style={styles.body}>
            {t('Enter the code we sent to {email}.', { email: setup.email ?? '' })}
          </Text>
        )}
        <TextField
          label={t('Code')}
          value={code}
          onChangeText={setCode}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          keyboardType="number-pad"
          maxLength={12}
          editable={!busy}
          testID="two-factor-setup-code"
        />
        <FormMessage message={error} />
        <Button
          label={t('Turn on two-step sign-in')}
          loading={busy}
          disabled={!code.trim()}
          onPress={() =>
            void run(async () => {
              const result = await enableTwoFactor(code);
              setOverride(result);
              setCode('');
              setStep({ kind: 'codes', codes: result.recovery_codes });
            })
          }
        />
        <Button variant="link" label={t('Cancel')} onPress={reset} />
      </View>
    );
  }

  if (step.kind === 'password') {
    const disabling = step.action === 'disable';
    return (
      <View style={[styles.card, { gap: theme.spacing.md }]}>
        <Text style={styles.body}>
          {disabling
            ? t('Enter your password to turn off two-step sign-in.')
            : t('Enter your password to make new recovery codes. The old ones stop working.')}
        </Text>
        <PasswordField
          label={t('Password')}
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          textContentType="password"
          editable={!busy}
        />
        <FormMessage message={error} />
        <Button
          variant={disabling ? 'danger' : 'primary'}
          label={disabling ? t('Turn off') : t('Make new codes')}
          loading={busy}
          disabled={!password}
          onPress={() =>
            void run(async () => {
              if (disabling) {
                setOverride(await disableTwoFactor(password));
                reset();
              } else {
                const result = await newRecoveryCodes(password);
                setOverride(result);
                setPassword('');
                setStep({ kind: 'codes', codes: result.recovery_codes });
              }
            })
          }
        />
        <Button variant="link" label={t('Cancel')} onPress={reset} />
      </View>
    );
  }

  return (
    <View style={[styles.card, { gap: theme.spacing.md }]}>
      <View style={styles.spread}>
        <Text style={styles.title}>{t('Two-step sign-in')}</Text>
        <Text style={status.enabled ? styles.body : styles.muted}>
          {status.enabled ? `✅ ${t('On')}` : t('Off')}
        </Text>
      </View>
      {status.enabled ? (
        <>
          <Text style={styles.muted}>
            {status.method === 'email'
              ? t('Codes are emailed to {email}.', { email: status.email ?? '' })
              : t('Codes come from your authenticator app.')}{' '}
            {t('On since {date}.', { date: date(status.enabled_at) })}{' '}
            {t('{count} recovery codes left.', { count: status.recovery_codes_left })}
          </Text>
          <Button
            variant="secondary"
            label={t('Make new recovery codes')}
            onPress={() => setStep({ kind: 'password', action: 'codes' })}
          />
          <Button
            variant="danger"
            label={t('Turn off two-step sign-in')}
            onPress={() => setStep({ kind: 'password', action: 'disable' })}
          />
        </>
      ) : (
        <>
          <Text style={styles.muted}>
            {t('Ask for a code as well as your password when you sign in. Earns 100 XP.')}
          </Text>
          <FormMessage message={error} />
          <Button
            label={t('Use an authenticator app')}
            loading={busy}
            onPress={() =>
              void run(async () =>
                setStep({ kind: 'setup', setup: await startTwoFactorSetup('totp') }),
              )
            }
          />
          {status.email_available ? (
            <Button
              variant="secondary"
              label={t('Send codes by email')}
              disabled={busy}
              onPress={() =>
                void run(async () =>
                  setStep({ kind: 'setup', setup: await startTwoFactorSetup('email') }),
                )
              }
            />
          ) : null}
        </>
      )}
    </View>
  );
}
