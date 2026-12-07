// EXPO_PUBLIC_* values are inlined at build time; they must be read with static
// dot notation (process.env.EXPO_PUBLIC_API_URL) to be replaced.

import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEFAULT_PORT = 8000;

/**
 * Addresses a server *listens* on ("every interface"), which no client can connect to:
 * a phone asked to reach 0.0.0.0 reaches nothing. Treated as "no address given".
 */
const WILDCARD_HOSTS = new Set(['0.0.0.0', '::', '[::]']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * How this platform reaches the computer running the API when nothing better is known:
 * the Android emulator sees the computer as 10.0.2.2 (its own "localhost" is the
 * emulator); the iOS simulator and the web share the computer's loopback.
 */

export function getActualEnv() {
  return process.env.NODE_ENV === 'production' || process.env.RELEASE_CHANNEL === 'production';
}

export function devHost(os: string = Platform.OS): string {
  const isRelease = getActualEnv();
  const iplocalorprod = isRelease ? '0.0.0.0' : '10.0.2.2';
  return os === 'android' ? iplocalorprod : os === 'ios' ? '127.0.0.1' : 'localhost';
}

/**
 * The computer Metro serves this development build from, as the phone sees it
 * ("192.168.1.20:8081" → "192.168.1.20"): the API runs on that same computer, and a physical
 * phone on the same Wi-Fi reaches it there. Null in release builds (no Metro) and when Metro
 * runs on loopback (then the platform default above is the better guess).
 */
export function metroHost(hostUri: string | null | undefined = Constants.expoConfig?.hostUri) {
  const host = hostOf(hostUri ? `http://${hostUri}` : null);
  return host && !WILDCARD_HOSTS.has(host) && !LOOPBACK_HOSTS.has(host) ? host : null;
}

/** The host part of a URL ("http://[::1]:8000/x" → "[::1]"), lowercased; null if none. */
function hostOf(url: string | null | undefined): string | null {
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?(\[[^\]]*\]|[^/:?#]+)/i.exec(url ?? '');
  return match ? match[1]!.toLowerCase() : null;
}

/**
 * The API base URL, in order of preference:
 * 1. `url` (EXPO_PUBLIC_API_URL) as given, e.g. a domain, a LAN IP, or "localhost" with
 *    `adb reverse tcp:8000 tcp:8000` (npm run android-map-localhost). If its host is a
 *    wildcard such as 0.0.0.0, the host is swapped for 2. or 3. and the rest is kept.
 * 2. In development, the computer Metro runs on (see metroHost), port 8000.
 * 3. The platform default (devHost), port 8000.
 */
export function normalizeBaseUrl(
  url: string | null | undefined = process.env.EXPO_PUBLIC_API_URL,
  os: string = Platform.OS,
  devServer: string | null = metroHost(),
): string {
  const explicit = (url ?? '').trim().replace(/\/+$/, '');
  const host = hostOf(explicit);
  const fallbackHost = devServer ?? devHost(os);

  if (explicit && host && !WILDCARD_HOSTS.has(host)) return explicit;
  if (explicit && host) {
    // Keep the scheme, port and path; only the unreachable host changes.
    return explicit.replace(
      /^([a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?)(\[[^\]]*\]|[^/:?#]+)/i,
      `$1${fallbackHost}`,
    );
  }
  return `http://${fallbackHost}:${DEFAULT_PORT}`;
}

/**
 * The API server (and the base for uploaded images and videos). Release builds have no
 * Metro to fall back on, so they need a real address in EXPO_PUBLIC_API_URL (a LAN IP such
 * as http://192.168.1.20:8000, or a domain): see mobile/.env.example.
 */
export const API_URL = normalizeBaseUrl();

if (!__DEV__ && WILDCARD_HOSTS.has(hostOf(process.env.EXPO_PUBLIC_API_URL) ?? '')) {
  console.warn(
    `[config] EXPO_PUBLIC_API_URL (${process.env.EXPO_PUBLIC_API_URL}) is not an address a ` +
      `phone can reach; using ${API_URL}. Set a LAN IP or domain for release builds.`,
  );
}
