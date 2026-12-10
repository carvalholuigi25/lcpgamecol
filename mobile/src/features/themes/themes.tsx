import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Dropdown, makeStyles, type DropdownOption } from '@/components';
import {
  palettes,
  seasonalPaletteFor,
  useTheme,
  useThemeSettings,
  type PaletteName,
  type ThemePreference,
} from '@/theme';

/** Display names, grouped like the web theme menu. Keys are English UI text (i18n keys). */
const paletteLabels: Record<PaletteName, string> = {
  light: 'White',
  dark: 'Dark',
  glassmorphism: 'Glassmorphism',
  cyberRetro: 'Cyber Retro',
  modernGaming: 'Modern Gaming',
  sunsetVibes: 'Cool Sunset Vibes',
  liquidGlass: 'Liquid Glass',
  rgb: 'RGB',
  spring: 'Spring',
  summer: 'Summer',
  fall: 'Fall',
  winter: 'Winter',
  halloween: 'Halloween',
  easter: 'Easter',
  christmas: 'Christmas',
  newYearsEve: "New Year's Eve",
};

const groups: { preference: ThemePreference; label?: string; emoji?: string }[] = [
  { preference: 'system', label: 'Auto', emoji: '🌗' },
  { preference: 'light', emoji: '☀️' },
  { preference: 'dark', emoji: '🌙' },
  { preference: 'glassmorphism' },
  { preference: 'cyberRetro' },
  { preference: 'modernGaming' },
  { preference: 'sunsetVibes' },
  { preference: 'liquidGlass' },
  { preference: 'rgb' },
  { preference: 'seasonal', label: 'Seasonal (auto)', emoji: '🗓️' },
  ...(
    [
      'spring',
      'summer',
      'fall',
      'winter',
      'halloween',
      'easter',
      'christmas',
      'newYearsEve',
    ] as const
  ).map((preference) => ({ preference })),
];

/** A small swatch: the palette's background (or gradient) with its accent as a dot. */
function Swatch({ name }: { name: PaletteName }) {
  const { radius } = useTheme();
  const { colors, gradient } = palettes[name];
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: radius.pill,
        backgroundColor: colors.background,
        ...(gradient ? { backgroundImage: gradient } : null),
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
    </View>
  );
}

function ThemesFeature() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { preference, setPreference } = useThemeSettings();
  const styles = makeStyles(theme);
  const today = paletteLabels[seasonalPaletteFor(new Date())];

  const options: DropdownOption<ThemePreference>[] = groups.map((group) => {
    const palette =
      group.preference === 'system' || group.preference === 'seasonal' ? null : group.preference;
    const emoji = group.emoji ?? (palette ? palettes[palette].emoji : undefined);
    const name = group.label ?? (palette ? paletteLabels[palette] : group.preference);
    const label = group.preference === 'seasonal' ? `${t(name)} · ${t(today)}` : t(name);
    return {
      value: group.preference,
      label: emoji ? `${emoji}  ${label}` : label,
      ...(palette ? { icon: <Swatch name={palette} /> } : {}),
    };
  });

  return (
    <>
      <Text style={styles.label}>{t('Theme')}</Text>
      <Dropdown label={t('Theme')} value={preference} options={options} onChange={setPreference} />
    </>
  );
}

export { ThemesFeature, paletteLabels };
