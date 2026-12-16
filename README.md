# Parcel v3 — Lightweight Material 3 APK Converter, Installer & Sharer

Parcel is a lightweight **Material 3** Android app and web companion for extracting, packaging, installing, saving, inspecting, and sharing Android apps as `.apk`, **Split APK**, `.xapk`, `.apks`, and `.apkm` packages completely offline.

**Author:** AK  
**Repository:** [https://github.com/pantropic/App-to-Apk](https://github.com/pantropic/App-to-Apk)

## What's New in v3

- **Stability & Debug Polish**: Hardened ZIP/APK central directory boundary checks, nested `base.apk` manifest parsing for `.apks`/`.apkm` bundles, timer/memory cleanup, and smoother Android status bar & installer session state handling.
- **Multi-Format Package Installer Tab**: Dedicated **Installer** bottom tab supporting `.apk`, **Split APK** sets, `.xapk`, `.apks`, and `.apkm` files with archive verification, split selection, and native Android `PackageInstaller` sessions.
- **Save APK Directly to Device Folder**: Pick a single destination folder once (`OpenDocumentTree` on Android; File System Access / persistent folder preference on Web) and save all future `.apk` / `.apks` exports directly into that directory without being asked again.
- **Change Save Folder in Settings**: View your current destination directory and switch or reset it anytime from **Settings**.
- **Light, Dark & System Appearance**: Explicit **System**, **Light**, and **Dark** theme modes.
- **Latest Material Design & System Colors Toggles**: Switch **Latest Material Design (M3)** on/off and toggle **Match system colors** (Android 12+ Dynamic Color / System palette vs custom tonal seed).
- **Parcel Material Logo & Direct GitHub Link**: Google-style Material Design Parcel logo and direct link to `https://github.com/pantropic/App-to-Apk` in Settings.
- **Updated Tooling & Libraries**: Built with AGP `8.10.0`, Kotlin `2.1.21`, Jetpack Compose BOM `2025.12.00`, `activity-compose` `1.10.1`, `core-ktx` `1.16.0`, `documentfile` `1.1.0`, `compileSdk 36`, and Gradle `8.11.1`.

## Features

- **Package Installer (APK · Split APK · XAPK · APKS · APKM)**: Pick standalone APKs, multiple split `.apk` files, or container archives (`.xapk`, `.apks`, `.apkm`), verify entries and manifests, and install natively on Android via `PackageInstaller.Session`.
- **One-Tap Save & Share**: Save extracted `.apk` or split `.apks` bundles directly to your chosen folder, or share via Android's `Intent.ACTION_SEND` + `FileProvider` (and Web Share API + QR codes in the web companion).
- **Split App Bundle Support**: Automatically detects split APKs and offers Full Bundle (`.apks`) or Base APK (`.apk`) options.
- **Integrity Verification**: Automatic SHA-256 checksums and local archive inspection.
- **100% Local & Offline**: Native Android app runs completely on-device with zero network permissions.

---

## Download Android APK (GitHub Releases)

Pre-built Android APKs are published automatically to the repository's **Releases** page whenever a push lands on `main`/`master`, a version tag (`v*`) is pushed, or the release workflow is triggered manually:

1. Open [Releases](https://github.com/pantropic/App-to-Apk/releases).
2. Download the latest `parcel-v3.apk` or `parcel-android.apk` (and optional `.sha256` checksum).
3. On your Android device, open the downloaded `.apk` and allow installing unknown apps if prompted.

---

## Publishing Parcel v3 to GitHub Releases

This repository includes a GitHub Actions workflow at [`.github/workflows/release-apk.yml`](.github/workflows/release-apk.yml) that compiles the native Material 3 Android app in [`android/`](android/) and attaches the signed APK + SHA-256 checksum directly to **GitHub Releases**.

### Option 1: Push v3 tag
```bash
git add .
git commit -m "Release Parcel v3"
git push origin main
git tag v3
git push origin v3
```

### Option 2: Run manually in GitHub
1. Go to **Actions → Build & Release Android APK**.
2. Click **Run workflow**, keep or enter `v3`, and run it.
3. Once complete, `parcel-v3.apk` and `parcel-v3.apk.sha256` will appear under **Releases**.

### Optional: Sign Releases with Your Own Android Keystore
By default, the workflow signs the release APK with a debug key so it can be sideloaded immediately. To sign with your own release keystore, add these **Repository Secrets** in GitHub (**Settings → Secrets and variables → Actions**):

- `ANDROID_KEYSTORE_BASE64`: Base64-encoded `.jks` or `.keystore` file (`base64 -w 0 release.jks`)
- `ANDROID_KEYSTORE_PASSWORD`: Keystore password
- `ANDROID_KEY_ALIAS`: Signing key alias
- `ANDROID_KEY_PASSWORD`: Signing key password

---

## Running Locally

### Web App (React + Vite + Tailwind CSS)
```bash
npm install
npm run dev
```

Run unit tests and type checks:
```bash
npx tsx --test src/utils/*.test.ts
npm run lint
npm run build
```

### Native Android App (Kotlin + Jetpack Compose Material 3)
Open the [`android/`](android/) folder in **Android Studio** (Ladybug or newer) and run on a device/emulator, or build via Gradle:

```bash
cd android
gradle :app:assembleRelease
```

The built APK is output to `android/app/build/outputs/apk/release/`.

---

## Project Structure

- `src/` — Material 3 web app (React, TypeScript, Tailwind CSS v4, pure PKZIP/APK packager, and `node:test` unit tests)
- `android/` — Lightweight native Android Jetpack Compose Material 3 v3 project (`PackageManager` + `PackageInstaller` + `OpenDocumentTree` + `DocumentFile` + `FileProvider` + `Intent.ACTION_SEND`)
- `.github/workflows/release-apk.yml` — Automated Android APK build and GitHub Releases publisher
