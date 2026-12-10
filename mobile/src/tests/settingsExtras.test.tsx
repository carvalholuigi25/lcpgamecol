import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import ChangelogScreen from '@/app/changelog';
import { changelog, registerTap } from '@/features/changelog/changelog';
import {
  cityName,
  commonTimeZones,
  getTimeZonePreference,
  isTimeZonePreference,
  resolveTimeZone,
  setTimeZonePreference,
  timeZoneChoices,
  useTimeZone,
} from '@/features/clock/timeZone';
import { UpdatesFeature } from '@/features/updates/updates';
import { buildTheme, isThemePreference, palettes, ThemeProvider } from '@/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (href: unknown) => mockPush(href) } }));

describe('Cool Sunset Vibes and the other gradient themes', () => {
  it('are saved preferences with a dark scheme', () => {
    for (const name of ['sunsetVibes', 'liquidGlass', 'rgb'] as const) {
      expect(isThemePreference(name)).toBe(true);
      expect(palettes[name].scheme).toBe('dark');
    }
  });

  it('carry their gradient and glow into the theme', () => {
    const sunset = buildTheme('sunsetVibes');
    expect(sunset.gradient).toMatch(/^linear-gradient\(/);
    expect(sunset.glow).toBeTruthy();
    expect(buildTheme('light').gradient).toBeNull();
    expect(buildTheme('light').glow).toBeNull();
  });
});

describe('time zones', () => {
  afterEach(() => setTimeZonePreference('auto'));

  it('accepts "auto" and real IANA zones only', () => {
    expect(isTimeZonePreference('auto')).toBe(true);
    expect(isTimeZonePreference('Europe/Lisbon')).toBe(true);
    expect(isTimeZonePreference('Mars/Olympus_Mons')).toBe(false);
    expect(isTimeZonePreference(null)).toBe(false);
  });

  it('resolves "auto" to the device zone', () => {
    expect(resolveTimeZone('auto', 'Europe/Berlin')).toBe('Europe/Berlin');
    expect(resolveTimeZone('Asia/Tokyo', 'Europe/Berlin')).toBe('Asia/Tokyo');
  });

  it('names zones after their city', () => {
    expect(cityName('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
    expect(cityName('UTC')).toBe('UTC');
  });

  it('lists zones west to east, without duplicates, adding extra ones', () => {
    const date = new Date(Date.UTC(2026, 0, 15));
    const zones = timeZoneChoices(date, ['Europe/Lisbon', 'Asia/Kathmandu', 'Not/AZone']);
    expect(new Set(zones).size).toBe(zones.length);
    expect(zones).toContain('Asia/Kathmandu');
    expect(zones).not.toContain('Not/AZone');
    expect(zones.length).toBe(commonTimeZones.length + 1);
    expect(zones.indexOf('Pacific/Honolulu')).toBeLessThan(zones.indexOf('Europe/Lisbon'));
    expect(zones.indexOf('Europe/Lisbon')).toBeLessThan(zones.indexOf('Asia/Tokyo'));
  });

  it('ignores invalid choices and notifies subscribers of changes', async () => {
    function Probe() {
      return <Text>{useTimeZone().timeZone}</Text>;
    }
    await render(<Probe />);

    await act(async () => setTimeZonePreference('Asia/Tokyo'));
    expect(screen.getByText('Asia/Tokyo')).toBeTruthy();

    await act(async () => setTimeZonePreference('Nowhere/Land'));
    expect(getTimeZonePreference()).toBe('Asia/Tokyo');
  });
});

describe('changelog', () => {
  it('opens only after three quick taps', () => {
    let state = registerTap([], 0);
    state = registerTap(state.taps, 400);
    expect(state.triggered).toBe(false);
    expect(registerTap(state.taps, 800).triggered).toBe(true);
  });

  it('starts over when taps are too far apart', () => {
    let state = registerTap([], 0);
    state = registerTap(state.taps, 400);
    state = registerTap(state.taps, 3000);
    expect(state).toEqual({ taps: [3000], triggered: false });
  });

  it('lists releases newest first, each with at least one change', () => {
    const versions = changelog.map((release) => release.version);
    expect(versions).toEqual(
      [...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })),
    );
    for (const release of changelog) {
      expect(Object.values(release.changes).flat().length).toBeGreaterThan(0);
    }
  });

  it('shows every release on the changelog screen', async () => {
    await render(
      <ThemeProvider initialPreference="sunsetVibes">
        <ChangelogScreen />
      </ThemeProvider>,
    );
    for (const release of changelog)
      expect(screen.getByTestId(`release-${release.version}`)).toBeTruthy();
  });

  it('opens from Settings when the version is tapped three times', async () => {
    mockPush.mockClear();
    await render(
      <ThemeProvider initialPreference="light">
        <UpdatesFeature />
      </ThemeProvider>,
    );
    const version = screen.getByTestId('app-version');
    fireEvent.press(version);
    fireEvent.press(version);
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(version);
    expect(mockPush).toHaveBeenCalledWith('/changelog');
  });
});
