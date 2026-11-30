export { SessionProvider, useSession } from './SessionProvider';
export type { OAuthLoginResult, SessionState } from './SessionProvider';
export { PasskeyCancelledError, createPasskey, passkeysSupported } from './passkeys';
export {
  checkResetToken,
  confirmPasswordReset,
  extractResetToken,
  fetchAuthSettings,
  fetchOAuthProviders,
  register,
  requestPasswordReset,
} from './service';
export type {
  AuthSettings,
  Gender,
  LoginResult,
  OAuthProvider,
  PasskeyCeremony,
  Registration,
  SessionUser,
  TwoFactorChallenge,
} from './service';
