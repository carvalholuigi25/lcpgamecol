import type { ExpoConfig } from 'expo/config';
import { version } from './package.json';

const getVersion = () => {
  // The version is set in .env files and read by the app through process.env in src/config.ts.
  // It is also set in package.json, which is read here. The app uses the first non-empty value.
  return process.env.VERSION ?? version ?? '1.0.0';
};

// The API address comes from EXPO_PUBLIC_API_URL (see .env.example). The app reads it
// through process.env in src/config.ts; it is repeated in `extra` so tools that inspect
// the config (and Constants.expoConfig) can see which backend a build points at.
const config: ExpoConfig = {
  name: 'lcpgamecol',
  slug: 'lcpgamecolwapp',
  scheme: 'lcpgamecol',
  version: getVersion(),
  orientation: 'portrait',
  icon: './assets/icon.png',
  // "automatic" lets the app follow the system light/dark setting.
  userInterfaceStyle: 'automatic',
  owner: 'luiscardev29',
  ios: {
    supportsTablet: true,
    // Passkeys on iOS need the server's domain (WEBAUTHN_RP_ID on the backend) linked to the
    // app: set EXPO_PUBLIC_PASSKEY_DOMAIN and serve /.well-known/apple-app-site-association
    // with a "webcredentials" entry for this app from that domain.
    ...(process.env.EXPO_PUBLIC_PASSKEY_DOMAIN
      ? { associatedDomains: [`webcredentials:${process.env.EXPO_PUBLIC_PASSKEY_DOMAIN}`] }
      : {}),
  },
  android: {
    adaptiveIcon: {
      // Logo tile navy (assets/logo.svg); shown behind the foreground if the image is missing.
      backgroundColor: '#171333',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    package: 'com.luiscardev29.lcpgamecolwapp',
  },
  web: {
    bundler: 'metro',
    favicon: './assets/favicon.png',
  },
  plugins: [
    './plugins/withShortWindowsCmakePaths',
    'expo-router',
    ['expo-localization', { supportedLocales: ['en', 'pt', 'de', 'fr', 'it', 'es', 'ja', 'hu'] }],
    'expo-secure-store',
    'expo-sqlite',
    'expo-status-bar',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Allow lcpgamecol to access your photos to set your profile avatar or cover.',
      },
    ],
    // Native splash shown before JS loads; matches the in-app splash (src/app/index.tsx)
    // and the theme background tokens (src/theme/tokens.ts).
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 128,
        resizeMode: 'contain',
        backgroundColor: '#f4f5ef',
        dark: { image: './assets/splash-icon.png', backgroundColor: '#151d1c' },
      },
    ],
    'expo-image',
    // Game trailers that are video files play in-app with custom controls
    // (src/features/video); YouTube trailers use react-native-webview, which needs no plugin.
    'expo-video',
    // Google / Microsoft sign-in opens in an auth session (src/auth/oauth.ts).
    'expo-web-browser',
    [
      'expo-build-properties',
      {
        android: {
          // The API (and uploaded images / videos) is plain http on the LAN in development and
          // in the APKs built for the phone (EXPO_PUBLIC_API_URL); Android 9+ blocks http in
          // release builds unless this is set. Drop it once the API is served over https.
          usesCleartextTraffic: true,
          compileSdkVersion: 37,
          targetSdkVersion: 36,
          buildToolsVersion: '37.0.0',
        },
        ios: {
          deploymentTarget: '16.4',
        },
      },
    ],
  ],
  // Over-the-air updates (expo-updates). Updates published for one app version only reach
  // builds of that same version. EXPO_PUBLIC_UPDATES_URL is the update server, e.g.
  // https://u.expo.dev/<eas-project-id>. Without it, updates stay off and the
  // Settings screen says so.
  runtimeVersion: { policy: 'appVersion' },
  ...(process.env.EXPO_PUBLIC_UPDATES_URL
    ? { updates: { url: process.env.EXPO_PUBLIC_UPDATES_URL, checkAutomatically: 'ON_LOAD' } }
    : {}),
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    eas: {
      projectId: process.env.PROJECT_ID ?? '911a6b41-a33f-47f9-9472-ab9e8cfda070',
    },
  },
};

export default config;
