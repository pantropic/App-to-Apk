import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdbInstallCommand,
  buildSampleInstallBundle,
  classifySplitComponent,
  detectInstallFormat,
  inspectInstallFiles,
} from './packageInspector';

test('detectInstallFormat identifies APK, Split APK, XAPK, APKS, and APKM accurately', () => {
  assert.equal(detectInstallFormat(['Signal.apk']), 'apk');
  assert.equal(detectInstallFormat(['base.apk', 'split_config.arm64_v8a.apk']), 'split_apk');
  assert.equal(detectInstallFormat(['Game_1.2.xapk']), 'xapk');
  assert.equal(detectInstallFormat(['Firefox.apks']), 'apks');
  assert.equal(detectInstallFormat(['Obsidian.apkm']), 'apkm');
  assert.equal(detectInstallFormat(['notes.txt']), null);
  assert.equal(detectInstallFormat(['base.apk', 'other.xapk']), null);
});

test('classifySplitComponent distinguishes base, abi, density, locale, and obb entries', () => {
  assert.equal(classifySplitComponent('base.apk').kind, 'base');
  assert.equal(classifySplitComponent('splits/split_config.arm64_v8a.apk').kind, 'abi');
  assert.equal(classifySplitComponent('config.xxhdpi.apk').kind, 'density');
  assert.equal(classifySplitComponent('split_config.en.apk').kind, 'locale');
  assert.equal(classifySplitComponent('Android/obb/com.game/main.1.obb').kind, 'obb');
});

test('inspectInstallFiles parses APK, Split APK, XAPK, APKS, and APKM bundles completely', async () => {
  for (const fmt of ['apk', 'split_apk', 'xapk', 'apks', 'apkm'] as const) {
    const input = buildSampleInstallBundle(fmt);
    const inspected = await inspectInstallFiles(input);
    assert.equal(inspected.format, fmt);
    assert.ok(inspected.displayName.length > 0);
    assert.ok(inspected.packageName.includes('.'));
    assert.ok(inspected.sha256.length === 64);
    assert.ok(inspected.components.length >= 1);
    assert.ok(inspected.components.some((c) => c.kind === 'base'));
  }
});

test('inspectInstallFiles extracts XAPK manifest.json and APKM info.json metadata', async () => {
  const xapk = await inspectInstallFiles(buildSampleInstallBundle('xapk'));
  assert.equal(xapk.displayName, 'Spotify Music');
  assert.equal(xapk.packageName, 'com.spotify.music');
  assert.equal(xapk.versionName, '9.0.14.321');
  assert.equal(xapk.versionCode, 90140321);

  const apkm = await inspectInstallFiles(buildSampleInstallBundle('apkm'));
  assert.equal(apkm.displayName, 'Obsidian Notes');
  assert.equal(apkm.packageName, 'md.obsidian');
  assert.equal(apkm.versionName, '1.8.4');
  assert.equal(apkm.versionCode, 18400);
  assert.equal(apkm.targetSdk, 35);

  const apks = await inspectInstallFiles(buildSampleInstallBundle('apks'));
  assert.equal(apks.displayName, 'Signal Private Messenger');
  assert.equal(apks.packageName, 'org.thoughtcrime.securesms');
  assert.equal(apks.targetSdk, 35);
});

test('buildAdbInstallCommand generates adb install for single APK and install-multiple for splits', async () => {
  const apk = await inspectInstallFiles(buildSampleInstallBundle('apk'));
  assert.equal(buildAdbInstallCommand(apk), 'adb install -r "Organic_Maps_2026.11.apk"');

  const split = await inspectInstallFiles(buildSampleInstallBundle('split_apk'));
  const cmd = buildAdbInstallCommand(split);
  assert.ok(cmd.startsWith('adb install-multiple -r '));
  assert.ok(cmd.includes('"base.apk"'));
  assert.ok(cmd.includes('"split_config.arm64_v8a.apk"'));
});
