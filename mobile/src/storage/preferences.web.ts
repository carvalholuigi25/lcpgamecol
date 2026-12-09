// Web build: plain localStorage (private windows or blocked storage just don't remember).

export type PreferenceKey =
  | 'theme'
  | 'gamesListMode'
  | 'releasesListMode'
  | 'language'
  | 'newsSource'
  | 'timeZone'
  | 'accessibility';

const prefix = 'pref.';

export function readPreference(key: PreferenceKey): string | null {
  try {
    return globalThis.localStorage?.getItem(prefix + key) ?? null;
  } catch {
    return null;
  }
}

export function writePreference(key: PreferenceKey, value: string): void {
  try {
    globalThis.localStorage?.setItem(prefix + key, value);
  } catch {
    // Not saved; the choice still applies for this visit.
  }
}
