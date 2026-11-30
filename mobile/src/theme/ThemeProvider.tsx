import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { readPreference, writePreference } from '@/storage/preferences';

import {
  buildTheme,
  palettes,
  seasonalPaletteFor,
  type ColorScheme,
  type PaletteName,
  type Theme,
} from './tokens';

/**
 * "system" follows the device light/dark setting (the web's "auto"), "seasonal" picks a
 * holiday or season palette by date, anything else is a fixed palette.
 */
export type ThemePreference = 'system' | 'seasonal' | PaletteName;

type ThemeContextValue = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function isThemePreference(value: string | null | undefined): value is ThemePreference {
  return value === 'system' || value === 'seasonal' || (!!value && Object.hasOwn(palettes, value));
}

export function resolveScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): ColorScheme {
  if (preference === 'system') return system === 'dark' ? 'dark' : 'light';
  return palettes[resolvePalette(preference, system)].scheme;
}

export function resolvePalette(
  preference: ThemePreference,
  system: string | null | undefined,
  now: Date = new Date(),
): PaletteName {
  if (preference === 'system') return system === 'dark' ? 'dark' : 'light';
  if (preference === 'seasonal') return seasonalPaletteFor(now);
  return preference;
}

/** Re-renders once at local midnight so the seasonal palette follows the date. */
function useMidnightRerender(): void {
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(
      () => setDay(new Date().toDateString()),
      tomorrow.getTime() - now.getTime(),
    );
    return () => clearTimeout(timer);
  }, [day]);
}

export function ThemeProvider({
  children,
  initialPreference,
}: {
  children: ReactNode;
  /** Overrides the saved preference (tests). */
  initialPreference?: ThemePreference;
}) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    if (initialPreference) return initialPreference;
    const saved = readPreference('theme');
    return isThemePreference(saved) ? saved : 'system';
  });
  useMidnightRerender();

  const palette = resolvePalette(preference, system);
  const scheme = palettes[palette].scheme;

  // Native UI (tab bar, alerts, keyboards) follows the app-level appearance, not our
  // context, so mirror the scheme there. 'auto' removes the override.
  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : scheme);
  }, [preference, scheme]);

  const value = useMemo(
    () => ({
      theme: buildTheme(palette),
      preference,
      setPreference: (next: ThemePreference) => {
        setPreferenceState(next);
        writePreference('theme', next);
      },
    }),
    [palette, preference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeSettings(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeSettings must be used inside <ThemeProvider>');
  return context;
}

export function useTheme(): Theme {
  return useThemeSettings().theme;
}
