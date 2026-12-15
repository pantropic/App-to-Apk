# Parcel — Lightweight Material 3 APK Converter & Sharer

Parcel is a lightweight **Material 3** Android utility and web companion for extracting, packaging, inspecting, and sharing installed Android apps as standalone `.apk` or `.apks` files.

## Features

- **Material 3 & Material You**: Tonal surface hierarchy, Light/Dark themes, and 4 dynamic color seeds (`Sage`, `Ocean`, `Slate`, `Clay`) in the web app, plus native Android 12+ Dynamic Color in the Jetpack Compose app.
- **One-Tap APK Packaging**: Convert single apps or batch-select multiple apps into `.apk` or `.apks` archives with configurable split configs, signature preservation, and debug-metadata stripping.
- **Integrity & Easy Sharing**: Automatic SHA-256 checksums, transfer QR codes, direct `.apk` downloads, and native Android Share Sheet integration (`Intent.ACTION_SEND` + `FileProvider` on Android; Web Share API in supported mobile browsers).
- **Local Archive Import & Web App Wrapper**: Inspect real local `.apk`, `.apks`, `.xapk`, or `.zip` archives on-device, or wrap a web app URL into a clean APK package.
- **Persistent Export History**: Manage, re-download, share, inspect, or clear exported APKs anytime.

---

## Download Android APK (GitHub Releases)

Pre-built Android APKs are published automatically to the repository's **Releases** page whenever a version tag (`v*`) is pushed or the release workflow is triggered manually:

1. Open the **Releases** section on GitHub.
2. Download the latest `parcel-v*.apk` (and optional `.sha256` checksum).
3. On your Android device, open the downloaded `.apk` and allow installing unknown apps if prompted.

---

## Publishing an APK to GitHub Releases

This repository includes a GitHub Actions workflow at [`.github/workflows/release-apk.yml`](.github/workflows/release-apk.yml) that compiles the native Material 3 Android app in [`android/`](android/) and attaches the signed APK + SHA-256 checksum directly to **GitHub Releases**.

### Option 1: Automatic on push to `main` / `master`
Push this repository to GitHub (for example using AI Studio's **Save to GitHub** or `git push`). GitHub Actions will automatically build `parcel-android.apk` and publish it to your repository's **Releases** page under `latest`.

### Option 2: Push a version tag
```bash
git tag v1.0.0
git push origin v1.0.0
```

### Option 3: Run manually in GitHub
1. Go to **Actions → Build & Release Android APK**.
2. Click **Run workflow**, enter a release tag (for example `v1.0.0`), and run it.
3. Once complete, the signed `.apk` and `.sha256` file will appear under **Releases**.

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
npx tsx --test src/utils/apkPackager.test.ts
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
- `android/` — Lightweight native Android Jetpack Compose Material 3 project (`PackageManager` + `FileProvider` + `Intent.ACTION_SEND`)
- `.github/workflows/release-apk.yml` — Automated Android APK build and GitHub Releases publisher
