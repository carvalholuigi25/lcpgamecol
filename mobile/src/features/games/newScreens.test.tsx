import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { api } from '@/api';
import { i18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { GameReviews } from './components/GameReviews';
import { GAMES_PAGE_SIZE, useGamesList } from './hooks/useGamesList';
import { useReleasesList } from './hooks/useReleasesList';
import { useReleasesPage } from './hooks/useReleasesPage';
import { cachedRelease, RELEASES_PAGE_SIZE, releaseWindowStart } from './releases';
import { hasFilters, type Game } from './services';

jest.mock('@/auth', () => ({ useSession: () => ({ user: { username: 'me', role: 'user' } }) }));

const getSpy = jest.spyOn(api, 'get');
const game = (id: number): Game => ({ id, title: `Game ${id}`, genre: 'RPG' }) as Game;

beforeEach(() => getSpy.mockReset());

describe('releases', () => {
  it('starts a window on a UTC day, counting back from today', () => {
    const now = new Date(Date.UTC(2026, 2, 3, 22, 15));
    expect(releaseWindowStart(0, now).toISOString()).toBe('2026-03-03T00:00:00.000Z');
    expect(releaseWindowStart(7, now).toISOString()).toBe('2026-02-24T00:00:00.000Z');
  });

  it('pages /games/all-releases from the window start and caches releases for details', async () => {
    getSpy
      .mockResolvedValueOnce({ items: [game(501), game(502)], total: 3, page_size: 20 })
      .mockResolvedValueOnce({ items: [game(503)], total: 3, page_size: 20 });

    const { result } = await renderHook(() => useReleasesList({ daysAgo: 0, sort: 'hype' }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const start = releaseWindowStart(0);
    expect(getSpy).toHaveBeenLastCalledWith(
      '/games/all-releases',
      expect.objectContaining({
        query: {
          year: start.getUTCFullYear(),
          month: start.getUTCMonth() + 1,
          day: start.getUTCDate(),
          skip: 0,
          limit: RELEASES_PAGE_SIZE,
          sort: 'hype',
        },
      }),
    );
    expect(result.current.hasMore).toBe(true);
    expect(cachedRelease(502)?.title).toBe('Game 502');

    await act(async () => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(3));
    expect(result.current.hasMore).toBe(false);
  });
});

describe('search filters', () => {
  it('knows when a filter is set', () => {
    expect(hasFilters(undefined)).toBe(false);
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ genre: 'Shooter' })).toBe(true);
    expect(hasFilters({ releaseYear: 2024 })).toBe(true);
  });

  it('sends filters, sort and order to /games/search even without a title', async () => {
    getSpy.mockResolvedValueOnce([game(1)]);
    const { result } = await renderHook(() =>
      useGamesList({
        sort: 'title',
        order: 'desc',
        filters: { genre: 'Shooter', platform: 'PC', releaseYear: 2024 },
      }),
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(getSpy).toHaveBeenLastCalledWith(
      '/games/search',
      expect.objectContaining({
        query: {
          genre: 'Shooter',
          platforms: 'PC',
          release_year: 2024,
          skip: 0,
          limit: GAMES_PAGE_SIZE,
          sort: 'title',
          order: 'desc',
        },
      }),
    );
    expect(result.current.hasMore).toBe(false);
  });
});

describe('GameReviews toggle', () => {
  const renderReviews = () =>
    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <GameReviews gameId={9} />
        </ThemeProvider>
      </I18nextProvider>,
    );

  it('hides reviews by default and only loads them once shown', async () => {
    getSpy.mockImplementation((path: string) =>
      Promise.resolve(
        path.includes('reviews')
          ? { items: [], mine: null, average: null, count: 0, rating_max: 5 }
          : {},
      ),
    );
    await renderReviews();
    expect(screen.getByText(/Show reviews/)).toBeTruthy();
    expect(getSpy.mock.calls.some(([path]) => String(path).includes('reviews'))).toBe(false);

    await act(async () => fireEvent.press(screen.getByTestId('reviews-toggle')));
    await waitFor(() => expect(screen.getByText('No reviews yet.')).toBeTruthy());
    expect(screen.getByText(/Hide reviews/)).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByTestId('reviews-toggle')));
    expect(screen.queryByText('No reviews yet.')).toBeNull();
  });
});

describe('useReleasesPage', () => {
  it('pages by number and goes back to page 1 when the sort changes', async () => {
    getSpy.mockImplementation((_path, options) => {
      const skip = Number((options as { query: { skip: number } }).query.skip);
      return Promise.resolve({ items: [game(skip + 1)], total: 30, page_size: 12 });
    });
    const { result, rerender } = await renderHook(
      (props: { sort: 'hype' | 'title' }) =>
        useReleasesPage({ daysAgo: 0, sort: props.sort, pageSize: 12 }),
      { initialProps: { sort: 'hype' } },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.pageCount).toBe(3);
    expect(result.current.hasPrevious).toBe(false);

    await act(async () => result.current.goTo(2));
    await waitFor(() => expect(result.current.items[0]?.id).toBe(13));
    expect(result.current.page).toBe(2);
    expect(result.current.hasNext).toBe(true);

    await rerender({ sort: 'title' });
    await waitFor(() => expect(result.current.items[0]?.id).toBe(1));
    expect(result.current.page).toBe(1);
  });
});
