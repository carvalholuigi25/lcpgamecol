// Passkeys through react-native-passkeys (iOS, Android and the browser's WebAuthn API).
//
// Its native module "ReactNativePasskeys" is not part of Expo Go (or a build made before
// the package was added), and the package throws while loading when the module is
// missing. Metro reports that error even inside a try/catch, so we first ask whether
// the native module exists and only then load the package. Without it, passkeys report
// "not supported" and the screens hide or disable their passkey buttons.
//
// Native apps also need the server's domain set up for passkeys (WEBAUTHN_RP_ID on the
// server, iOS associated domains "webcredentials:<domain>", Android assetlinks.json).

import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type PasskeyModule = typeof import('react-native-passkeys');

const NATIVE_MODULE = 'ReactNativePasskeys';

let loaded: PasskeyModule | null | undefined;

/** The web build uses the browser's WebAuthn API; native builds need the module compiled in. */
function nativeModuleAvailable(): boolean {
  if (Platform.OS === 'web') return true;
  try {
    return requireOptionalNativeModule(NATIVE_MODULE) !== null;
  } catch {
    return false;
  }
}

function passkeyModule(): PasskeyModule | null {
  if (loaded === undefined) {
    if (!nativeModuleAvailable()) {
      loaded = null;
      return loaded;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('react-native-passkeys') as PasskeyModule;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

export function passkeysSupported(): boolean {
  try {
    return passkeyModule()?.isSupported() ?? false;
  } catch {
    return false;
  }
}

/** Thrown when the person closes the passkey prompt; screens just stay put. */
export class PasskeyCancelledError extends Error {
  constructor() {
    super('Passkey prompt was closed.');
    this.name = 'PasskeyCancelledError';
  }
}

function isCancel(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    message.includes('cancel') ||
    message.includes('not allowed')
  );
}

function requireModule(): PasskeyModule {
  const module = passkeyModule();
  if (!module || !passkeysSupported()) {
    throw new Error('Passkeys are not available on this device.');
  }
  return module;
}

/** Ask the device to create a passkey; returns the registration JSON for the server. */
export async function createPasskey(options: Record<string, unknown>): Promise<unknown> {
  const module = requireModule();
  try {
    const credential = await module.create(options as Parameters<PasskeyModule['create']>[0]);
    if (!credential) throw new PasskeyCancelledError();
    // Drop the helper method the library adds; the server wants plain JSON.
    return JSON.parse(JSON.stringify(credential));
  } catch (error) {
    if (error instanceof PasskeyCancelledError || isCancel(error))
      throw new PasskeyCancelledError();
    throw error;
  }
}

/** Ask the device to sign in with one of its passkeys; returns the assertion JSON. */
export async function getPasskey(options: Record<string, unknown>): Promise<unknown> {
  const module = requireModule();
  try {
    const credential = await module.get(options as Parameters<PasskeyModule['get']>[0]);
    if (!credential) throw new PasskeyCancelledError();
    return credential;
  } catch (error) {
    if (error instanceof PasskeyCancelledError || isCancel(error))
      throw new PasskeyCancelledError();
    throw error;
  }
}
