import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import { I18nextProvider } from 'react-i18next';

import { i18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { ReleaseCountdown } from './components/ReleaseCountdown';
import { countdown, isReleased, releaseTimeOf, storeLinksOf, storeNameOf } from './release';
import type { Game } from './services';

const game = (overrides: Partial<Game> = {}): Game =>
  ({
    id: 7,
    title: 'Hollow Knight: Silksong',
    genre: 'Metroidvania',
    release_year: 2026,
    store_url: null,
    store_urls: [],
    ...overrides,
  }) as Game;

describe('release rules', () => {
  it('reads release dates as midnight UTC, like the web', () => {
    expect(releaseTimeOf(game({ release_date: '2026-12-25' }))).toBe(Date.UTC(2026, 11, 25));
    expect(releaseTimeOf(game({ release_date: '2026' }))).toBeNull();
    expect(releaseTimeOf(game({ release_date: null }))).toBeNull();
  });

  it('splits the time left and fills the bar over the final year', () => {
    const now = Date.UTC(2026, 0, 1);
    const left = countdown(now + ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000, now);
    expect([left.days, left.hours, left.minutes, left.seconds]).toEqual([2, 3, 4, 5]);
    expect(left.percent).toBe(99);
    expect(countdown(now + 400 * 86_400_000, now).percent).toBe(0);
    expect(countdown(now - 1000, now)).toMatchObject({ remaining: 0, percent: 100 });
  });

  it('knows when a game is out', () => {
    const now = Date.UTC(2026, 10, 30, 12);
    expect(isReleased(game({ release_date: '2026-11-30' }), now)).toBe(true);
    expect(isReleased(game({ release_date: '2026-12-01' }), now)).toBe(false);
    expect(isReleased(game({ release_date: null, release_year: 2025 }), now)).toBe(true);
    expect(isReleased(game({ release_date: null, release_year: 2027 }), now)).toBe(false);
  });

  it('names official stores and keeps only web links, main one first', () => {
    expect(storeNameOf('https://store.steampowered.com/app/1030300')).toBe('Steam');
    expect(storeNameOf('https://www.nintendo.com/us/store/products/x')).toBe('Nintendo eShop');
    expect(storeNameOf('https://shop.example.org/game')).toBe('shop.example.org');
    const links = storeLinksOf(
      game({
        store_url: 'https://www.gog.com/game/x',
        store_urls: [
          'https://www.gog.com/game/x',
          'javascript:alert(1)',
          'https://store.playstation.com/x',
        ],
      }),
    );
    expect(links.map((link) => link.name)).toEqual(['GOG', 'PlayStation Store']);
  });
});

describe('ReleaseCountdown', () => {
  const steam = 'https://store.steampowered.com/app/1030300';

  async function renderCountdown(value: Game) {
    await render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider initialPreference="light">
          <ReleaseCountdown game={value} />
        </ThemeProvider>
      </I18nextProvider>,
    );
  }

  afterEach(() => jest.useRealTimers());

  it('counts down, then shows "Buy now" for each store when it reaches zero', async () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 11, 24, 23, 59, 58) });
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await renderCountdown(game({ release_date: '2026-12-25', store_url: steam }));

    expect(screen.getByText('⏳ Coming soon')).toBeTruthy();
    expect(screen.getByText('02')).toBeTruthy(); // seconds left
    expect(screen.queryByRole('link', { name: 'Buy now on Steam' })).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    expect(screen.getByText('🎉 Out now!')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Buy now on Steam' }));
    expect(openURL).toHaveBeenCalledWith(steam);
    openURL.mockRestore();
  });

  it('shows store buttons for a released game without an exact date', async () => {
    await renderCountdown(
      game({ release_date: null, release_year: 2017, store_urls: ['https://www.gog.com/game/x'] }),
    );
    expect(screen.getByText('Where to buy')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buy now on GOG' })).toBeTruthy();
  });

  it('shows nothing for an undated upcoming game', async () => {
    await renderCountdown(game({ release_date: null, release_year: 2099, store_url: steam }));
    expect(screen.queryByTestId('release-countdown')).toBeNull();
    expect(screen.queryByText('Where to buy')).toBeNull();
  });
});
