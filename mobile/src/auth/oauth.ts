import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { oauthStartUrl } from './service';

/** The route the server sends the browser back to (src/app/oauth.tsx). */
export const OAUTH_RETURN_PATH = 'oauth';

export type OAuthOutcome =
  | { kind: 'code'; code: string }
  | { kind: 'cancelled' }
  /** The server's reason, e.g. "sign-in", "registration-closed", "sign-in-closed". */
  | { kind: 'error'; reason: string };

/** Read `code` or `error` from the URL the server redirected to (any scheme). */
export function parseOAuthReturn(url: string): OAuthOutcome {
  const query = url.split('#')[0]?.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  const code = params.get('code');
  if (code) return { kind: 'code', code };
  return { kind: 'error', reason: params.get('error') || 'sign-in' };
}

/**
 * Sign in with Google or Microsoft in the system browser. The server finishes the OpenID
 * Connect flow, then redirects to this app (lcpgamecol://oauth, or the web build's /oauth)
 * with a one-time code; tokens never travel in the URL.
 */
export async function startOAuth(provider: string): Promise<OAuthOutcome> {
  const returnUrl = Linking.createURL(OAUTH_RETURN_PATH);
  const result = await WebBrowser.openAuthSessionAsync(
    oauthStartUrl(provider, returnUrl),
    returnUrl,
  );
  if (result.type !== 'success') return { kind: 'cancelled' };
  return parseOAuthReturn(result.url);
}
