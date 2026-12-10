import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';

import { Button, Chip, makeStyles, Pill, TextField } from '@/components';
import { authErrorMessage, FormMessage } from '@/features/auth';
import {
  FEEDBACK_CATEGORIES,
  fetchMyFeedback,
  MESSAGE_MAX,
  sendFeedback,
  SUBJECT_MAX,
  type FeedbackCategory,
} from '@/features/feedback';
import { useTimeZone } from '@/features/clock/timeZone';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

const statusLabels: Record<string, string> = {
  open: 'Open',
  in_progress: 'In progress',
  answered: 'Answered',
  closed: 'Closed',
};

// Send feedback to the administrators and read their replies (Settings → Feedback).
// Administrators answer from Admin → Feedback; a reply also arrives as a notification.
export default function FeedbackScreen() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useTimeZone();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const mine = useRequest('my-feedback', fetchMyFeedback);

  const [category, setCategory] = useState<FeedbackCategory>('idea');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const subjectError = submitted && !subject.trim() ? t('Add a subject.') : null;
  const messageError =
    submitted && !message.trim() ? t('Write your feedback before sending it.') : null;

  async function submit() {
    setSubmitted(true);
    setError(null);
    setNotice(null);
    if (busy || !subject.trim() || !message.trim()) return;
    setBusy(true);
    try {
      await sendFeedback({ category, subject: subject.trim(), message: message.trim() });
      setSubject('');
      setMessage('');
      setSubmitted(false);
      setNotice(t('Thanks! Your feedback was sent to the administrators.'));
      mine.refresh();
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium', timeZone });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.container,
          { maxWidth: 720, width: '100%', alignSelf: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.card, { gap: theme.spacing.md }]}>
          <Text style={styles.title}>{t('Send feedback')}</Text>
          <Text style={styles.muted}>
            {t('Found a bug or have an idea? Tell us. Earns 20 XP.')}
          </Text>
          <View style={styles.row} accessibilityRole="radiogroup">
            {FEEDBACK_CATEGORIES.map((option) => (
              <Chip
                key={option.value}
                label={`${option.icon} ${t(option.label)}`}
                selected={category === option.value}
                onPress={() => setCategory(option.value)}
                styles={styles}
              />
            ))}
          </View>
          <TextField
            label={t('Subject')}
            value={subject}
            onChangeText={setSubject}
            error={subjectError}
            maxLength={SUBJECT_MAX}
            editable={!busy}
            testID="feedback-subject"
          />
          <TextField
            label={t('Message')}
            value={message}
            onChangeText={setMessage}
            error={messageError}
            multiline
            maxLength={MESSAGE_MAX}
            style={{ minHeight: 120, textAlignVertical: 'top' }}
            editable={!busy}
            testID="feedback-message"
          />
          <Text style={[styles.muted, { textAlign: 'right' }]}>
            {message.length} / {MESSAGE_MAX}
          </Text>
          <FormMessage message={error} />
          <FormMessage tone="success" message={notice} testID="feedback-sent" />
          <Button label={t('Send')} onPress={() => void submit()} loading={busy} />
        </View>

        <Text style={styles.title}>{t('Your feedback')}</Text>
        {mine.loading ? <Text style={styles.muted}>{t('Loading…')}</Text> : null}
        {mine.error && !mine.data ? <Text style={styles.muted}>{mine.error}</Text> : null}
        {mine.data?.length === 0 ? (
          <Text style={styles.muted}>{t('You have not sent any feedback yet.')}</Text>
        ) : null}
        {(mine.data ?? []).map((item) => {
          const category = FEEDBACK_CATEGORIES.find((option) => option.value === item.category);
          return (
            <View key={item.id} style={[styles.card, { gap: theme.spacing.sm }]}>
              <View style={styles.spread}>
                <Text style={[styles.body, { flex: 1, fontWeight: '600' }]}>
                  {category?.icon} {item.subject}
                </Text>
                <Pill
                  label={t(statusLabels[item.status] ?? item.status)}
                  tone={
                    item.status === 'answered'
                      ? 'primary'
                      : item.status === 'open'
                        ? 'warning'
                        : 'neutral'
                  }
                />
              </View>
              <Text style={styles.muted}>{date(item.created_at)}</Text>
              <Text style={styles.body}>{item.message}</Text>
              {item.reply ? (
                <View
                  style={{
                    gap: theme.spacing.xs,
                    padding: theme.spacing.md,
                    borderRadius: theme.radius.md,
                    backgroundColor: theme.colors.primarySoft,
                  }}
                >
                  <Text style={[styles.muted, { fontWeight: '700' }]}>
                    {t('Reply from {name}', { name: item.replied_by ?? t('an administrator') })}
                    {item.replied_at ? ` · ${date(item.replied_at)}` : ''}
                  </Text>
                  <Text style={styles.body}>{item.reply}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
