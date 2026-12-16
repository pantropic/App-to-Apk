import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidProjectZip,
  buildApkBytes,
  computeSha256Hex,
  filterAndSortApps,
  formatApkFilename,
  formatBytes,
  generateQrMatrix,
  inspectZipArchive,
} from './apkPackager';
import { INSTALLED_APPS } from '../data/installedApps';

test('buildApkBytes generates a valid PKZIP/APK archive inspectable by inspectZipArchive', () => {
  const signal = INSTALLED_APPS.find((a) => a.id === 'app-signal');
  assert.ok(signal, 'Signal seed app should exist');

  const { bytes, entries } = buildApkBytes(signal, {
    format: 'apk',
    includeSplits: true,
    stripDebugInfo: true,
    signArchive: true,
    filenamePattern: 'name_version',
  });

  // Verify PKZIP local file header signature (PK\x03\x04)
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const parsed = inspectZipArchive(bytes);
  const parsedNames = parsed.map((e) => e.name);
  assert.deepEqual(parsedNames, entries);
  assert.ok(parsedNames.includes('AndroidManifest.xml'));
  assert.ok(parsedNames.includes('META-INF/MANIFEST.MF'));
  assert.ok(parsedNames.includes('META-INF/CERT.SF'));
  assert.ok(parsedNames.includes('classes.dex'));
  assert.equal(parsedNames.includes('META-INF/debug-symbols.txt'), false);
});

test('buildApkBytes includes split metadata entries for split APKs when enabled', () => {
  const firefox = INSTALLED_APPS.find((a) => a.id === 'app-firefox');
  assert.ok(firefox && firefox.isSplitApk);

  const { entries } = buildApkBytes(firefox, {
    format: 'apks',
    includeSplits: true,
    stripDebugInfo: false,
    signArchive: true,
    filenamePattern: 'package_versionCode',
  });

  assert.ok(entries.some((e) => e.startsWith('splits/split_config.arm64_v8a.apk')));
  assert.ok(entries.includes('META-INF/debug-symbols.txt'));
});

test('computeSha256Hex returns a deterministic 64-character lowercase hex digest', async () => {
  const sample = new TextEncoder().encode('parcel-apk-test');
  const hash1 = await computeSha256Hex(sample);
  const hash2 = await computeSha256Hex(sample);
  assert.equal(hash1.length, 64);
  assert.match(hash1, /^[a-f0-9]{64}$/);
  assert.equal(hash1, hash2);
});

test('formatApkFilename supports all naming conventions and sanitizes characters', () => {
  const sample = {
    name: 'Calculator (Pro) / 2',
    packageName: 'com.google.android.calculator',
    versionName: '8.7 (682)',
    versionCode: 87001124,
  };

  assert.equal(
    formatApkFilename(sample, 'name_version', 'apk'),
    'Calculator_Pro_2_8.7_682.apk',
  );
  assert.equal(
    formatApkFilename(sample, 'package_versionCode', 'apks'),
    'com.google.android.calculator_v87001124.apks',
  );
  assert.equal(formatApkFilename(sample, 'name_only', 'apk'), 'Calculator_Pro_2.apk');
});

test('filterAndSortApps filters by category, split flag, search query, and sorts cleanly', () => {
  const userApps = filterAndSortApps(INSTALLED_APPS, '', 'user', 'name');
  assert.ok(userApps.every((a) => a.category === 'user'));
  assert.ok(userApps[0].name.localeCompare(userApps[1].name) <= 0);

  const splitApps = filterAndSortApps(INSTALLED_APPS, '', 'split', 'size');
  assert.ok(splitApps.length >= 3);
  assert.ok(splitApps.every((a) => a.isSplitApk));
  assert.ok(splitApps[0].sizeBytes >= splitApps[1].sizeBytes);

  const queryMatch = filterAndSortApps(INSTALLED_APPS, 'securesms', 'all', 'name');
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].name, 'Signal');
});

test('formatBytes renders readable human sizes', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(61_240_320), '58.4 MB');
});

test('generateQrMatrix produces deterministic 21x21 boolean grid with finder corners', () => {
  const m1 = generateQrMatrix('parcel://org.thoughtcrime.securesms/7.28.4');
  const m2 = generateQrMatrix('parcel://org.thoughtcrime.securesms/7.28.4');
  assert.equal(m1.length, 21);
  assert.equal(m1[0].length, 21);
  assert.equal(m1[0][0], true);
  assert.equal(m1[3][3], true);
  assert.deepEqual(m1, m2);
});

test('buildAndroidProjectZip builds valid ZIP containing complete Parcel v3 Jetpack Compose Material 3 source files', () => {
  const zipBytes = buildAndroidProjectZip();
  const entries = inspectZipArchive(zipBytes);
  const names = entries.map((e) => e.name);
  assert.ok(names.includes('parcel-android/settings.gradle.kts'));
  assert.ok(names.includes('parcel-android/gradle.properties'));
  assert.ok(names.includes('parcel-android/build.gradle.kts'));
  assert.ok(names.includes('parcel-android/app/build.gradle.kts'));
  assert.ok(names.includes('parcel-android/app/proguard-rules.pro'));
  assert.ok(names.includes('parcel-android/app/src/main/res/values/strings.xml'));
  assert.ok(names.some((n) => n.endsWith('MainActivity.kt')));
  assert.ok(names.some((n) => n.endsWith('ApkExtractor.kt')));
  assert.ok(names.some((n) => n.endsWith('InstallStatusReceiver.kt')));
  assert.ok(names.some((n) => n.endsWith('ApkPackageInstaller.kt')));
  assert.ok(names.some((n) => n.endsWith('ParcelPrefs.kt')));
  assert.ok(names.some((n) => n.endsWith('AndroidManifest.xml')));

  const rawText = new TextDecoder().decode(zipBytes);
  assert.ok(rawText.includes('val safeVersion = app.versionName.replace'));
  assert.ok(rawText.includes('versionCode = 4'));
  assert.ok(rawText.includes('versionName = "3.0"'));
  assert.ok(rawText.includes('VERSION_LABEL = "v3"'));
  assert.ok(rawText.includes('OpenDocumentTree'));
  assert.ok(rawText.includes('REQUEST_INSTALL_PACKAGES'));
  assert.ok(rawText.includes('BackHandler(enabled = activeTab != HomeTab.APPS)'));
  assert.ok(rawText.includes('"*/*"'));
  assert.ok(rawText.includes('https://github.com/pantropic/App-to-Apk'));
});

test('buildApkBytes XML-escapes special characters in AndroidManifest.xml', () => {
  const customApp = {
    ...INSTALLED_APPS[0],
    name: 'News & "Weather" <Pro>',
    versionName: '1.0 & beta',
  };
  const { bytes } = buildApkBytes(customApp, {
    format: 'apk',
    includeSplits: false,
    stripDebugInfo: true,
    signArchive: true,
    filenamePattern: 'name_version',
  });
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('android:label="News &amp; &quot;Weather&quot; &lt;Pro&gt;"'));
  assert.ok(text.includes('android:versionName="1.0 &amp; beta"'));
});

test('inspectZipArchive throws on non-archive buffers and invalid central directory offsets', () => {
  assert.throws(
    () => inspectZipArchive(new TextEncoder().encode('plain text not a zip')),
    /too small|Invalid archive/i,
  );
  assert.throws(
    () => inspectZipArchive(new Uint8Array(64)),
    /Invalid archive/i,
  );

  // Craft EOCD pointing beyond buffer end
  const corrupt = new Uint8Array(22);
  const cv = new DataView(corrupt.buffer);
  cv.setUint32(0, 0x06054b50, true);
  cv.setUint16(10, 1, true);
  cv.setUint32(16, 9999, true);
  assert.throws(
    () => inspectZipArchive(corrupt),
    /central directory offset/i,
  );
});

test('rebuilding an APK with saved conversionFlags yields an identical SHA-256 digest', async () => {
  const firefox = INSTALLED_APPS.find((a) => a.id === 'app-firefox')!;
  const opts = {
    format: 'apks' as const,
    includeSplits: false,
    stripDebugInfo: false,
    signArchive: false,
    filenamePattern: 'package_versionCode' as const,
  };
  const first = buildApkBytes(firefox, opts);
  const second = buildApkBytes(firefox, opts);
  const hash1 = await computeSha256Hex(first.bytes);
  const hash2 = await computeSha256Hex(second.bytes);
  assert.equal(hash1, hash2);
  assert.equal(first.bytes.length, second.bytes.length);
});
