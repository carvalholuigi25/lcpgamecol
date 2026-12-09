import { useRef } from 'react';

export type ChangeKind = 'added' | 'changed' | 'fixed';

export type ChangelogRelease = {
  version: string;
  /** ISO date (YYYY-MM-DD); omitted while the release is in progress. */
  date?: string;
  changes: Partial<Record<ChangeKind, string[]>>;
};

/**
 * What changed in the mobile app, newest first. Keep it in step with the "Mobile app" lines of
 * the repository CHANGELOG.md; entries are English UI text (i18n keys), like the rest of the app.
 */
export const changelog: ChangelogRelease[] = [
  {
    version: '1.0.1',
    changes: {
      added: [
        'New themes: Cool Sunset Vibes, Liquid Glass and RGB, with gradient backgrounds and glowing cards.',
        'Choose the time zone for the clock and for times shown in the app, or keep the device one.',
        'Accessibility settings: text size, high contrast, bold text and reduce motion.',
        'This changelog: tap the version in Settings three times to open it.',
        'Portuguese news sources and a search box in News.',
        'Sign in with Google or Microsoft, and with passkeys.',
        'Security settings: passkeys, two-step sign-in and recovery codes.',
        'Level and XP, Achievements, Notifications and Feedback screens.',
        'A live clock with the time zone and UTC offset in Settings.',
        'Glassmorphism, Cyber Retro, Modern Gaming and seasonal themes.',
        'Upcoming releases, release details and more search filters.',
        'A release countdown and store buttons in game details.',
      ],
      fixed: [
        'The keyboard no longer covers text fields on Android.',
        'Better contrast for achievements.',
        'Rendering fixes on details, lists and stack screens.',
      ],
    },
  },
  {
    version: '1.0.0',
    changes: {
      added: ['First release: browse and search the game library, game details, and sign in.'],
    },
  },
];

/** Section titles (i18n keys) in display order. */
export const changeKindLabels: Record<ChangeKind, string> = {
  added: 'Added',
  changed: 'Changed',
  fixed: 'Fixed',
};

/**
 * Records a tap at `now` and says whether it completes `count` taps, each within `windowMs`
 * of the first. Returns the taps to keep (cleared after a completed sequence).
 */
export function registerTap(
  taps: number[],
  now: number,
  count = 3,
  windowMs = 1500,
): { taps: number[]; triggered: boolean } {
  const recent = [...taps.filter((time) => now - time <= windowMs), now];
  if (recent.length >= count) return { taps: [], triggered: true };
  return { taps: recent, triggered: false };
}

/** A press handler that calls `onTrigger` after `count` quick taps. */
export function useMultiTap(onTrigger: () => void, count = 3, windowMs = 1500): () => void {
  const taps = useRef<number[]>([]);
  return () => {
    const result = registerTap(taps.current, Date.now(), count, windowMs);
    taps.current = result.taps;
    if (result.triggered) onTrigger();
  };
}
