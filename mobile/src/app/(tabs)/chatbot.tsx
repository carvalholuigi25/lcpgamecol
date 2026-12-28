import type { ComponentRef } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, makeStyles } from '@/components';
import { sendChatbotCommand } from '@/features/chatbot/services';
import { fetchMyAvatar } from '@/features/users';
import { useRequest } from '@/hooks/useRequest';
import { useTheme } from '@/theme';

const commands = [
  'help',
  'time',
  'date',
  'hello',
  'intro',
  'initmsg',
  'gameslist',
  'gamesrelease',
  'collection',
  'rank',
  'xp',
  'myfavoritegames',
  'gameswishlist',
  'searchgames',
] as const;

type Message = { role: 'helper' | 'you'; text: string };

export default function ChatbotScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const transcriptRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { data: userAvatar, error: avatarError } = useRequest<string | null>(
    'chatbot-user-avatar',
    (signal) => fetchMyAvatar(signal),
  );
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'helper', text: t('Hi! Type help to see what I can do.') },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    transcriptRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  async function send(message = input) {
    const command = message.trim();
    if (!command || busy) return;
    setInput('');
    setError(null);
    setMessages((current) => [...current, { role: 'you', text: command }]);
    setBusy(true);
    try {
      const response = await sendChatbotCommand(command);
      setMessages((current) => [...current, { role: 'helper', text: response.reply }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('The request failed.'));
    } finally {
      setBusy(false);
    }
  }

  function chooseCommand(command: (typeof commands)[number]) {
    if (command === 'searchgames') {
      setInput('searchgames ');
      inputRef.current?.focus();
      return;
    }
    void send(command);
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.container,
            { maxWidth: 760, width: '100%', alignSelf: 'center' },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: theme.spacing.sm }}>
            <Text style={styles.heading}>{t('Chatbot')}</Text>
            <Text style={styles.muted}>
              {t('A command-based helper for your game library. No AI or external services.')}
            </Text>
          </View>

          <View style={[styles.card, { gap: theme.spacing.md }]}>
            <Text style={[styles.label, { marginTop: 0 }]}>{t('Available commands')}</Text>
            <View style={styles.row}>
              {commands.map((command) => (
                <Pressable
                  key={command}
                  accessibilityRole="button"
                  accessibilityLabel={command === 'searchgames' ? t('Search games') : command}
                  disabled={busy}
                  onPress={() => chooseCommand(command)}
                  style={({ pressed }) => [
                    styles.chip,
                    pressed && { opacity: 0.75 },
                    busy && { opacity: 0.5 },
                  ]}
                >
                  <Text style={styles.chipText}>{command}</Text>
                </Pressable>
              ))}
            </View>
            <ScrollView
              ref={transcriptRef}
              style={{
                maxHeight: 380,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.md,
                padding: theme.spacing.md,
              }}
              contentContainerStyle={{ gap: theme.spacing.sm }}
              keyboardShouldPersistTaps="handled"
            >
              {messages.map((message, index) => (
                <View
                  key={`${index}-${message.role}`}
                  style={{
                    width: '100%',
                    flexDirection: message.role === 'you' ? 'row-reverse' : 'row',
                    justifyContent: 'flex-start',
                    alignItems: 'flex-end',
                    gap: theme.spacing.xs,
                  }}
                >
                  <Avatar
                    uri={message.role === 'you' ? userAvatar : require('@assets/logo.png')}
                    label={t(message.role === 'you' ? 'You' : 'Helper')
                      .slice(0, 1)
                      .toUpperCase()}
                    size={36}
                    ring
                    accessibilityLabel={t(message.role === 'you' ? 'You' : 'Helper')}
                  />
                  <View
                    style={{
                      flexShrink: 1,
                      maxWidth: '90%',
                      padding: theme.spacing.sm,
                      borderRadius: theme.radius.md,
                      backgroundColor:
                        message.role === 'you' ? theme.colors.primary : theme.colors.surface,
                    }}
                  >
                    <Text style={styles.muted}>{t(message.role === 'you' ? 'You' : 'Helper')}</Text>
                    <Text
                      style={[
                        styles.body,
                        {
                          color:
                            message.role === 'you' ? theme.colors.onPrimary : theme.colors.text,
                        },
                      ]}
                    >
                      {message.text}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            {avatarError ? <Text style={styles.danger}>{avatarError}</Text> : null}
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              placeholder={t('Try: searchgames Celeste')}
              placeholderTextColor={theme.colors.muted}
              accessibilityLabel={t('Enter a command')}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              maxLength={256}
              returnKeyType="send"
              onSubmitEditing={() => void send()}
              style={[
                styles.body,
                {
                  minHeight: 48,
                  paddingHorizontal: theme.spacing.md,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.md,
                  backgroundColor: theme.colors.surface,
                },
              ]}
              testID="chatbot-input"
            />
            {error ? <Text style={styles.danger}>{error}</Text> : null}
            <Button
              label={t('Send')}
              onPress={() => void send()}
              loading={busy}
              disabled={!input.trim()}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
