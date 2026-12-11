# Build instructions

This project has a FastAPI web application and an Expo client in `mobile/`. The web
build generates CSS and JavaScript assets; it does not produce a standalone executable.

## Requirements

- Python 3.14.6 (see `.python-version`)
- Node.js and npm
- Android builds: JDK 17, Android SDK, and an Android emulator or device to run the app
- iOS builds: macOS with Xcode and its iOS SDK

## Web application

Run these commands from the repository root.

### Windows (PowerShell)

Copy the activate.bat, activate.ps1 and activate.sh from scripts\pyenvact to the your Scripts folder inside of .venv

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip install "msgpack>=1.2.3"
npm install
Copy-Item config_sample.env.txt config.env
```

Edit `config.env` before running the server. At minimum, set a strong `JWT_SECRET`,
configure an administrator in `AUTH_USERS` (or `AUTH_USERNAME` and `AUTH_PASSWORD`),
and set `AUTH_COOKIE_SECURE=false` for local HTTP development.

Build the static assets and start the development server:

```powershell
npm run build
npm run startapp
```

Or use `npm start` to build the assets and start the server in one step. The app is
available at <http://127.0.0.1:8000>.

### Linux and macOS (Bash)

Run these commands from the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install "msgpack>=1.2.3"
npm install
cp config_sample.env.txt config.env
```

Edit `config.env` with the same local settings described above. Then build and run:

```bash
npm run build
python -m uvicorn main:app --reload --env-file config.env
```

The app is available at <http://127.0.0.1:8000>. To rebuild CSS and JavaScript
automatically while developing, use `npm run startw` on Windows or
`npm run startwlinux` on Linux/macOS.

The first server start creates the SQLite database and applies pending migrations.
Optional initial game and achievement data can be loaded with:

```bash
python -c "from backend.database.database import seed_database; seed_database()"
```

## Expo client

Install the mobile dependencies from the repository root:

```text
npm --prefix mobile install
```

Copy `mobile/.env.example` to `mobile/.env.local` and set `EXPO_PUBLIC_API_URL` to
the backend address reachable by the client. A physical phone needs the computer's
LAN address; Android emulators can use `http://10.0.2.2:8000`.

### Web

From the repository root, start the Expo web development server:

```text
npm run mobile:web
```

For a static web export, run this from `mobile/`:

```text
npx expo export --platform web
```

The exported site is written to `mobile/dist/`.

### Android (Windows, Linux, or macOS)

Install JDK 17 and the Android SDK, and set `JAVA_HOME` and `ANDROID_HOME` to their
installation directories. From the repository root, build a release APK:

```text
npm run mobile:android:apk
```

The APK is copied to `mobile/build/`. To build a debug APK instead:

```text
npm --prefix mobile run android:apk -- --debug
```

A release build uses the configured release keystore when available; without one,
it is signed with the debug key for testing and sideloading only. Configure the
keystore using the `ANDROID_KEYSTORE_*` values documented in
`mobile/.env.example` before producing a distributable release.

### iOS (macOS only)

Install Xcode and its iOS SDK, then install the mobile dependencies as above. From
the repository root, run the app in the iOS simulator:

```text
npm run mobile:ios
```

This uses Expo's local native build and requires Xcode. Windows and Linux can run
the Expo web client and build Android, but cannot compile the native iOS app.

## Checks

Run the backend tests from the repository root:

```text
python -m pytest
```

Run the mobile type, lint, and test checks:

```text
npm --prefix mobile run check
```
