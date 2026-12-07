// Shared helpers for the Android scripts (sha256.mjs, build-apk.mjs). Node only, no deps.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The mobile/ folder, whatever directory the script is started from. */
export const MOBILE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ANDROID_DIR = path.join(MOBILE_DIR, 'android');
export const IS_WINDOWS = process.platform === 'win32';

/**
 * Release keystore settings, from the environment (or mobile/.env.local, never committed):
 *   ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
 * Without ANDROID_KEYSTORE_PATH the scripts use the Android debug keystore.
 */

export function getActualEnvNode() {
  return process.env.NODE_ENV === 'production' || process.env.RELEASE_CHANNEL === 'production'
    ? '.env.production'
    : process.env.NODE_ENV === 'preview' || process.env.RELEASE_CHANNEL === 'preview'
      ? '.env.preview'
      : process.env.NODE_ENV === 'development' || process.env.RELEASE_CHANNEL === 'development'
        ? '.env.development'
        : process.env.NODE_ENV === 'local' || process.env.RELEASE_CHANNEL === 'local'
          ? '.env.local'
          : '.env';
}

export function releaseKeystore() {
  const envpth = getActualEnvNode();
  loadEnvFile(path.join(MOBILE_DIR, envpth));
  const file = process.env.ANDROID_KEYSTORE_PATH?.trim();
  if (!file) return null;
  const storeFile = path.resolve(MOBILE_DIR, file);
  if (!existsSync(storeFile)) fail(`ANDROID_KEYSTORE_PATH points to a missing file: ${storeFile}`);
  const storePassword = process.env.ANDROID_KEYSTORE_PASSWORD;
  const alias = process.env.ANDROID_KEY_ALIAS;
  if (!storePassword || !alias) {
    fail('Set ANDROID_KEYSTORE_PASSWORD and ANDROID_KEY_ALIAS along with ANDROID_KEYSTORE_PATH.');
  }
  return {
    kind: 'release',
    storeFile,
    storePassword,
    alias,
    keyPassword: process.env.ANDROID_KEY_PASSWORD || storePassword,
  };
}

/** The debug keystore Gradle signs with: the generated project's, else the SDK default. */
export function debugKeystore() {
  const candidates = [
    path.join(ANDROID_DIR, 'app', 'debug.keystore'),
    path.join(homedir(), '.android', 'debug.keystore'),
  ];
  const storeFile = candidates.find((file) => existsSync(file));
  if (!storeFile) return null;
  return {
    kind: 'debug',
    storeFile,
    storePassword: 'android',
    alias: 'androiddebugkey',
    keyPassword: 'android',
  };
}

/** android.package from app.config.ts (ANDROID_PACKAGE overrides it). */
export function androidPackage() {
  if (process.env.ANDROID_PACKAGE) return process.env.ANDROID_PACKAGE;
  const config = readFileSync(path.join(MOBILE_DIR, 'app.config.ts'), 'utf8');
  const match = /\bpackage:\s*['"]([\w.]+)['"]/.exec(config);
  if (!match) fail('Could not find android.package in app.config.ts; set ANDROID_PACKAGE.');
  return match[1];
}

/** expo.version from app.config.ts, for naming the APK. */
export function appVersion() {
  const config = readFileSync(path.join(MOBILE_DIR, 'app.config.ts'), 'utf8');
  const pkgVersion = readFileSync(path.join(MOBILE_DIR, 'package.json'), 'utf8');
  return (
    /\bversion:\s*['"]([\w.-]+)['"]/.exec(config)?.[1] ??
    JSON.parse(pkgVersion).version ??
    process.env.APP_VERSION ??
    '0.0.0'
  );
}

/** KEY=value lines into process.env, without overriding variables already set. */
function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

export function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}
