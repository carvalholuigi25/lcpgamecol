<p align="center"><img src="assets/logo.png" alt="lcpgamecol app icon" width="128" /></p>

# lcpgamecol mobile

Expo (SDK 58) + Expo Router client for Android, iOS and the web. See `../PLANS.md` for the roadmap.

## Run

```bash
cp .env.example .env.local   # set EXPO_PUBLIC_API_URL (phones need your LAN address)
npm install
npm start                    # or: npm run web / npm run android / npm run ios
```

Start the backend from the repository root (`npm run startapp`). The Expo web dev server
(`http://localhost:8081`) is in the backend's default `CORS_ORIGINS`.

## Offline game browsing

Game lists, search results and game details are saved on-device and shown immediately on
later visits while the app refreshes them from the API. Only previously loaded pages and
searches are available offline; edits and other actions still require a connection. The
saved game data is cleared when you sign out.

## Checks

```bash
npm run check     # typecheck + lint + Jest (the CI job in .github/workflows/mobile.yml)
npm run format    # Prettier
```

## Build a local Android APK

On Windows, run `scripts\android\build-apk.bat` (or `npm run android:apk`) to build a
release APK locally without EAS. The APK is copied to `build\lcpgamecol-1.0.0-release.apk`.
Pass `--debug` for a debug APK, or `--clean` to regenerate the native Android project first.
The build requires a JDK and Android SDK; a release build without a configured keystore is
signed with the debug key and is intended for sideloading/testing, not Play Store submission.

## Layout

| Path                  | What                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `src/app/`            | Expo Router screens (every file is a route): `/` splash → `(tabs)` home/search/settings  |
| `src/components/`     | Shared UI (`Chip`, `Loading`, `makeStyles`) — keep non-route code out of `src/app/`      |
| `src/features/`       | Feature modules (themes, languages, games, collections)                                  |
| `src/api/`            | `fetch` client: auth header, one retry through `/auth/refresh` after a 401, typed errors |
| `src/api/schema.d.ts` | Generated from `../openapi.json`; do not edit                                            |
| `src/auth/`           | Token storage: `expo-secure-store` on native, HttpOnly cookies on the web                |
| `src/i18n/`           | i18next over the shared `../locales/<lang>.json` (also used by the web pages)            |
| `src/theme/`          | Color, spacing and type tokens ported from the SCSS; light, dark, follow system          |

## API types

After changing a backend route or schema:

```bash
python scripts/export_openapi.py   # from the repository root; writes openapi.json
npm run api:types                  # in mobile/; regenerates src/api/schema.d.ts
```

Commit both files. CI fails when `schema.d.ts` does not match `openapi.json`.

## Translations

Strings live in `../locales/<lang>.json`, keyed by the English text, with `{name}`
placeholders. The web bundle (`scripts/minify_js.mjs`) and this app both read them, and
`metro.config.js` adds that folder to Metro's `watchFolders`.

## Logo and icons

`scripts/logo/make_logo.py` draws the logo (SVG) and `scripts/logo/render.py` renders the
app icon, Android adaptive icon layers, splash image, favicon and wordmarks into `assets/`
with headless Chrome and Pillow:

```bash
python scripts/logo/make_logo.py <tmp>/logo-svg
python scripts/logo/render.py <tmp>/logo-svg <tmp>/logo-png assets
cp <tmp>/logo-svg/favicon.svg ../public/images/favicon.svg   # the website favicon
```

The home-screen icon and the native splash only change in a new build (`npx expo run:android`
or an EAS build), not in an over-the-air update.
