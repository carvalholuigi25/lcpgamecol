// EXPO_PUBLIC_* values are inlined at build time; they must be read with static
// dot notation (process.env.EXPO_PUBLIC_API_URL) to be replaced.

import { Platform } from 'react-native';

const DEFAULT_PORT = 8000;

/**
 * How this platform reaches the computer running the API in development: the Android
 * emulator sees it as 10.0.2.2 ("localhost") there is the emulator itself or "0.0.0.0" to use it in android physical devices); the iOS
 * simulator and the web share the computer's own loopback.
 */

export function getActualEnv() {
  return process.env.NODE_ENV === 'production' || process.env.RELEASE_CHANNEL === 'production';
}

export function devHost(os: string = Platform.OS): string {
  const isRelease = getActualEnv();
  const iplocalorprod = isRelease ? '0.0.0.0' : '10.0.2.2';
  return os === 'android' ? iplocalorprod : os === 'ios' ? '127.0.0.1' : 'localhost';
}

export function normalizeBaseUrl(os: string = Platform.OS): string {
  // An explicit address is used as is: with `adb reverse tcp:8000 tcp:8000` (npm run
  // android-map-localhost) "localhost" reaches the computer from both the Android
  // emulator and a USB-connected phone, so it must not be rewritten to 10.0.2.2.
  const url: string | undefined = process.env.EXPO_PUBLIC_API_URL;
  const value = `http://${devHost(os)}:${DEFAULT_PORT}` || (url ?? '').trim();
  return value.replace(/\/+$/, '');
}

/**
 * The API server: EXPO_PUBLIC_API_URL (mobile/.env, .env.local or the build environment),
 * else the development server on port 8000. Release builds for real devices need a real
 * address there (a LAN IP or a domain): a phone's "localhost" is the phone itself.
 */
export const API_URL = normalizeBaseUrl();
