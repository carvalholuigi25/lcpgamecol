import type { Game } from './services';

// Same rules as the web shelf (public/scripts/games/shelf.js), so the app and the site
// agree on when a game is out and what its store buttons say.

/** The countdown bar fills over the last year before launch. */
export const COUNTDOWN_WINDOW_DAYS = 365;
const DAY_MS = 86_400_000;

/** IGDB release dates mean midnight UTC; a bare release year has no countdown. */
export function releaseTimeOf(game: Pick<Game, 'release_date'>): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(game.release_date ?? '')) return null;
  const time = Date.parse(`${game.release_date}T00:00:00Z`);
  return Number.isNaN(time) ? null : time;
}

/** Out already: the release moment has passed, or (without a date) the year has. */
export function isReleased(game: Pick<Game, 'release_date' | 'release_year'>, now = Date.now()) {
  const time = releaseTimeOf(game);
  if (time !== null) return time <= now;
  return !!game.release_year && game.release_year <= new Date(now).getUTCFullYear();
}

export type Countdown = {
  /** Milliseconds left (0 once released). */
  remaining: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** 0–100: how much of the final year before launch has gone by. */
  percent: number;
};

export function countdown(releaseTime: number, now = Date.now()): Countdown {
  const remaining = Math.max(0, releaseTime - now);
  const total = Math.floor(remaining / 1000);
  const window = COUNTDOWN_WINDOW_DAYS * DAY_MS;
  return {
    remaining,
    days: Math.floor(total / 86_400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60,
    percent: Math.round(Math.min(1, Math.max(0, 1 - remaining / window)) * 100),
  };
}

/** Known stores by host name; any other store shows its host name. */
const STORE_NAMES: [string, string][] = [
  ['steampowered.com', 'Steam'],
  ['steamcommunity.com', 'Steam'],
  ['epicgames.com', 'Epic Games Store'],
  ['gog.com', 'GOG'],
  ['playstation.com', 'PlayStation Store'],
  ['xbox.com', 'Xbox Store'],
  ['microsoft.com', 'Microsoft Store'],
  ['nintendo.com', 'Nintendo eShop'],
  ['nintendo.co.uk', 'Nintendo eShop'],
  ['nintendo.co.jp', 'Nintendo eShop'],
  ['humblebundle.com', 'Humble Store'],
  ['itch.io', 'itch.io'],
  ['apple.com', 'App Store'],
  ['play.google.com', 'Google Play'],
  ['ea.com', 'EA app'],
  ['ubisoft.com', 'Ubisoft Store'],
  ['battle.net', 'Battle.net'],
  ['blizzard.com', 'Battle.net'],
  ['amazon.com', 'Amazon'],
  ['meta.com', 'Meta Quest Store'],
  ['oculus.com', 'Meta Quest Store'],
];

/** Store icons, so a row of buttons is easy to scan. */
const STORE_ICONS: Record<string, string> = {
  Steam: '🎮',
  'Epic Games Store': '🛡️',
  GOG: '🌌',
  'PlayStation Store': '🎮',
  'Xbox Store': '🎮',
  'Microsoft Store': '🪟',
  'Nintendo eShop': '🍄',
  'App Store': '📱',
  'Google Play': '📱',
};

export type StoreLink = { url: string; name: string; icon: string };

function hostOf(url: string): string | null {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url.trim());
  return match ? match[1]!.toLowerCase() : null;
}

export function storeNameOf(url: string): string {
  const host = (hostOf(url) ?? url).replace(/^www\./, '');
  const known = STORE_NAMES.find(([domain]) => host === domain || host.endsWith(`.${domain}`));
  return known ? known[1] : host;
}

/** Every http(s) store link, main one (store_url) first, without duplicates. */
export function storeLinksOf(game: Pick<Game, 'store_url' | 'store_urls'>): StoreLink[] {
  const links: StoreLink[] = [];
  for (const value of [game.store_url, ...(game.store_urls ?? [])]) {
    const url = value?.trim();
    if (!url || !hostOf(url) || links.some((link) => link.url === url)) continue;
    const name = storeNameOf(url);
    links.push({ url, name, icon: STORE_ICONS[name] ?? '🛒' });
  }
  return links;
}
