// EXPO_PUBLIC_* values are inlined at build time; they must be read with static
// dot notation (process.env.EXPO_PUBLIC_API_URL) to be replaced.

import { Platform } from 'react-native';

const DEFAULT_PORT = 8000;

/**
 * How this platform reaches the computer running the API in development: the Android
 * emulator sees it as 10.0.2.2 ("localhost" there is the emulator itself); the iOS
 * simulator and the web share the computer's own loopback.
 */
export function devHost(os: string = Platform.OS): string {
  return os === 'android' ? '10.0.2.2' : os === 'ios' ? '127.0.0.1' : 'localhost';
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);

export function normalizeBaseUrl(url: string | undefined, os: string = Platform.OS): string {
  const value = (url ?? '').trim() || `http://${devHost(os)}:${DEFAULT_PORT}`;
  // A loopback address in .env means "the computer running the API": point it to where
  // this platform finds that computer. Real addresses (LAN IP, domain) are kept as is.
  const match = /^(https?:\/\/)(\[[^\]]+\]|[^/:]+)(.*)$/i.exec(value);
  const resolved =
    match && LOOPBACK_HOSTS.has(match[2]!.toLowerCase())
      ? `${match[1]}${devHost(os)}${match[3]}`
      : value;
  return resolved.replace(/\/+$/, '');
}

/**
 * The API server: EXPO_PUBLIC_API_URL (mobile/.env, .env.local or the build environment),
 * else the development server on port 8000. Release builds for real devices need a real
 * address there (a LAN IP or a domain): a phone's "localhost" is the phone itself.
 */
export const API_URL = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);
