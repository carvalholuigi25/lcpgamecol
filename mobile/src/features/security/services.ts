import { api } from '@/api';
import { createPasskey, type PasskeyCeremony } from '@/auth';

// routes/users/two_factor.py and routes/users/passkeys.py return untyped dicts, so their
// shapes are written out here.

/** two_factor.status() */
export type TwoFactorStatus = {
  enabled: boolean;
  /** "totp" (authenticator app) or "email". */
  method: 'totp' | 'email' | null;
  enabled_at: string | null;
  pending_method: 'totp' | 'email' | null;
  recovery_codes_left: number;
  /** Masked address, e.g. "lu***@example.com". */
  email: string | null;
  /** Whether the server can send codes by email to this account. */
  email_available: boolean;
};

/**
 * The QR image to show: the PNG when the server sends one, else the SVG, which only the
 * web build can draw (null on iOS / Android then; the key and the "open in app" button
 * still work).
 */
export function qrImageUri(
  setup: { qr_code: string; qr_code_png?: string },
  platform: string,
): string | null {
  if (setup.qr_code_png) return setup.qr_code_png;
  return platform === 'web' ? setup.qr_code : null;
}

/** POST /users/me/two-factor/setup */
export type TwoFactorSetup =
  | {
      method: 'totp';
      secret: string;
      otpauth_uri: string;
      /** SVG data URI (the website's <img> shows it; Android image views can't). */
      qr_code: string;
      /** The same code as a base64 PNG, which every platform can draw. Older servers omit it. */
      qr_code_png?: string;
    }
  | { method: 'email'; email: string | null };

export type WithRecoveryCodes = TwoFactorStatus & { recovery_codes: string[] };

export type Passkey = {
  id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
};

const base = '/users/me/two-factor';

export const fetchTwoFactor = (signal?: AbortSignal) =>
  api.get<TwoFactorStatus>(base, signal ? { signal } : {});

export const startTwoFactorSetup = (method: 'totp' | 'email') =>
  api.post<TwoFactorSetup>(`${base}/setup`, { method });

export const enableTwoFactor = (code: string) =>
  api.post<WithRecoveryCodes>(`${base}/enable`, { code: code.replace(/\s+/g, '') });

export const disableTwoFactor = (password: string) =>
  api.post<TwoFactorStatus>(`${base}/disable`, { password });

export const newRecoveryCodes = (password: string) =>
  api.post<WithRecoveryCodes>(`${base}/recovery-codes`, { password });

export const fetchPasskeys = (signal?: AbortSignal) =>
  api.get<{ items: Passkey[]; rp_id: string }>('/users/me/passkeys', signal ? { signal } : {});

/** Options from the server, the device's passkey prompt, then save the new passkey. */
export async function addPasskey(name: string): Promise<Passkey> {
  const { state, options } = await api.post<PasskeyCeremony<Record<string, unknown>>>(
    '/users/me/passkeys/options',
  );
  const credential = await createPasskey(options);
  return api.post<Passkey>('/users/me/passkeys', {
    state,
    credential,
    ...(name.trim() ? { name: name.trim() } : {}),
  });
}

export const removePasskey = (id: string) =>
  api.delete<void>(`/users/me/passkeys/${encodeURIComponent(id)}`);

/** A default name for a new passkey, e.g. "iPhone passkey". */
export function defaultPasskeyName(platform: string): string {
  const device = { ios: 'iPhone', android: 'Android', web: 'Browser' }[platform] ?? 'Device';
  return `${device} passkey`;
}
