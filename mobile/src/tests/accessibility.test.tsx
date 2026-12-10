import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AccessibilityFeature } from '@/features/accessibility/accessibility';
import {
  buildTheme,
  defaultAccessibility,
  palettes,
  parseAccessibility,
  ThemeProvider,
  typography,
  useThemeSettings,
} from '@/theme';

describe('buildTheme with accessibility options', () => {
  it('leaves the theme alone by default', () => {
    const theme = buildTheme('light');
    expect(theme.typography).toBe(typography);
    expect(theme.colors).toBe(palettes.light.colors);
    expect(theme.textScale).toBe(1);
    expect(theme.reduceMotion).toBe(false);
  });

  it('scales text sizes and line heights', () => {
    const theme = buildTheme('light', { ...defaultAccessibility, textSize: 'extraLarge' });
    expect(theme.typography.body.fontSize).toBe(Math.round(typography.body.fontSize * 1.3));
    expect(theme.typography.body.lineHeight).toBe(Math.round(typography.body.lineHeight * 1.3));
    expect(theme.typography.body.fontWeight).toBe(typography.body.fontWeight);
  });

  it('makes text bolder and keeps the retro monospace font', () => {
    const theme = buildTheme('cyberRetro', { ...defaultAccessibility, boldText: true });
    expect(theme.typography.body.fontWeight).toBe('600');
    expect(theme.typography.display.fontWeight).toBe('800');
    expect(theme.typography.body.fontFamily).toBeTruthy();
  });

  it('uses pure text on black or white and drops decoration in high contrast', () => {
    const options = { ...defaultAccessibility, highContrast: true };
    const sunset = buildTheme('sunsetVibes', options);
    expect(sunset.colors.background).toBe('#000000');
    expect(sunset.colors.text).toBe('#ffffff');
    expect(sunset.colors.primary).toBe(palettes.sunsetVibes.colors.primary);
    expect(sunset.gradient).toBeNull();
    expect(sunset.glow).toBeNull();
    expect(sunset.glass).toBe(true);
    expect(buildTheme('spring', options).colors.text).toBe('#000000');
  });

  it('reduces motion when asked, or when the device does for "system"', () => {
    expect(buildTheme('light', { ...defaultAccessibility, reduceMotion: 'on' }).reduceMotion).toBe(
      true,
    );
    expect(
      buildTheme('light', { ...defaultAccessibility, reduceMotion: 'off' }, true).reduceMotion,
    ).toBe(false);
    expect(buildTheme('light', defaultAccessibility, true).reduceMotion).toBe(true);
  });

  it('turns every animation off when animations are off', () => {
    const options = { ...defaultAccessibility, animations: false, reduceMotion: 'off' as const };
    expect(buildTheme('light', options).reduceMotion).toBe(true);
  });
});

describe('parseAccessibility', () => {
  it('reads saved options', () => {
    const saved = JSON.stringify({
      textSize: 'large',
      highContrast: true,
      boldText: true,
      reduceMotion: 'on',
    });
    expect(parseAccessibility(saved)).toEqual({
      textSize: 'large',
      highContrast: true,
      boldText: true,
      reduceMotion: 'on',
      animations: true,
    });
    expect(parseAccessibility('{"animations":false}').animations).toBe(false);
  });

  it('falls back to the defaults for missing or damaged values', () => {
    expect(parseAccessibility(null)).toEqual(defaultAccessibility);
    expect(parseAccessibility('not json')).toEqual(defaultAccessibility);
    expect(parseAccessibility('{"textSize":"huge","highContrast":"yes"}')).toEqual(
      defaultAccessibility,
    );
  });
});

describe('AccessibilityFeature', () => {
  let settings: ReturnType<typeof useThemeSettings> | undefined;

  function Probe() {
    settings = useThemeSettings();
    return <Text>{settings.theme.typography.body.fontSize}</Text>;
  }

  it('changes the theme from Settings', async () => {
    await render(
      <ThemeProvider initialPreference="dark" initialAccessibility={{}}>
        <AccessibilityFeature />
        <Probe />
      </ThemeProvider>,
    );

    await act(async () => fireEvent.press(screen.getByText('Extra large')));
    expect(settings?.accessibility.textSize).toBe('extraLarge');
    expect(screen.getByText(String(Math.round(typography.body.fontSize * 1.3)))).toBeTruthy();

    await act(async () => fireEvent(screen.getByTestId('a11y-high-contrast'), 'valueChange', true));
    expect(settings?.theme.colors.background).toBe('#000000');

    await act(async () => fireEvent(screen.getByTestId('a11y-bold-text'), 'valueChange', true));
    expect(settings?.theme.typography.body.fontWeight).toBe('600');

    await act(async () => fireEvent.press(screen.getByText('On')));
    expect(settings?.theme.reduceMotion).toBe(true);
  });

  it('turns animations off and hides the reduce motion choice', async () => {
    await render(
      <ThemeProvider initialPreference="dark" initialAccessibility={{ reduceMotion: 'off' }}>
        <AccessibilityFeature />
        <Probe />
      </ThemeProvider>,
    );
    expect(settings?.theme.reduceMotion).toBe(false);
    expect(screen.getByText('Reduce motion')).toBeTruthy();

    await act(async () => fireEvent(screen.getByTestId('a11y-animations'), 'valueChange', false));
    expect(settings?.accessibility.animations).toBe(false);
    expect(settings?.theme.reduceMotion).toBe(true);
    expect(screen.queryByText('Reduce motion')).toBeNull();
  });
});
