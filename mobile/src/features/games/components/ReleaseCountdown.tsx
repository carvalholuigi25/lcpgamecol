import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/features/progress';
import { useTheme, type Theme } from '@/theme';

import { countdown, isReleased, releaseTimeOf, storeLinksOf, type StoreLink } from '../release';
import type { Game } from '../services';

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

/** Current time, ticking every second until `until` has passed (then it stops). */
function useNowUntil(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  const running = until !== null && now < until;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/**
 * Release countdown for upcoming games (days, hours, minutes, seconds and how much of the
 * final year has gone by). When it reaches zero it turns into "Out now!" with a "Buy now"
 * button for every official store link. Released games without a date just get the buttons.
 */
export function ReleaseCountdown({ game }: { game: Game }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const releaseTime = releaseTimeOf(game);
  const now = useNowUntil(releaseTime);
  const stores = storeLinksOf(game);
  const released = isReleased(game, now);
  const locale = localeByLanguage[i18n.language] ?? i18n.language;

  // No date: nothing to count down; show where to buy once it's out.
  if (releaseTime === null) {
    if (!released || !stores.length) return null;
    return (
      <View style={styles.card}>
        <Text style={styles.heading}>{t('Where to buy')}</Text>
        <StoreButtons stores={stores} styles={styles} />
      </View>
    );
  }

  const left = countdown(releaseTime, now);
  let date: string;
  try {
    date = new Date(releaseTime).toLocaleDateString(locale, { dateStyle: 'full', timeZone: 'UTC' });
  } catch {
    date = game.release_date ?? '';
  }
  const units: [number, string, string][] = [
    [left.days, t('Days'), left.days.toLocaleString(locale)],
    [left.hours, t('Hours'), String(left.hours).padStart(2, '0')],
    [left.minutes, t('Minutes'), String(left.minutes).padStart(2, '0')],
    [left.seconds, t('Seconds'), String(left.seconds).padStart(2, '0')],
  ];

  return (
    <View style={[styles.card, released && styles.cardReleased]} testID="release-countdown">
      <View style={styles.spread}>
        <Text style={styles.heading} accessibilityRole="header">
          {released ? `🎉 ${t('Out now!')}` : `⏳ ${t('Coming soon')}`}
        </Text>
      </View>
      <Text style={styles.muted}>{date}</Text>

      {released ? (
        <>
          <Text style={styles.body}>{t('The game is out now.')}</Text>
          {stores.length ? (
            <StoreButtons stores={stores} styles={styles} />
          ) : (
            <Text style={styles.muted}>{t('No store links yet.')}</Text>
          )}
        </>
      ) : (
        <>
          {/* One summary for screen readers instead of four numbers changing every second. */}
          <View
            style={styles.units}
            accessible
            accessibilityLabel={t('{days} days, {hours} hours and {minutes} minutes to go', {
              days: left.days,
              hours: left.hours,
              minutes: left.minutes,
            })}
          >
            {units.map(([, label, value]) => (
              <View key={label} style={styles.unit}>
                <Text style={styles.unitValue}>{value}</Text>
                <Text style={styles.unitLabel}>{label}</Text>
              </View>
            ))}
          </View>
          <ProgressBar value={left.percent} height={8} />
          <Text style={styles.muted}>
            {left.percent === 0
              ? t('More than a year to go.')
              : t('{percent}% of the final year before launch', { percent: left.percent })}
          </Text>
          {stores.length ? (
            <Text style={styles.muted}>{t('Store links appear here on release day.')}</Text>
          ) : null}
        </>
      )}
    </View>
  );
}

function StoreButtons({
  stores,
  styles,
}: {
  stores: StoreLink[];
  styles: ReturnType<typeof makeStyles>;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.stores}>
      {stores.map((store) => (
        <Pressable
          key={store.url}
          accessibilityRole="link"
          accessibilityLabel={t('Buy now on {store}', { store: store.name })}
          accessibilityHint={store.url}
          onPress={() => void Linking.openURL(store.url).catch(() => undefined)}
          style={({ pressed }) => [styles.buy, pressed && styles.pressed]}
          testID={`buy-${store.name}`}
        >
          <Text style={styles.buyIcon}>{store.icon}</Text>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.buyText}>{t('Buy now')}</Text>
            <Text style={styles.buyStore} numberOfLines={1}>
              {store.name}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function makeStyles({ colors, spacing, radius, typography, glass }: Theme) {
  return StyleSheet.create({
    card: {
      gap: spacing.sm,
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: glass ? 1 : StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    cardReleased: { borderColor: colors.primary, borderWidth: 1 },
    spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heading: { ...typography.title, color: colors.text },
    body: { ...typography.body, color: colors.text },
    muted: { ...typography.caption, color: colors.muted },
    units: { flexDirection: 'row', gap: spacing.sm },
    unit: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.primarySoft,
    },
    unitValue: {
      ...typography.title,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    unitLabel: { ...typography.caption, color: colors.muted },
    stores: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    buy: {
      flexGrow: 1,
      minWidth: 150,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
    },
    pressed: { opacity: 0.85 },
    buyIcon: { fontSize: 20 },
    buyText: { ...typography.body, fontWeight: '700', color: colors.onPrimary },
    buyStore: { ...typography.caption, color: colors.onPrimary },
  });
}
