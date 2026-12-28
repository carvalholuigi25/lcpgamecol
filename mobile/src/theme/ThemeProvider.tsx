import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';

import { readPreference, writePreference } from '@/storage/preferences';

import {
  buildTheme,
  defaultAccessibility,
  palettes,
  textScales,
  type AccessibilityOptions,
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
  accessibility: AccessibilityOptions;
  /** Changes some accessibility options and keeps the rest. */
  setAccessibility: (changes: Partial<AccessibilityOptions>) => void;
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

/** Saved accessibility options; unknown or damaged values fall back to the defaults. */
export function parseAccessibility(saved: string | null | undefined): AccessibilityOptions {
  let value: Partial<Record<keyof AccessibilityOptions, unknown>> = {};
  try {
    const parsed: unknown = saved ? JSON.parse(saved) : {};
    if (parsed && typeof parsed === 'object') value = parsed;
  } catch {
    // keep the defaults
  }
  return {
    textSize:
      typeof value.textSize === 'string' && Object.hasOwn(textScales, value.textSize)
        ? (value.textSize as AccessibilityOptions['textSize'])
        : defaultAccessibility.textSize,
    highContrast: value.highContrast === true,
    boldText: value.boldText === true,
    reduceMotion:
      value.reduceMotion === 'on' || value.reduceMotion === 'off'
        ? value.reduceMotion
        : defaultAccessibility.reduceMotion,
    animations: value.animations !== false,
  };
}

/** The device's "reduce motion" setting, kept up to date. */
function useSystemReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => active && setEnabled(value))
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setEnabled);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);
  return enabled;
}

const reanimatedMode = {
  system: ReduceMotion.System,
  on: ReduceMotion.Always,
  off: ReduceMotion.Never,
} as const;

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
  initialAccessibility,
}: {
  children: ReactNode;
  /** Overrides the saved preference (tests). */
  initialPreference?: ThemePreference;
  /** Overrides the saved accessibility options (tests). */
  initialAccessibility?: Partial<AccessibilityOptions>;
}) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    if (initialPreference) return initialPreference;
    const saved = readPreference('theme');
    return isThemePreference(saved) ? saved : 'system';
  });
  const [accessibility, setAccessibilityState] = useState<AccessibilityOptions>(() =>
    initialAccessibility
      ? { ...defaultAccessibility, ...initialAccessibility }
      : parseAccessibility(readPreference('accessibility')),
  );
  const systemReduceMotion = useSystemReduceMotion();
  useMidnightRerender();

  const palette = resolvePalette(preference, system);
  const scheme = palettes[palette].scheme;

  // Native UI (tab bar, alerts, keyboards) follows the app-level appearance, not our
  // context, so mirror the scheme there. 'auto' removes the override.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(preference === 'system' ? 'auto' : scheme);
  }, [preference, scheme]);

  const value = useMemo(
    () => ({
      theme: buildTheme(palette, accessibility, systemReduceMotion),
      preference,
      setPreference: (next: ThemePreference) => {
        setPreferenceState(next);
        writePreference('theme', next);
      },
      accessibility,
      setAccessibility: (changes: Partial<AccessibilityOptions>) => {
        setAccessibilityState((current) => {
          const next = { ...current, ...changes };
          writePreference('accessibility', JSON.stringify(next));
          return next;
        });
      },
    }),
    [palette, preference, accessibility, systemReduceMotion],
  );
  return (
    <ThemeContext.Provider value={value}>
      {/* Reanimated animations (springs, layout transitions) follow the same choice. */}
      <ReducedMotionConfig
        mode={
          accessibility.animations
            ? reanimatedMode[accessibility.reduceMotion]
            : ReduceMotion.Always
        }
      />
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeSettings(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeSettings must be used inside <ThemeProvider>');
  return context;
}

/** The theme, or null outside <ThemeProvider> (for components that work without one). */
export function useOptionalTheme(): Theme | null {
  return useContext(ThemeContext)?.theme ?? null;
}

export function useTheme(): Theme {
  return useThemeSettings().theme;
}
