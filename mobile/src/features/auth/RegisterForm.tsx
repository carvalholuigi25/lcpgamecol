import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { register, useSession, type Gender } from '@/auth';
import {
  ageOn,
  Button,
  DateField,
  Dropdown,
  emptyDate,
  TextField,
  toIsoDate,
  type DateParts,
} from '@/components';
import { useTheme } from '@/theme';

import { authErrorMessage } from './authErrorMessage';
import { FormMessage } from './FormMessage';
import { PasswordField } from './PasswordField';

// Same rule as USERNAME_PATTERN in backend/auth/users.py. The password policy (length,
// common passwords, …) is configurable on the server, so its message is shown as-is.
const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/;
// A sanity check only; the server validates the address properly.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Same default as MIN_REGISTRATION_AGE in main.py.
export const MIN_AGE = 13;

const genderOptions: { value: Gender | ''; label: string }[] = [
  { value: '', label: 'Select…' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

/** POST /auth/register, then sign in with the new account. */
export function RegisterForm({ onNeedsSignIn }: { onNeedsSignIn: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signIn } = useSession();
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [birth, setBirth] = useState<DateParts>(emptyDate);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = username.trim();
  const usernameError = !submitted
    ? null
    : !name
      ? t('Choose a username.')
      : !USERNAME_PATTERN.test(name)
        ? t(
            'Use 3 to 32 letters, numbers, dots, hyphens or underscores, starting with a letter or number.',
          )
        : null;
  const address = email.trim();
  const emailError = !submitted
    ? null
    : !address
      ? t('Enter your email address.')
      : !EMAIL_PATTERN.test(address)
        ? t('Enter a valid email address.')
        : null;
  const genderError = submitted && !gender ? t('Choose an option.') : null;
  const birthDate = toIsoDate(birth);
  const birthError = !submitted
    ? null
    : !birthDate
      ? t('Enter your date of birth.')
      : ageOn(birthDate) < MIN_AGE
        ? t('You must be at least {age} years old to register.', { age: MIN_AGE })
        : ageOn(birthDate) > 120
          ? t('Enter a valid date of birth.')
          : null;
  const passwordError = submitted && !password ? t('Choose a password.') : null;
  const confirmError =
    submitted && password && confirm !== password ? t('The passwords do not match.') : null;

  async function submit() {
    setSubmitted(true);
    setError(null);
    const detailsOk =
      EMAIL_PATTERN.test(address) &&
      !!gender &&
      !!birthDate &&
      ageOn(birthDate) >= MIN_AGE &&
      ageOn(birthDate) <= 120;
    if (busy || !USERNAME_PATTERN.test(name) || !detailsOk || !password || confirm !== password)
      return;
    setBusy(true);
    try {
      await register({
        username: name,
        password,
        email: address,
        gender: gender as Gender,
        birthDate: birthDate!,
      });
    } catch (err) {
      setError(authErrorMessage(err, t));
      setBusy(false);
      return;
    }
    try {
      // New accounts have no two-factor sign-in; the route guards then move on to /home.
      const result = await signIn(name, password);
      if (result.kind === 'twoFactor') onNeedsSignIn();
    } catch {
      // The account exists; let the user sign in by hand.
      onNeedsSignIn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      <TextField
        label={t('Username')}
        value={username}
        onChangeText={setUsername}
        error={usernameError}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
        editable={!busy}
        maxLength={32}
        testID="register-username"
      />
      <TextField
        ref={emailRef}
        label={t('Email address')}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
        maxLength={254}
        testID="register-email"
      />
      <View style={{ gap: theme.spacing.xs }}>
        <Text style={{ ...theme.typography.label, color: theme.colors.text }}>{t('Gender')}</Text>
        <Dropdown
          label={t('Gender')}
          value={gender}
          options={genderOptions.map((option) => ({ ...option, label: t(option.label) }))}
          onChange={setGender}
        />
        {genderError ? (
          <Text style={{ ...theme.typography.caption, color: theme.colors.danger }}>
            {genderError}
          </Text>
        ) : null}
      </View>
      <DateField label={t('Date of birth')} value={birth} onChange={setBirth} error={birthError} />
      <PasswordField
        ref={passwordRef}
        label={t('Password')}
        value={password}
        onChangeText={setPassword}
        error={passwordError}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
        editable={!busy}
        maxLength={128}
        testID="register-password"
      />
      <PasswordField
        ref={confirmRef}
        label={t('Confirm password')}
        value={confirm}
        onChangeText={setConfirm}
        error={confirmError}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!busy}
        maxLength={128}
        testID="register-confirm"
      />
      <FormMessage message={error} testID="register-error" />
      <Button label={t('Create account')} onPress={() => void submit()} loading={busy} />
    </View>
  );
}
