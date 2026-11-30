import { getCalendars } from 'expo-localization';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { makeStyles } from '@/components';
import { useTheme } from '@/theme';

// Same locales the web clock uses (public/scripts preferences.js).
const localeByLanguage: Record<string, string> = {
  en: 'en-GB',
  pt: 'pt-PT',
  de: 'de-DE',
  fr: 'fr-FR',
  it: 'it-IT',
  es: 'es-ES',
  ja: 'ja-JP',
  hu: 'hu-HU',
};

/** Device time zone: expo-localization on native (null on web), else Intl. */
export function deviceTimeZone(): string {
  try {
    const zone = getCalendars()[0]?.timeZone;
    if (zone) return zone;
  } catch {
    // fall through
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** "UTC+01:00" for the given moment in the given zone. */
export function utcOffsetLabel(date: Date, timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value;
    if (part)
      return part.replace('GMT', 'UTC') === 'UTC' ? 'UTC+00:00' : part.replace('GMT', 'UTC');
  } catch {
    // Older Intl without longOffset: compute it from the device offset.
  }
  const minutes = -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Tick on the second boundary so the seconds don't drift.
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(
      () => {
        setNow(new Date());
        interval = setInterval(() => setNow(new Date()), 1000);
      },
      1000 - (Date.now() % 1000),
    );
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, []);
  return now;
}

/** Live date and time with the device time zone, for Settings. */
export function ClockFeature() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const now = useNow();
  const timeZone = deviceTimeZone();
  const locale = localeByLanguage[i18n.language] ?? i18n.language;

  let date: string;
  let time: string;
  try {
    date = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone }).format(now);
    time = new Intl.DateTimeFormat(locale, { timeStyle: 'medium', timeZone }).format(now);
  } catch {
    date = now.toDateString();
    time = now.toLocaleTimeString();
  }

  return (
    <>
      <Text style={styles.label}>{t('Date and time')}</Text>
      <View
        style={[styles.card, { gap: theme.spacing.xs }]}
        accessible
        accessibilityLabel={`${date}, ${time}, ${timeZone}`}
      >
        <Text style={[styles.title, { fontVariant: ['tabular-nums'] }]}>{time}</Text>
        <Text style={styles.body}>{date}</Text>
        <Text style={styles.muted}>
          🌐 {timeZone.replace(/_/g, ' ')} · {utcOffsetLabel(now, timeZone)}
        </Text>
      </View>
    </>
  );
}
