// Ported from the web theme variables in public/styles/scss/admin.scss
// (body[data-theme="white"], "dark", "glassmorphism", "cyber-retro") and the seasonal
// and gaming palettes in public/styles/scss/_seasonal_themes.scss. "sunsetVibes",
// "liquidGlass" and "rgb" follow body[data-theme="sunsetvibes" | "liquid-glass" | "rgb"].

import { Platform } from 'react-native';

export type ColorScheme = 'light' | 'dark';

export type ThemeColors = {
  /** Page background (--paper). */
  background: string;
  /** Cards and panels (--surface). */
  surface: string;
  /** Main text (--ink). */
  text: string;
  /** Secondary text (--muted). */
  muted: string;
  /** Borders and dividers (--line). */
  border: string;
  /** Primary actions and links (--green). */
  primary: string;
  /** Tinted backgrounds behind primary content (--green-soft). */
  primarySoft: string;
  /** Text on top of `primary`. */
  onPrimary: string;
  /** Destructive actions and errors (--orange). */
  danger: string;
  /** Highlights and warnings (--yellow). */
  warning: string;
};

export const colors: Record<ColorScheme, ThemeColors> = {
  light: {
    background: '#f4f5ef',
    surface: '#fffefa',
    text: '#202823',
    muted: '#747e75',
    border: '#dfe4da',
    primary: '#245f48',
    primarySoft: '#e1ece4',
    onPrimary: '#fffefa',
    danger: '#d76c46',
    warning: '#eab95d',
  },
  dark: {
    background: '#151d1c',
    surface: '#202a28',
    text: '#edf4f0',
    muted: '#a6b4ad',
    border: '#3a4944',
    primary: '#78b89a',
    primarySoft: '#293c34',
    onPrimary: '#151d1c',
    danger: '#f09a75',
    warning: '#e5c46e',
  },
};

export type PaletteName =
  | ColorScheme
  | 'glassmorphism'
  | 'cyberRetro'
  | 'modernGaming'
  | 'sunsetVibes'
  | 'liquidGlass'
  | 'rgb'
  | 'spring'
  | 'summer'
  | 'fall'
  | 'winter'
  | 'halloween'
  | 'easter'
  | 'christmas'
  | 'newYearsEve';

export type Palette = {
  /** Status bar, keyboard and native controls follow this. */
  scheme: ColorScheme;
  colors: ThemeColors;
  /** Translucent cards with a stronger outline (glass-style themes). */
  glass?: boolean;
  /** Monospace "pixel terminal" look for the retro theme. */
  mono?: boolean;
  /** Shown next to the theme name in the picker. */
  emoji?: string;
  /**
   * CSS gradient drawn behind every screen (React Native `backgroundImage`). `background`
   * stays the fallback color where gradients are not drawn.
   */
  gradient?: string;
  /** Soft colored glow around cards (React Native `boxShadow` color). */
  glow?: string;
};

type SeasonalColors = {
  background: string;
  ink: string;
  muted: string;
  line: string;
  panel: string;
  accent: string;
  accent2: string;
  onAccent: string;
  soft: string;
};

/** A palette from _seasonal_themes.scss mapped onto the app's color roles. */
function seasonal(scheme: ColorScheme, c: SeasonalColors, emoji: string): Palette {
  return {
    scheme,
    emoji,
    colors: {
      background: c.background,
      surface: c.panel,
      text: c.ink,
      muted: c.muted,
      border: c.line,
      primary: c.accent,
      primarySoft: c.soft,
      onPrimary: c.onAccent,
      danger: scheme === 'dark' ? '#ff8a7a' : '#c2412d',
      warning: c.accent2,
    },
  };
}

export const palettes: Record<PaletteName, Palette> = {
  light: { scheme: 'light', colors: colors.light },
  dark: { scheme: 'dark', colors: colors.dark },
  glassmorphism: {
    scheme: 'dark',
    glass: true,
    emoji: '🫧',
    colors: {
      background: '#112522',
      surface: 'rgba(33, 63, 57, 0.58)',
      text: '#f0f8f4',
      muted: '#b1c8bf',
      border: 'rgba(193, 225, 211, 0.28)',
      primary: '#8bd0b0',
      primarySoft: 'rgba(71, 128, 103, 0.32)',
      onPrimary: '#112522',
      danger: '#efa27d',
      warning: '#e6c878',
    },
  },
  cyberRetro: {
    scheme: 'dark',
    mono: true,
    emoji: '👾',
    colors: {
      background: '#10151a',
      surface: '#18242a',
      text: '#e6fff5',
      muted: '#9cd5c0',
      border: '#2f6b64',
      primary: '#3dfcd9',
      primarySoft: 'rgba(61, 252, 217, 0.14)',
      onPrimary: '#10151a',
      danger: '#ff4fd8',
      warning: '#ffdf4f',
    },
  },
  modernGaming: {
    scheme: 'dark',
    glass: true,
    emoji: '🎮',
    colors: {
      background: '#080f1d',
      surface: 'rgba(17, 29, 49, 0.9)',
      text: '#e7f2ff',
      muted: '#a7bdd4',
      border: 'rgba(68, 214, 255, 0.24)',
      primary: '#44d6ff',
      primarySoft: 'rgba(68, 214, 255, 0.16)',
      onPrimary: '#07121e',
      danger: '#ff6b8b',
      warning: '#a879ff',
    },
  },
  sunsetVibes: {
    // "Cool Sunset Vibes": a neon coastal sunset, dusk purple fading into hot orange.
    scheme: 'dark',
    glass: true,
    emoji: '🌅',
    gradient: 'linear-gradient(180deg, #1d0b1d 0%, #4e2354 40%, #8e3b5a 75%, #c4533f 100%)',
    glow: 'rgba(255, 122, 89, 0.35)',
    colors: {
      background: '#1d0b1d',
      surface: 'rgba(45, 16, 38, 0.72)',
      text: '#fff3eb',
      muted: '#f6c7b3',
      border: 'rgba(255, 209, 102, 0.3)',
      primary: '#ff6fae',
      primarySoft: 'rgba(255, 111, 174, 0.18)',
      onPrimary: '#2d1026',
      danger: '#ff7a59',
      warning: '#ffd166',
    },
  },
  liquidGlass: {
    scheme: 'dark',
    glass: true,
    emoji: '💧',
    gradient: 'linear-gradient(160deg, #0d192a 0%, #1b3354 45%, #2a4a6e 70%, #0d192a 100%)',
    glow: 'rgba(4, 12, 28, 0.45)',
    colors: {
      background: '#0d192a',
      surface: 'rgba(52, 78, 112, 0.45)',
      text: '#f4f7fc',
      muted: '#c3cfe0',
      border: 'rgba(255, 255, 255, 0.22)',
      primary: '#9fd4ff',
      primarySoft: 'rgba(159, 212, 255, 0.16)',
      onPrimary: '#0d192a',
      danger: '#ffb294',
      warning: '#ffd98a',
    },
  },
  rgb: {
    scheme: 'dark',
    emoji: '🌈',
    gradient: 'linear-gradient(135deg, #1a0710 0%, #07080f 35%, #07080f 65%, #051820 100%)',
    glow: 'rgba(196, 0, 255, 0.3)',
    colors: {
      background: '#07080f',
      surface: '#10121f',
      text: '#f2f4ff',
      muted: '#a9b0d6',
      border: '#2a2e4a',
      primary: '#00d5ff',
      primarySoft: 'rgba(0, 213, 255, 0.14)',
      onPrimary: '#07080f',
      danger: '#ff3366',
      warning: '#ffe600',
    },
  },
  spring: seasonal(
    'light',
    {
      background: '#f5fbf3',
      ink: '#22352a',
      muted: '#5d7766',
      line: '#cfe3cf',
      panel: '#ffffff',
      accent: '#c23f78',
      accent2: '#4f9a5e',
      onAccent: '#ffffff',
      soft: '#f8dfea',
    },
    '🌸',
  ),
  summer: seasonal(
    'light',
    {
      background: '#fff8e7',
      ink: '#2a2618',
      muted: '#786944',
      line: '#f0dcae',
      panel: '#fffdf6',
      accent: '#0b7f91',
      accent2: '#e2730f',
      onAccent: '#ffffff',
      soft: '#d9f0f3',
    },
    '☀️',
  ),
  fall: seasonal(
    'dark',
    {
      background: '#1e130c',
      ink: '#f8ead9',
      muted: '#cdb093',
      line: 'rgba(240, 138, 60, 0.28)',
      panel: '#32201a',
      accent: '#f08a3c',
      accent2: '#d9a521',
      onAccent: '#1e130c',
      soft: 'rgba(240, 138, 60, 0.18)',
    },
    '🍂',
  ),
  winter: seasonal(
    'dark',
    {
      background: '#0d1a2c',
      ink: '#eef6ff',
      muted: '#a8bdd8',
      line: 'rgba(143, 211, 255, 0.25)',
      panel: '#162640',
      accent: '#8fd3ff',
      accent2: '#d6ecff',
      onAccent: '#0d1a2c',
      soft: 'rgba(143, 211, 255, 0.16)',
    },
    '❄️',
  ),
  halloween: seasonal(
    'dark',
    {
      background: '#110a18',
      ink: '#fbeee0',
      muted: '#c3aec6',
      line: 'rgba(255, 123, 28, 0.3)',
      panel: '#201128',
      accent: '#ff7b1c',
      accent2: '#a66ef0',
      onAccent: '#110a18',
      soft: 'rgba(255, 123, 28, 0.18)',
    },
    '🎃',
  ),
  easter: seasonal(
    'light',
    {
      background: '#fbf7ff',
      ink: '#3a2f4b',
      muted: '#776b89',
      line: '#e6dcf5',
      panel: '#ffffff',
      accent: '#7556c9',
      accent2: '#d9658f',
      onAccent: '#ffffff',
      soft: '#ece5fa',
    },
    '🐣',
  ),
  christmas: seasonal(
    'dark',
    {
      background: '#0e1f16',
      ink: '#fdf6ec',
      muted: '#c3d3c6',
      line: 'rgba(244, 211, 94, 0.25)',
      panel: '#142e21',
      accent: '#f25c66',
      accent2: '#f4d35e',
      onAccent: '#0e1f16',
      soft: 'rgba(242, 92, 102, 0.18)',
    },
    '🎄',
  ),
  newYearsEve: seasonal(
    'dark',
    {
      background: '#0b0b1a',
      ink: '#fff8e8',
      muted: '#c9c3d9',
      line: 'rgba(242, 201, 76, 0.28)',
      panel: '#17172e',
      accent: '#f2c94c',
      accent2: '#c084fc',
      onAccent: '#0b0b1a',
      soft: 'rgba(242, 201, 76, 0.16)',
    },
    '🎆',
  ),
};

export const paletteNames = Object.keys(palettes) as PaletteName[];

/** Easter Sunday (anonymous Gregorian algorithm), as in the web's preferences.js. */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/**
 * The palette for a date, same rules as the web: holidays first (the fortnight before
 * Halloween, Holy Week to Easter Monday, 1–26 December, 27 December–1 January),
 * otherwise the northern meteorological season.
 */
export function seasonalPaletteFor(date: Date): PaletteName {
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const month = today.getMonth() + 1;
  const day = today.getDate();
  const daysFromEaster = Math.round(
    (today.getTime() - easterSunday(today.getFullYear()).getTime()) / 86_400_000,
  );
  if ((month === 10 && day >= 17) || (month === 11 && day === 1)) return 'halloween';
  if (month === 12 && day <= 26) return 'christmas';
  if ((month === 12 && day >= 27) || (month === 1 && day === 1)) return 'newYearsEve';
  if (daysFromEaster >= -7 && daysFromEaster <= 1) return 'easter';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'fall';
  return 'winter';
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

// The web uses DM Sans / Fraunces / DM Mono; system fonts until those are bundled.
export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
} as const;

type Typography = {
  [K in keyof typeof typography]: (typeof typography)[K] & { fontFamily?: string };
};

export type Theme = {
  name: PaletteName;
  scheme: ColorScheme;
  colors: ThemeColors;
  /** Translucent surfaces: draw cards with a visible outline. */
  glass: boolean;
  /** Screen background gradient (CSS syntax), when the palette has one. */
  gradient: string | null;
  /** Card glow color, when the palette has one. */
  glow: string | null;
  /** Text size multiplier from the accessibility settings (1 = default). */
  textScale: number;
  /** High-contrast colors are in use. */
  highContrast: boolean;
  /**
   * Skip decorative animations: animations are off, or reduce motion is on (the user's
   * choice, or the system's when set to follow it).
   */
  reduceMotion: boolean;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: Typography;
};

export type TextSize = 'small' | 'default' | 'large' | 'extraLarge';
export type ReduceMotionPreference = 'system' | 'on' | 'off';

/** Settings → Accessibility. */
export type AccessibilityOptions = {
  textSize: TextSize;
  highContrast: boolean;
  boldText: boolean;
  reduceMotion: ReduceMotionPreference;
  /** Off turns every app animation off, whatever the reduce motion choice. */
  animations: boolean;
};

export const defaultAccessibility: AccessibilityOptions = {
  textSize: 'default',
  highContrast: false,
  boldText: false,
  reduceMotion: 'system',
  animations: true,
};

export const textScales: Record<TextSize, number> = {
  small: 0.9,
  default: 1,
  large: 1.15,
  extraLarge: 1.3,
};

const MONO_FONT = Platform.select({ ios: 'Menlo', default: 'monospace' });

const boldWeights = {
  display: '800',
  title: '700',
  body: '600',
  label: '700',
  caption: '600',
} as const;

/** The palette's type scale, resized, in bold and/or monospace as the settings ask. */
function buildTypography(scale: number, bold: boolean, fontFamily?: string): Typography {
  const result = {} as Record<keyof typeof typography, Typography[keyof Typography]>;
  for (const key of Object.keys(typography) as (keyof typeof typography)[]) {
    const base = typography[key];
    result[key] = {
      ...base,
      fontSize: Math.round(base.fontSize * scale),
      lineHeight: Math.round(base.lineHeight * scale),
      ...(bold ? { fontWeight: boldWeights[key] } : null),
      ...(fontFamily ? { fontFamily } : null),
    } as Typography[keyof Typography];
  }
  return result as Typography;
}

/**
 * Black or white pages with pure text and solid outlines; the palette keeps only its accent
 * colors, so the theme stays recognizable.
 */
export function highContrastColors(colors: ThemeColors, scheme: ColorScheme): ThemeColors {
  const dark = scheme === 'dark';
  return {
    ...colors,
    background: dark ? '#000000' : '#ffffff',
    surface: dark ? '#0d0d0d' : '#ffffff',
    text: dark ? '#ffffff' : '#000000',
    muted: dark ? '#e6e6e6' : '#1f1f1f',
    border: dark ? '#ffffff' : '#000000',
    primarySoft: dark ? '#262626' : '#e6e6e6',
  };
}

/**
 * Build a theme from a palette name ('light' and 'dark' are palettes too) and the
 * accessibility settings. `systemReduceMotion` is the device setting, for "system".
 */
export function buildTheme(
  name: PaletteName,
  accessibility: AccessibilityOptions = defaultAccessibility,
  systemReduceMotion = false,
): Theme {
  const palette = palettes[name];
  const { highContrast, boldText, textSize } = accessibility;
  const textScale = textScales[textSize];
  return {
    name,
    scheme: palette.scheme,
    colors: highContrast ? highContrastColors(palette.colors, palette.scheme) : palette.colors,
    // High contrast draws solid outlines and drops the decorative gradient and glow.
    glass: highContrast || !!palette.glass,
    gradient: highContrast ? null : (palette.gradient ?? null),
    glow: highContrast ? null : (palette.glow ?? null),
    textScale,
    highContrast,
    reduceMotion:
      !accessibility.animations ||
      (accessibility.reduceMotion === 'system'
        ? systemReduceMotion
        : accessibility.reduceMotion === 'on'),
    spacing,
    radius,
    typography:
      textScale === 1 && !boldText && !palette.mono
        ? typography
        : buildTypography(textScale, boldText, palette.mono ? MONO_FONT : undefined),
  };
}
