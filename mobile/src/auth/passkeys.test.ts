// Expo Go and builds made before react-native-passkeys was added have no
// "ReactNativePasskeys" native module. Loading the package there throws, and Metro shows
// that error even when it is caught, so the package must not be loaded at all.
// (jest.mock calls are hoisted above the import.)
import { createPasskey, passkeysSupported } from './passkeys';

const mockLoadPackage = jest.fn();

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => null) }));
jest.mock('react-native-passkeys', () => {
  mockLoadPackage();
  throw new Error("Cannot find native module 'ReactNativePasskeys'");
});

describe('passkeys without the native module', () => {
  it('reports "not supported" without loading the package', () => {
    expect(passkeysSupported()).toBe(false);
    expect(mockLoadPackage).not.toHaveBeenCalled();
  });

  it('refuses to create a passkey with a clear message', async () => {
    await expect(createPasskey({})).rejects.toThrow('Passkeys are not available on this device.');
    expect(mockLoadPackage).not.toHaveBeenCalled();
  });
});
