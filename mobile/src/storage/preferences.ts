import * as SecureStore from 'expo-secure-store';

// Small, non-secret UI preferences (theme, list mode). expo-secure-store is already part of
// the app, and its synchronous API lets providers read the saved value on first render.
// Keys may only use letters, numbers, ".", "-" and "_".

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
    return SecureStore.getItem(prefix + key);
  } catch {
    return null;
  }
}

export function writePreference(key: PreferenceKey, value: string): void {
  try {
    SecureStore.setItem(prefix + key, value);
  } catch {
    // Not saved; the choice still applies until the app restarts.
  }
}
