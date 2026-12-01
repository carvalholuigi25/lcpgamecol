// Print the SHA-256 certificate fingerprint of the key that signs the Android app, and the
// /.well-known/assetlinks.json entry that passkeys and app links need on the server.
//
//   npm run android:sha256            release keystore (ANDROID_KEYSTORE_*), else debug
//   npm run android:sha256 -- --debug always the debug keystore
//   npm run android:sha256 -- --json  only the assetlinks.json content (to redirect to a file)
//
// Needs `keytool` (part of the JDK): on PATH, or under JAVA_HOME/bin.
// Builds signed by EAS use EAS-managed keys: get those with `npx eas-cli@latest credentials`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { androidPackage, debugKeystore, fail, IS_WINDOWS, releaseKeystore } from './common.mjs';

const args = new Set(process.argv.slice(2));
const jsonOnly = args.has('--json');
const log = jsonOnly ? () => {} : console.log;

const keystore = (args.has('--debug') ? null : releaseKeystore()) ?? debugKeystore();
if (!keystore) {
  fail(
    'No keystore found. Set ANDROID_KEYSTORE_PATH (release), or run `npx expo prebuild ' +
      '--platform android` / build once so the debug keystore exists.',
  );
}

const output = runKeytool(keystore);
const fingerprint = /SHA-?256:\s*([0-9A-F:]{95})/i.exec(output)?.[1]?.toUpperCase();
if (!fingerprint) fail(`keytool did not print a SHA-256 fingerprint:\n${output}`);

const packageName = androidPackage();
const assetLinks = [
  {
    relation: [
      'delegate_permission/common.handle_all_urls',
      'delegate_permission/common.get_login_creds',
    ],
    target: {
      namespace: 'android_app',
      package_name: packageName,
      sha256_cert_fingerprints: [fingerprint],
    },
  },
];

if (jsonOnly) {
  console.log(JSON.stringify(assetLinks, null, 2));
} else {
  log(`Keystore:  ${keystore.storeFile} (${keystore.kind})`);
  log(`Alias:     ${keystore.alias}`);
  log(`Package:   ${packageName}\n`);
  log(`SHA-256:   ${fingerprint}\n`);
  if (keystore.kind === 'debug') {
    log('⚠ This is the DEBUG key: fine for local builds, not for Play Store releases.\n');
  }
  log('Serve this at https://<your server>/.well-known/assetlinks.json:\n');
  log(JSON.stringify(assetLinks, null, 2));
}

function runKeytool({ storeFile, storePassword, alias }) {
  const exe = IS_WINDOWS ? 'keytool.exe' : 'keytool';
  const fromJavaHome = process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin', exe);
  const keytool = fromJavaHome && existsSync(fromJavaHome) ? fromJavaHome : 'keytool';
  // The password goes through the environment (-storepass:env), not the command line.
  const result = spawnSync(
    keytool,
    ['-list', '-v', '-keystore', storeFile, '-alias', alias, '-storepass:env', 'KEYTOOL_STOREPASS'],
    { encoding: 'utf8', env: { ...process.env, KEYTOOL_STOREPASS: storePassword } },
  );
  if (result.error) {
    fail(`Could not run keytool (${result.error.message}). Install a JDK or set JAVA_HOME.`);
  }
  if (result.status !== 0) fail(`keytool failed:\n${result.stdout}${result.stderr}`);
  return result.stdout;
}
