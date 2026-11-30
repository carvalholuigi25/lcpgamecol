import { releaseTimeOf } from './release';
import type { Game } from './services';

export type BadgeTone = 'primary' | 'warning' | 'neutral' | 'danger';

export type GameBadge = {
  key: string;
  /** English UI text (an i18n key); `values` fill its {placeholders}. */
  label: string;
  values?: Record<string, string | number>;
  icon: string;
  tone: BadgeTone;
};

/** Released within this many days counts as "New". */
export const NEW_RELEASE_DAYS = 30;
/** Ratings are 0–100 (user_rating, critic_rating). */
export const TOP_RATED = 90;

/** GamesESRB values in routes/games/schemas.py → what the box shows. */
const ageRatings: Record<string, string> = {
  e: 'E',
  e10: 'E10+',
  t: 'T',
  m: 'M',
  ao: 'AO',
  ec: 'EC',
  rp: 'RP',
  three: 'PEGI 3',
  seven: 'PEGI 7',
  twelve: 'PEGI 12',
  sixteen: 'PEGI 16',
  eighteen: 'PEGI 18',
};

const MATURE = new Set(['m', 'ao', 'eighteen']);

export function ageRatingLabel(esrb: string | null | undefined): string | null {
  if (!esrb) return null;
  return ageRatings[esrb.toLowerCase()] ?? esrb.toUpperCase();
}

/**
 * Status badge shown over the cover: "Upcoming" until the release moment (midnight UTC,
 * the same moment the details countdown reaches zero), then "New" for a month. At most
 * one, so covers stay readable.
 */
export function releaseBadge(game: Game, now: Date = new Date()): GameBadge | null {
  const release = releaseTimeOf(game);
  if (release !== null) {
    if (release > now.getTime())
      return { key: 'upcoming', label: 'Upcoming', icon: '🗓️', tone: 'warning' };
    if (now.getTime() - release <= NEW_RELEASE_DAYS * 86_400_000) {
      return { key: 'new', label: 'New', icon: '✨', tone: 'primary' };
    }
    return null;
  }
  if (game.release_year && game.release_year > now.getFullYear()) {
    return { key: 'upcoming', label: 'Upcoming', icon: '🗓️', tone: 'warning' };
  }
  return null;
}

/** Small badges under the title: top rated, critics, hours, category and age rating. */
export function detailBadges(game: Game): GameBadge[] {
  const badges: GameBadge[] = [];
  const user = game.user_rating ?? 0;
  const critic = game.critic_rating ?? 0;
  if (user >= TOP_RATED || critic >= TOP_RATED) {
    badges.push({ key: 'top', label: 'Top rated', icon: '🏆', tone: 'primary' });
  }
  if (critic > 0) {
    badges.push({
      key: 'critic',
      label: 'Critics {score}',
      values: { score: Math.round(critic) },
      icon: '🎯',
      tone: 'neutral',
    });
  }
  const hours = game.hoursplayed ?? 0;
  if (hours > 0) {
    badges.push({
      key: 'hours',
      label: '{hours} h',
      values: { hours: Number(hours.toFixed(hours < 10 ? 1 : 0)) },
      icon: '⏱',
      tone: 'neutral',
    });
  }
  const category = game.category?.trim();
  if (category && category.toLowerCase() !== 'main game') {
    badges.push({ key: 'category', label: category, icon: '🧩', tone: 'neutral' });
  }
  const age = ageRatingLabel(game.esrb);
  if (age) {
    const mature = MATURE.has((game.esrb ?? '').toLowerCase());
    badges.push({
      key: 'age',
      label: age,
      icon: mature ? '🔞' : '👪',
      tone: mature ? 'danger' : 'neutral',
    });
  }
  return badges;
}
