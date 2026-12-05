import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'lcpgamecol-offline.db';
const MAX_ENTRIES = 500;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  databasePromise ??= SQLite.openDatabaseAsync(DATABASE_NAME)
    .then(async (database) => {
      await database.execAsync(`
      CREATE TABLE IF NOT EXISTS offline_cache (
        cache_key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
      return database;
    })
    .catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  return databasePromise;
}

export async function getOfflineValue<T>(key: string): Promise<T | null> {
  const database = await openDatabase();
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM offline_cache WHERE cache_key = ?',
    key,
  );
  if (!row) return null;

  try {
    return JSON.parse(row.value) as T;
  } catch (error) {
    console.warn(`[offline-cache] Ignoring invalid cached value for ${key}.`, error);
    await database.runAsync('DELETE FROM offline_cache WHERE cache_key = ?', key);
    return null;
  }
}

export async function setOfflineValue(key: string, value: unknown): Promise<void> {
  const database = await openDatabase();
  await database.runAsync(
    `INSERT INTO offline_cache (cache_key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    JSON.stringify(value),
    Date.now(),
  );
  await database.runAsync(
    `DELETE FROM offline_cache
     WHERE cache_key IN (
       SELECT cache_key FROM offline_cache
       ORDER BY updated_at DESC, rowid DESC
       LIMIT -1 OFFSET ?
     )`,
    MAX_ENTRIES,
  );
}

export async function clearOfflineCache(): Promise<void> {
  const database = await openDatabase();
  await database.runAsync('DELETE FROM offline_cache');
}
