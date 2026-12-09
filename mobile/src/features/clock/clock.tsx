import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Dropdown, makeStyles, type DropdownOption } from '@/components';
import { useTheme } from '@/theme';

import {
  cityName,
  deviceTimeZone,
  timeZoneChoices,
  useTimeZone,
  utcOffsetLabel,
  type TimeZonePreference,
} from './timeZone';

export * from './timeZone';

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

/** Live date and time in the chosen time zone, with the zone picker, for Settings. */
export function ClockFeature() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const now = useNow();
  const { preference, timeZone, setPreference } = useTimeZone();
  const device = deviceTimeZone();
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

  // Offsets only change at DST switches: rebuild the list once per hour, not every second.
  const hour = Math.floor(now.getTime() / 3_600_000);
  const options = useMemo<DropdownOption<TimeZonePreference>[]>(() => {
    const at = new Date(hour * 3_600_000);
    const auto = {
      value: 'auto',
      label: `📱 ${t('Automatic (device)')} · ${cityName(device)}`,
    };
    const zones = timeZoneChoices(at, preference === 'auto' ? [device] : [device, preference]);
    return [
      auto,
      ...zones.map((zone) => ({
        value: zone,
        label: `${utcOffsetLabel(at, zone)}  ${cityName(zone)}`,
      })),
    ];
  }, [hour, device, preference, t]);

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
      <Text style={styles.label}>{t('Time zone')}</Text>
      <Dropdown
        label={t('Time zone')}
        value={preference}
        options={options}
        onChange={setPreference}
      />
    </>
  );
}
