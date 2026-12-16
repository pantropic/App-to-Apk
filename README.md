# Parcel v2.0.0

**Save, inspect, package, and share Android apps as APK or APKS files.**

Parcel is a lightweight Material 3 Android app with a web companion. The native
app works locally on your device, so you can export installed apps without
uploading them to a server.

[Download the latest Android APK](https://github.com/pantropic/App-to-Apk/releases/latest)
· [View all releases](https://github.com/pantropic/App-to-Apk/releases)
· [Source code](https://github.com/pantropic/App-to-Apk)

## What's new in v2.0.0

- **Save exports to a chosen folder.** Choose a destination once and save
  future APK and APKS exports there. Android uses the system folder picker; the
  web companion supports File System Access where available and remembers your
  folder preference.
- **Manage your save folder in Settings.** See the current destination, change
  it, or reset it at any time.
- **Choose your appearance.** Use System, Light, or Dark theme, enable or
  disable the latest Material 3 design, and choose between system colors and a
  custom tonal seed.
- **Updated Parcel branding.** Find the new Material-inspired logo and a link
  to the project on GitHub in Settings.
- **Updated Android toolchain.** AGP 8.10.0, Kotlin 2.1.21, Compose BOM
  2025.12.00, Gradle 8.11.1, and Android SDK 36.

## Features

- **Save and share APKs.** Export a single APK or a split APKS bundle to your
  chosen folder, or share it using Android's Share Sheet. The web companion
  supports browser sharing and QR codes.
- **Handle split apps.** Parcel detects split APKs and lets you export the full
  bundle (`.apks`) or just the base APK (`.apk`).
- **Inspect archives.** Import and inspect local APK, APKS, XAPK, and ZIP files.
- **Verify exports.** Generate SHA-256 checksums for exported files.
- **Work locally.** The native Android app runs on-device and requires no
  network permission.

## Download and install

1. Open the [latest release](https://github.com/pantropic/App-to-Apk/releases/latest).
2. Download `parcel-v2.0.0.apk` (or `parcel-android.apk` from a latest build).
   The release also includes a `.sha256` checksum.
3. Open the APK on your Android device and allow installation from this source
   if prompted.

## Build and publish a release

The [Build & Release Android APK workflow](.github/workflows/release-apk.yml)
builds the native app, generates a SHA-256 checksum, and uploads both files to
GitHub Releases.

To publish a versioned release, push a `v*` tag after the source changes have
been pushed:

```bash
git tag v2.0.0
git push origin v2.0.0
```

You can also run **Actions → Build & Release Android APK** and enter a release
tag such as `v2.0.0`. Pushes to `main` or `master` publish a `latest` release
asset named `parcel-android.apk`.

By default, the APK is signed with a debug key for sideloading. To sign with
your own release keystore, add these repository Actions secrets:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded `.jks` or `.keystore` file |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Signing key alias |
| `ANDROID_KEY_PASSWORD` | Signing key password |

## Run locally

### Web app

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Run the web app checks and production build:

```bash
npx tsx --test src/utils/apkPackager.test.ts
npm run lint
npm run build
```

### Native Android app

Open `android/` in Android Studio, or build from the command line with JDK 17
and Gradle 8.11.1:

```bash
cd android
gradle :app:assembleRelease
```

The APK is written to
`android/app/build/outputs/apk/release/`.

## Project structure

- `src/` — React, TypeScript, and Vite web companion, including APK packaging
  utilities and tests.
- `android/` — Kotlin and Jetpack Compose Android app.
- `.github/workflows/release-apk.yml` — Android build and GitHub Releases
  workflow.
