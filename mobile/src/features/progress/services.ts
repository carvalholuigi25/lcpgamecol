import { api } from '@/api';
import type { XpSummary } from '@/features/users';

// backend/gamification/xp.py describe() and achievements.py describe() return untyped
// dicts, so their shapes are written out here.

export type XpEvent = { action: string; label: string; xp: number; created_at: string };
export type XpAction = { action: string; label: string; xp: number; daily_limit: number | null };
export type Rank = { name: string; level: number; key: string };

/** GET /users/me/xp */
export type MyXp = XpSummary & { recent: XpEvent[]; actions: XpAction[]; ranks: Rank[] };

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type Achievement = {
  key: string;
  title: string;
  description: string;
  icon: string;
  tier: AchievementTier;
  target: number;
  progress: number;
  unlocked: boolean;
  unlocked_at: string | null;
};

export type Achievements = { items: Achievement[]; unlocked: number; total: number };

export const fetchMyXp = (signal?: AbortSignal) =>
  api.get<MyXp>('/users/me/xp', signal ? { signal } : {});

/** Pass a username to see someone else's (any signed-in user may). */
export const fetchAchievements = (username?: string | null, signal?: AbortSignal) =>
  api.get<Achievements>(
    username ? `/users/${encodeURIComponent(username)}/achievements` : '/users/me/achievements',
    signal ? { signal } : {},
  );

/** A badge per rank key (xp.rank_key()); the web draws these as SVG badges. */
export const rankEmoji: Record<string, string> = {
  rookie: '🌱',
  explorer: '🧭',
  adventurer: '🗺️',
  veteran: '🎖️',
  elite: '💠',
  champion: '🏅',
  legend: '🐉',
  master: '🥋',
  grandmaster: '🧙',
  mythic: '🦄',
  immortal: '♾️',
  celestial: '🌌',
  transcendent: '✨',
  eternal: '⏳',
  ascendant: '🚀',
  apex: '👑',
};

export const tierColors: Record<AchievementTier, string> = {
  bronze: '#c07a3c',
  silver: '#9aa6b2',
  gold: '#d9a521',
  platinum: '#5fc4d1',
};

/**
 * Tier label colors. The bright tier colors read well on dark themes but fall to about
 * 2:1 on the light themes' near-white cards, so light themes get darker shades that keep
 * at least 5:1 there (WCAG AA for small text).
 */
const tierTextColorsLight: Record<AchievementTier, string> = {
  bronze: '#8f5220',
  silver: '#59636e',
  gold: '#8a6200',
  platinum: '#16717d',
};

export function tierTextColor(tier: AchievementTier, scheme: 'light' | 'dark'): string {
  return scheme === 'light' ? tierTextColorsLight[tier] : tierColors[tier];
}

/** Unlocked first (newest first), then the closest to unlocking. */
export function sortAchievements(items: Achievement[]): Achievement[] {
  return [...items].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    if (a.unlocked) return (b.unlocked_at ?? '').localeCompare(a.unlocked_at ?? '');
    return b.progress / b.target - a.progress / a.target;
  });
}
