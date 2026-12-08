const PREFIX = 'lcpgamecol:offline:';
const MAX_ENTRIES = 500;

type StoredValue = { value: unknown; updatedAt: number };

export async function getOfflineValue<T>(key: string): Promise<T | null> {
  const raw = localStorage.getItem(PREFIX + key);
  if (!raw) return null;

  try {
    const stored = JSON.parse(raw) as StoredValue;
    return stored.value as T;
  } catch (error) {
    console.warn(`[offline-cache] Ignoring invalid cached value for ${key}.`, error);
    localStorage.removeItem(PREFIX + key);
    return null;
  }
}

export async function setOfflineValue(key: string, value: unknown): Promise<void> {
  const storageKey = PREFIX + key;
  const stored: StoredValue = { value, updatedAt: Date.now() };
  localStorage.setItem(storageKey, JSON.stringify(stored));

  const keys = Object.keys(localStorage)
    .filter((entry) => entry.startsWith(PREFIX))
    .map((entry) => {
      try {
        const item = JSON.parse(localStorage.getItem(entry) ?? '') as StoredValue;
        return { key: entry, updatedAt: item.updatedAt };
      } catch (error) {
        console.warn(`[offline-cache] Ignoring invalid cache index entry ${entry}.`, error);
        return { key: entry, updatedAt: 0 };
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
  keys.slice(MAX_ENTRIES).forEach(({ key: oldKey }) => localStorage.removeItem(oldKey));
}

export async function clearOfflineCache(): Promise<void> {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .forEach((key) => localStorage.removeItem(key));
}
