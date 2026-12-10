import { getCalendars } from 'expo-localization';
import { useSyncExternalStore } from 'react';

import { readPreference, writePreference } from '@/storage/preferences';

/** "auto" follows the device; anything else is an IANA zone such as "Europe/Lisbon". */
export type TimeZonePreference = 'auto' | (string & {});

/** Zones offered in Settings, besides the device zone and the saved choice. */
export const commonTimeZones = [
  'UTC',
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/Mexico_City',
  'America/New_York',
  'America/Toronto',
  'America/Bogota',
  'America/Halifax',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Atlantic/Azores',
  'Atlantic/Madeira',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Amsterdam',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Budapest',
  'Europe/Warsaw',
  'Europe/Athens',
  'Europe/Helsinki',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Africa/Lagos',
  'Africa/Luanda',
  'Africa/Cairo',
  'Africa/Maputo',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Macau',
  'Asia/Singapore',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Sydney',
  'Pacific/Auckland',
] as const;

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

/** True when this JS engine knows the zone (Intl throws a RangeError otherwise). */
export function isValidTimeZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function isTimeZonePreference(
  value: string | null | undefined,
): value is TimeZonePreference {
  return value === 'auto' || isValidTimeZone(value);
}

/** The zone a preference stands for. */
export function resolveTimeZone(
  preference: TimeZonePreference,
  device: string = deviceTimeZone(),
): string {
  return preference === 'auto' ? device : preference;
}

/**
 * Minutes `timeZone` is ahead of UTC at `date`, from the wall-clock time Intl shows there.
 * Only needs the `timeZone` option (no `longOffset`, which Hermes may lack), and unlike
 * `Date#getTimezoneOffset` it follows the given zone, not the one the JS engine started in.
 */
export function zoneOffsetMinutes(date: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((part) => part.type === type)?.value);
    // Some engines print midnight as 24 even with h23.
    const hour = get('hour') % 24;
    const wallClock = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      hour,
      get('minute'),
      get('second'),
    );
    if (Number.isNaN(wallClock)) return null;
    const exact = Math.floor(date.getTime() / 1000) * 1000;
    return Math.round((wallClock - exact) / 60_000);
  } catch {
    return null; // unknown zone or no Intl time zone support
  }
}

/** "UTC+01:00" for the given moment in the given zone. */
export function utcOffsetLabel(date: Date, timeZone: string): string {
  // Last resort: the engine's own offset, which matches the device zone at app start.
  const minutes = zoneOffsetMinutes(date, timeZone) ?? -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function cityName(zone: string): string {
  return (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
}

/**
 * Zones for the picker: the common ones plus `extra` (device zone, saved choice), without
 * duplicates or zones this engine doesn't know, west to east and then by name.
 */
export function timeZoneChoices(date: Date, extra: string[] = []): string[] {
  const zones = [...new Set([...commonTimeZones, ...extra])].filter(isValidTimeZone);
  const offsets = new Map(zones.map((zone) => [zone, zoneOffsetMinutes(date, zone) ?? 0]));
  return zones.sort(
    (a, b) =>
      (offsets.get(a) ?? 0) - (offsets.get(b) ?? 0) || cityName(a).localeCompare(cityName(b)),
  );
}

// The chosen zone is app-wide state: a tiny store so any screen can format times with it.
let current: TimeZonePreference | null = null;
const listeners = new Set<() => void>();

export function getTimeZonePreference(): TimeZonePreference {
  if (current === null) {
    const saved = readPreference('timeZone');
    current = isTimeZonePreference(saved) ? saved : 'auto';
  }
  return current;
}

export function setTimeZonePreference(next: TimeZonePreference): void {
  if (!isTimeZonePreference(next) || next === getTimeZonePreference()) return;
  current = next;
  writePreference('timeZone', next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The saved preference and the zone it resolves to; re-renders when it changes. */
export function useTimeZone(): {
  preference: TimeZonePreference;
  timeZone: string;
  setPreference: (next: TimeZonePreference) => void;
} {
  const preference = useSyncExternalStore(subscribe, getTimeZonePreference, getTimeZonePreference);
  return {
    preference,
    timeZone: resolveTimeZone(preference),
    setPreference: setTimeZonePreference,
  };
}
