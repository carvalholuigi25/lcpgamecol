import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

import { Dropdown } from './Dropdown';

/** Year, month (1–12) and day as picked; any part may still be empty. */
export type DateParts = { year: string; month: string; day: string };

export const emptyDate: DateParts = { year: '', month: '', day: '' };

/** "YYYY-MM-DD" when all three parts form a real calendar date, else null. */
export function toIsoDate({ year, month, day }: DateParts): string | null {
  if (!year || !month || !day) return null;
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null; // e.g. 31 February
  }
  return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Whole years between an ISO date and `today`. */
export function ageOn(isoDate: string, today: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const beforeBirthday =
    today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  return today.getFullYear() - y - (beforeBirthday ? 1 : 0);
}

type DateFieldProps = {
  label: string;
  value: DateParts;
  onChange: (value: DateParts) => void;
  error?: string | null;
  /** Newest year offered (defaults to this year). */
  maxYear?: number;
  /** How many years back to offer. */
  years?: number;
};

/**
 * Date picker made of three dropdowns (day, month, year). Works the same on iOS, Android
 * and the web without a native date-picker module.
 */
export function DateField({ label, value, onChange, error, maxYear, years = 110 }: DateFieldProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const newest = maxYear ?? new Date().getFullYear();

  const monthName = (month: number) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, { month: 'long', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2000, month - 1, 1)),
      );
    } catch {
      return String(month);
    }
  };

  const daysInMonth =
    value.year && value.month ? new Date(Number(value.year), Number(value.month), 0).getDate() : 31;

  const placeholder = (text: string) => ({ value: '', label: text });
  const days = [
    placeholder(t('Day')),
    ...Array.from({ length: daysInMonth }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    })),
  ];
  const months = [
    placeholder(t('Month')),
    ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1) })),
  ];
  const yearOptions = [
    placeholder(t('Year')),
    ...Array.from({ length: years }, (_, i) => {
      const year = String(newest - i);
      return { value: year, label: year };
    }),
  ];

  // Picking a shorter month keeps the day valid (31 → 30, 29 → 28, ...).
  function update(next: Partial<DateParts>) {
    const merged = { ...value, ...next };
    if (merged.year && merged.month && merged.day) {
      const max = new Date(Number(merged.year), Number(merged.month), 0).getDate();
      if (Number(merged.day) > max) merged.day = String(max);
    }
    onChange(merged);
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <View style={styles.day}>
          <Dropdown
            label={`${label}: ${t('Day')}`}
            value={value.day}
            options={days}
            onChange={(day) => update({ day })}
          />
        </View>
        <View style={styles.month}>
          <Dropdown
            label={`${label}: ${t('Month')}`}
            value={value.month}
            options={months}
            onChange={(month) => update({ month })}
          />
        </View>
        <View style={styles.year}>
          <Dropdown
            label={`${label}: ${t('Year')}`}
            value={value.year}
            options={yearOptions}
            onChange={(year) => update({ year })}
          />
        </View>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function makeStyles({ colors, spacing, typography }: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    field: { gap: spacing.xs },
    label: { ...typography.label, color: colors.text },
    row: { flexDirection: 'row', gap: spacing.sm },
    day: { flex: 2 },
    month: { flex: 4 },
    year: { flex: 3 },
    error: { ...typography.caption, color: colors.danger },
  });
}
