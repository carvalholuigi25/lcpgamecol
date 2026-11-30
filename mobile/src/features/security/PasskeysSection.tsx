import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, View } from 'react-native';

import { PasskeyCancelledError, passkeysSupported } from '@/auth';
import { Button, makeStyles, TextField } from '@/components';
import { ActionButton, confirmAction } from '@/features/admin';
import { authErrorMessage, FormMessage } from '@/features/auth';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

import { addPasskey, defaultPasskeyName, fetchPasskeys, removePasskey } from './services';

/** List, add and remove passkeys; a passkey then signs in without a password. */
export function PasskeysSection() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const list = useRequest('passkeys', fetchPasskeys);
  const supported = passkeysSupported();

  const [name, setName] = useState(() => defaultPasskeyName(Platform.OS));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

  async function add() {
    setBusy('add');
    setError(null);
    setNotice(null);
    try {
      const passkey = await addPasskey(name);
      setNotice(t('“{name}” was added. You can now sign in with it.', { name: passkey.name }));
      list.refresh();
    } catch (err) {
      if (!(err instanceof PasskeyCancelledError)) setError(authErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string, label: string) {
    const ok = await confirmAction({
      title: t('Remove “{name}”?', { name: label }),
      message: t('You will not be able to sign in with this passkey any more.'),
      confirmLabel: t('Remove'),
      cancelLabel: t('Cancel'),
      destructive: true,
    });
    if (!ok) return;
    setBusy(id);
    setError(null);
    try {
      await removePasskey(id);
      list.refresh();
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  const items = list.data?.items ?? [];

  return (
    <View style={[styles.card, { gap: theme.spacing.md }]}>
      <Text style={styles.title}>{t('Passkeys')}</Text>
      <Text style={styles.muted}>
        {t('Sign in with your fingerprint, face or screen lock instead of a password.')}
      </Text>

      {list.loading ? <Text style={styles.muted}>{t('Loading…')}</Text> : null}
      {items.map((passkey) => (
        <View key={passkey.id} style={styles.spread}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.body}>🔑 {passkey.name}</Text>
            <Text style={styles.muted}>
              {t('Added {date}', { date: date(passkey.created_at) })}
              {passkey.last_used_at
                ? ` · ${t('Last used {date}', { date: date(passkey.last_used_at) })}`
                : ''}
            </Text>
          </View>
          <ActionButton
            label={t('Remove')}
            tone="danger"
            disabled={busy !== null}
            onPress={() => void remove(passkey.id, passkey.name)}
          />
        </View>
      ))}
      {list.data && items.length === 0 ? (
        <Text style={styles.muted}>{t('No passkeys yet.')}</Text>
      ) : null}

      {supported ? (
        <>
          <TextField
            label={t('Name for the new passkey')}
            value={name}
            onChangeText={setName}
            maxLength={64}
            editable={busy === null}
          />
          <Button
            label={t('Add a passkey')}
            loading={busy === 'add'}
            disabled={busy !== null}
            onPress={() => void add()}
          />
        </>
      ) : (
        <Text style={styles.muted}>
          {t(
            'This device or app build cannot create passkeys. Use a development build of the app, or a browser that supports passkeys.',
          )}
        </Text>
      )}
      <FormMessage message={error} />
      <FormMessage tone="success" message={notice} />
    </View>
  );
}
