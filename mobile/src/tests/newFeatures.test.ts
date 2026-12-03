import { parseOAuthReturn } from '@/auth/oauth';
import { ageOn, toIsoDate } from '@/components/DateField';
import { utcOffsetLabel, zoneOffsetMinutes } from '@/features/clock/clock';
import { detailBadges, pageWindow, releaseBadge, type Game } from '@/features/games';
import { appRouteFor } from '@/features/notifications/services';
import { qrImageUri } from '@/features/security/services';
import { sortAchievements, type Achievement } from '@/features/progress/services';
import {
  colors,
  isThemePreference,
  paletteNames,
  palettes,
  resolvePalette,
  resolveScheme,
  seasonalPaletteFor,
} from '@/theme';

const game = (overrides: Partial<Game> = {}): Game =>
  ({ id: 1, title: 'Celeste', genre: 'Platformer', release_year: 2018, ...overrides }) as Game;

describe('themes', () => {
  it('gives every palette the same color roles', () => {
    const roles = Object.keys(colors.light).sort();
    for (const name of paletteNames)
      expect(Object.keys(palettes[name].colors).sort()).toEqual(roles);
  });

  it('picks holidays first, then the season (same rules as the web)', () => {
    expect(seasonalPaletteFor(new Date(2026, 9, 20))).toBe('halloween');
    expect(seasonalPaletteFor(new Date(2026, 10, 1))).toBe('halloween');
    expect(seasonalPaletteFor(new Date(2026, 11, 10))).toBe('christmas');
    expect(seasonalPaletteFor(new Date(2026, 11, 30))).toBe('newYearsEve');
    expect(seasonalPaletteFor(new Date(2027, 0, 1))).toBe('newYearsEve');
    // Easter Sunday 2027 is 28 March: Holy Week through Easter Monday.
    expect(seasonalPaletteFor(new Date(2027, 2, 22))).toBe('easter');
    expect(seasonalPaletteFor(new Date(2027, 2, 29))).toBe('easter');
    expect(seasonalPaletteFor(new Date(2027, 2, 30))).toBe('spring');
    expect(seasonalPaletteFor(new Date(2026, 6, 15))).toBe('summer');
    expect(seasonalPaletteFor(new Date(2026, 8, 15))).toBe('fall');
    expect(seasonalPaletteFor(new Date(2026, 1, 15))).toBe('winter');
  });

  it('resolves preferences to palettes and schemes', () => {
    expect(resolvePalette('system', 'dark')).toBe('dark');
    expect(resolvePalette('seasonal', null, new Date(2026, 9, 25))).toBe('halloween');
    expect(resolvePalette('cyberRetro', 'light')).toBe('cyberRetro');
    expect(resolveScheme('spring', 'dark')).toBe('light');
    expect(resolveScheme('glassmorphism', 'light')).toBe('dark');
  });

  it('only accepts known saved preferences', () => {
    expect(isThemePreference('modernGaming')).toBe(true);
    expect(isThemePreference('seasonal')).toBe(true);
    expect(isThemePreference('toString')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe('game badges', () => {
  const now = new Date(2026, 10, 30);

  it('marks upcoming and new releases', () => {
    expect(releaseBadge(game({ release_date: '2027-02-01' }), now)?.key).toBe('upcoming');
    expect(releaseBadge(game({ release_date: '2026-11-20' }), now)?.key).toBe('new');
    expect(releaseBadge(game({ release_date: '2024-01-01' }), now)).toBeNull();
    expect(releaseBadge(game({ release_date: null, release_year: 2028 }), now)?.key).toBe(
      'upcoming',
    );
  });

  it('adds rating, category, hours and age badges', () => {
    const keys = detailBadges(
      game({
        user_rating: 93,
        critic_rating: 80,
        hoursplayed: 42,
        category: 'Remake',
        esrb: 'm',
      } as Partial<Game>),
    ).map((badge) => badge.key);
    expect(keys).toEqual(['top', 'critic', 'hours', 'category', 'age']);
  });

  it('skips the main-game category and empty values', () => {
    expect(detailBadges(game({ category: 'Main Game', user_rating: 50 } as Partial<Game>))).toEqual(
      [],
    );
  });

  it('shows PEGI ages and flags mature ratings', () => {
    const [age] = detailBadges(game({ esrb: 'twelve' } as Partial<Game>));
    expect(age).toMatchObject({ label: 'PEGI 12', tone: 'neutral' });
    const [mature] = detailBadges(game({ esrb: 'eighteen' } as Partial<Game>));
    expect(mature?.tone).toBe('danger');
  });
});

describe('pageWindow', () => {
  it('keeps the first, last and nearby pages with gaps', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(6, 20, 1)).toEqual([1, null, 5, 6, 7, null, 20]);
    expect(pageWindow(20, 20, 1)).toEqual([1, null, 19, 20]);
  });
});

describe('date of birth', () => {
  it('only accepts real calendar dates', () => {
    expect(toIsoDate({ year: '1990', month: '5', day: '7' })).toBe('1990-05-07');
    expect(toIsoDate({ year: '2023', month: '2', day: '29' })).toBeNull();
    expect(toIsoDate({ year: '2024', month: '2', day: '29' })).toBe('2024-02-29');
    expect(toIsoDate({ year: '', month: '2', day: '1' })).toBeNull();
  });

  it('counts whole years', () => {
    const today = new Date(2026, 10, 30);
    expect(ageOn('2013-11-30', today)).toBe(13);
    expect(ageOn('2013-12-01', today)).toBe(12);
  });
});

describe('notification links', () => {
  it('opens the matching app screen', () => {
    expect(appRouteFor('/profile', false)).toBe('/xp');
    expect(appRouteFor('/achievements', false)).toBe('/achievements');
    expect(appRouteFor('/library', false)).toBe('/games');
    expect(appRouteFor('/feedback#manage', true)).toBe('/admin/feedback');
    expect(appRouteFor('/feedback#manage', false)).toBe('/feedback');
    expect(appRouteFor('/admin/moderation', false)).toBeNull();
    expect(appRouteFor(null, true)).toBeNull();
  });
});

describe('social sign-in return', () => {
  it('reads the one-time code or the error', () => {
    expect(parseOAuthReturn('lcpgamecol://oauth?code=abc123')).toEqual({
      kind: 'code',
      code: 'abc123',
    });
    expect(parseOAuthReturn('lcpgamecol://oauth?error=registration-closed')).toEqual({
      kind: 'error',
      reason: 'registration-closed',
    });
    expect(parseOAuthReturn('lcpgamecol://oauth')).toEqual({ kind: 'error', reason: 'sign-in' });
  });
});

describe('clock', () => {
  it('labels the UTC offset', () => {
    expect(utcOffsetLabel(new Date(Date.UTC(2026, 0, 1)), 'UTC')).toBe('UTC+00:00');
    expect(utcOffsetLabel(new Date(Date.UTC(2026, 6, 1)), 'Europe/Lisbon')).toBe('UTC+01:00');
  });

  it('follows the shown zone, not the device one, including half hours and DST', () => {
    const winter = new Date(Date.UTC(2026, 0, 15, 12, 0, 30));
    const summer = new Date(Date.UTC(2026, 6, 15, 23, 59, 59));
    expect(utcOffsetLabel(winter, 'Asia/Kolkata')).toBe('UTC+05:30');
    expect(utcOffsetLabel(winter, 'America/St_Johns')).toBe('UTC-03:30');
    expect(utcOffsetLabel(summer, 'America/St_Johns')).toBe('UTC-02:30');
    expect(utcOffsetLabel(winter, 'America/New_York')).toBe('UTC-05:00');
    expect(utcOffsetLabel(summer, 'America/New_York')).toBe('UTC-04:00');
    expect(utcOffsetLabel(summer, 'Asia/Tokyo')).toBe('UTC+09:00');
    // Midnight in the zone (an engine may print it as hour 24).
    expect(utcOffsetLabel(new Date(Date.UTC(2026, 0, 1, 15)), 'Asia/Tokyo')).toBe('UTC+09:00');
  });

  it('falls back to the device offset for an unknown zone', () => {
    const date = new Date(Date.UTC(2026, 0, 1));
    expect(zoneOffsetMinutes(date, 'Not/AZone')).toBeNull();
    expect(utcOffsetLabel(date, 'Not/AZone')).toMatch(/^UTC[+-]\d{2}:\d{2}$/);
  });
});

describe('achievements', () => {
  const item = (
    key: string,
    unlocked: boolean,
    progress: number,
    at: string | null = null,
  ): Achievement => ({
    key,
    title: key,
    description: '',
    icon: '⭐',
    tier: 'bronze',
    target: 10,
    progress,
    unlocked,
    unlocked_at: at,
  });

  it('lists newest unlocked first, then the closest to unlocking', () => {
    const sorted = sortAchievements([
      item('far', false, 1),
      item('old', true, 10, '2026-01-01'),
      item('close', false, 9),
      item('new', true, 10, '2026-06-01'),
    ]);
    expect(sorted.map((a) => a.key)).toEqual(['new', 'old', 'close', 'far']);
  });
});

describe('two-step sign-in QR code', () => {
  const svg = 'data:image/svg+xml;charset=utf-8,%3Csvg%3E';
  const png = 'data:image/png;base64,iVBORw0KGgo=';

  it('uses the PNG everywhere when the server sends it', () => {
    expect(qrImageUri({ qr_code: svg, qr_code_png: png }, 'android')).toBe(png);
    expect(qrImageUri({ qr_code: svg, qr_code_png: png }, 'web')).toBe(png);
  });

  it('only falls back to the SVG on the web', () => {
    expect(qrImageUri({ qr_code: svg }, 'web')).toBe(svg);
    expect(qrImageUri({ qr_code: svg }, 'android')).toBeNull();
    expect(qrImageUri({ qr_code: svg }, 'ios')).toBeNull();
  });
});
