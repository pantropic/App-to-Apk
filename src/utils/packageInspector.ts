import type {
  InstallPackageFormat,
  InstallSplitComponent,
  InspectedInstallPackage,
  ZipEntryInfo,
} from '../types/apk';
import {
  computeSha256Hex,
  createZipArchive,
  extractZipEntryBytes,
  inspectZipArchive,
  sanitizeSegment,
} from './apkPackager';

export interface InstallInputFile {
  name: string;
  bytes: Uint8Array;
}

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export const INSTALLER_FORMAT_META: Record<
  InstallPackageFormat,
  { label: string; shortLabel: string; description: string }
> = {
  apk: {
    label: 'Standard APK (.apk)',
    shortLabel: 'APK',
    description: 'Single standalone Android application package',
  },
  split_apk: {
    label: 'Split APK Set (multiple .apk)',
    shortLabel: 'Split APK',
    description: 'Base APK + ABI, density, or language configuration splits',
  },
  xapk: {
    label: 'XAPK Bundle (.xapk)',
    shortLabel: 'XAPK',
    description: 'APKPure package container with manifest.json, splits, and OBB assets',
  },
  apks: {
    label: 'Split Archive (.apks)',
    shortLabel: 'APKS',
    description: 'Standard split APK bundle created by Parcel, SAI, or Bundletool',
  },
  apkm: {
    label: 'APKMirror Bundle (.apkm)',
    shortLabel: 'APKM',
    description: 'APKMirror app bundle with info.json and modular split APKs',
  },
};

export function classifySplitComponent(filename: string): {
  kind: InstallSplitComponent['kind'];
  description: string;
} {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.obb') || lower.includes('/obb/')) {
    return { kind: 'obb', description: 'Expansion OBB data asset' };
  }
  if (
    lower === 'base.apk' ||
    lower.endsWith('/base.apk') ||
    lower.includes('base-master')
  ) {
    return { kind: 'base', description: 'Core application code & resources (required)' };
  }
  if (
    lower.includes('arm64') ||
    lower.includes('armeabi') ||
    lower.includes('x86') ||
    lower.includes('abi')
  ) {
    return { kind: 'abi', description: 'Native CPU architecture binary split' };
  }
  if (
    lower.includes('dpi') ||
    lower.includes('mdpi') ||
    lower.includes('hdpi') ||
    lower.includes('xhdpi') ||
    lower.includes('xxhdpi') ||
    lower.includes('xxxhdpi') ||
    lower.includes('tvdpi')
  ) {
    return { kind: 'density', description: 'Display pixel density resources' };
  }
  if (
    /split_config\.[a-z]{2}(_[a-z]{2})?\.apk$/i.test(lower) ||
    /split_config\.[a-z]{2}\.apk$/i.test(lower) ||
    lower.includes('lang')
  ) {
    return { kind: 'locale', description: 'Language localization strings split' };
  }
  return { kind: 'feature', description: 'Feature module or configuration split' };
}

export function detectInstallFormat(filenames: string[]): InstallPackageFormat | null {
  if (filenames.length === 0) return null;
  const normalized = filenames.map((f) => f.trim().toLowerCase());

  if (normalized.length > 1) {
    if (normalized.every((f) => f.endsWith('.apk'))) {
      return 'split_apk';
    }
    return null;
  }

  const single = normalized[0];
  if (single.endsWith('.xapk')) return 'xapk';
  if (single.endsWith('.apks')) return 'apks';
  if (single.endsWith('.apkm')) return 'apkm';
  if (single.endsWith('.apk')) return 'apk';
  return null;
}

interface ParsedManifestMeta {
  appName?: string;
  packageName?: string;
  versionName?: string;
  versionCode?: number | null;
  minSdk?: number | null;
  targetSdk?: number | null;
}

function parseJsonMeta(rawText: string): ParsedManifestMeta {
  try {
    const obj = JSON.parse(rawText) as Record<string, unknown>;
    const rawName = obj.name ?? obj.app_name ?? obj.appName;
    const rawPkg = obj.package_name ?? obj.pname ?? obj.packageName;
    const rawVer = obj.version_name ?? obj.versionName ?? obj.release_version;
    const rawCode = obj.version_code ?? obj.versioncode ?? obj.versionCode;
    const rawMinSdk = obj.min_sdk_version ?? obj.minSdk ?? obj.min_api;
    const rawTargetSdk = obj.target_sdk_version ?? obj.targetSdk;

    return {
      appName: typeof rawName === 'string' && rawName.trim() ? rawName.trim() : undefined,
      packageName: typeof rawPkg === 'string' && rawPkg.trim() ? rawPkg.trim() : undefined,
      versionName: typeof rawVer === 'string' && rawVer.trim() ? rawVer.trim() : undefined,
      versionCode:
        typeof rawCode === 'number'
          ? rawCode
          : typeof rawCode === 'string' && /^\d+$/.test(rawCode)
            ? Number.parseInt(rawCode, 10)
            : null,
      minSdk:
        typeof rawMinSdk === 'number'
          ? rawMinSdk
          : typeof rawMinSdk === 'string' && /^\d+$/.test(rawMinSdk)
            ? Number.parseInt(rawMinSdk, 10)
            : null,
      targetSdk:
        typeof rawTargetSdk === 'number'
          ? rawTargetSdk
          : typeof rawTargetSdk === 'string' && /^\d+$/.test(rawTargetSdk)
            ? Number.parseInt(rawTargetSdk, 10)
            : null,
    };
  } catch {
    return {};
  }
}

function parsePlainXmlManifestMeta(rawText: string): ParsedManifestMeta {
  const pkgMatch = rawText.match(/package="([^"]+)"/);
  const labelMatch = rawText.match(/android:label="([^"]+)"/);
  const verNameMatch = rawText.match(/android:versionName="([^"]+)"/);
  const verCodeMatch = rawText.match(/android:versionCode="(\d+)"/);
  const minSdkMatch = rawText.match(/android:minSdkVersion="(\d+)"/);
  const targetSdkMatch = rawText.match(/android:targetSdkVersion="(\d+)"/);

  return {
    appName: labelMatch?.[1],
    packageName: pkgMatch?.[1],
    versionName: verNameMatch?.[1],
    versionCode: verCodeMatch ? Number.parseInt(verCodeMatch[1], 10) : null,
    minSdk: minSdkMatch ? Number.parseInt(minSdkMatch[1], 10) : null,
    targetSdk: targetSdkMatch ? Number.parseInt(targetSdkMatch[1], 10) : null,
  };
}

function deriveNameAndVersionFromFilename(filename: string): {
  displayName: string;
  versionName: string;
} {
  const stripped = filename
    .replace(/\.(apk|apks|xapk|apkm)$/i, '')
    .replace(/^base$/i, 'Android App');
  const verMatch = stripped.match(/[_-]v?(\d+(?:\.\d+){1,3})$/);
  const versionName = verMatch?.[1] ?? '1.0';
  const rawName = verMatch ? stripped.slice(0, stripped.length - verMatch[0].length) : stripped;
  const displayName = rawName.replace(/[_-]+/g, ' ').trim() || stripped || 'Android Package';
  return { displayName, versionName };
}

export async function inspectInstallFiles(
  files: InstallInputFile[],
): Promise<InspectedInstallPackage> {
  if (files.length === 0) {
    throw new Error('Select at least one .apk, .apks, .xapk, or .apkm file.');
  }

  const format = detectInstallFormat(files.map((f) => f.name));
  if (!format) {
    throw new Error(
      'Unsupported file combination. Pick a single .apk, .xapk, .apks, or .apkm bundle, or select multiple .apk files for a Split APK install.',
    );
  }

  const warnings: string[] = [];
  const totalBytes = files.reduce((sum, f) => sum + f.bytes.length, 0);

  // Aggregate bytes for deterministic package digest
  const combined = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const f of files) {
    combined.set(f.bytes, cursor);
    cursor += f.bytes.length;
  }
  const sha256 = await computeSha256Hex(combined);

  // Multi-file Split APK set (.apk + split_*.apk)
  if (format === 'split_apk') {
    const components: InstallSplitComponent[] = [];
    let meta: ParsedManifestMeta = {};
    let hasSigned = false;
    let hasManifest = false;
    let hasDex = false;

    for (const file of files) {
      let entries: ZipEntryInfo[] = [];
      try {
        entries = inspectZipArchive(file.bytes);
      } catch {
        warnings.push(`Could not inspect ZIP central directory inside ${file.name}.`);
      }

      if (entries.some((e) => e.name.startsWith('META-INF/') && (e.name.endsWith('.SF') || e.name.endsWith('.RSA')))) {
        hasSigned = true;
      }
      if (entries.some((e) => e.name === 'AndroidManifest.xml')) {
        hasManifest = true;
        const manifestEntry = entries.find((e) => e.name === 'AndroidManifest.xml');
        if (manifestEntry) {
          const raw = await extractZipEntryBytes(file.bytes, manifestEntry);
          if (raw) {
            const parsed = parsePlainXmlManifestMeta(textDecoder.decode(raw));
            if (parsed.packageName) meta = { ...meta, ...parsed };
          }
        }
      }
      if (entries.some((e) => /^classes\d*\.dex$/i.test(e.name))) {
        hasDex = true;
      }

      const fileSha = await computeSha256Hex(file.bytes);
      const { kind, description } = classifySplitComponent(file.name);
      components.push({
        id: `split-${file.name}`,
        filename: file.name,
        sizeBytes: file.bytes.length,
        kind,
        description,
        selected: true,
        crc32: fileSha.slice(0, 8).toUpperCase(),
        rawBytes: file.bytes,
      });
    }

    const baseFile =
      components.find((c) => c.kind === 'base')?.filename ?? files[0].name;
    const derived = deriveNameAndVersionFromFilename(baseFile);
    const hasBaseApk = components.some(
      (c) => c.kind === 'base' || c.filename.toLowerCase().includes('base'),
    );
    if (!hasBaseApk) {
      warnings.push(
        'No base.apk file detected in this split selection. Ensure the core APK is included before installing on Android.',
      );
    }

    return {
      id: `inst-${Date.now()}-${sha256.slice(0, 6)}`,
      displayName: meta.appName ?? derived.displayName,
      packageName:
        meta.packageName ??
        `app.split.${sanitizeSegment(derived.displayName).toLowerCase() || 'bundle'}`,
      versionName: meta.versionName ?? derived.versionName,
      versionCode: meta.versionCode ?? null,
      minSdk: meta.minSdk ?? null,
      targetSdk: meta.targetSdk ?? null,
      format,
      sourceFilenames: files.map((f) => f.name),
      totalBytes,
      sha256,
      isSigned: hasSigned,
      hasDexCode: hasDex,
      hasManifest,
      hasObbAssets: false,
      components,
      warnings,
    };
  }

  // Single file (.apk, .xapk, .apks, .apkm)
  const file = files[0];
  let entries: ZipEntryInfo[];
  try {
    entries = inspectZipArchive(file.bytes);
  } catch (err) {
    if (format === 'apkm') {
      throw new Error(
        'This .apkm bundle appears encrypted or uses a non-ZIP container. Use Parcel for Android or APKMirror Installer to decrypt and unpack it.',
      );
    }
    throw err instanceof Error
      ? err
      : new Error(`Unable to read ${file.name} as a valid Android package archive.`);
  }

  if (entries.length === 0) {
    throw new Error(`${file.name} contains no readable archive entries.`);
  }

  let meta: ParsedManifestMeta = {};
  const manifestJsonEntry = entries.find((e) => e.name.toLowerCase() === 'manifest.json');
  const infoJsonEntry = entries.find((e) => e.name.toLowerCase() === 'info.json');
  const pkgInfoEntry = entries.find(
    (e) => e.name.toLowerCase() === 'res/values/package_info.json',
  );
  const xmlManifestEntry = entries.find((e) => e.name === 'AndroidManifest.xml');

  for (const jsonEntry of [manifestJsonEntry, infoJsonEntry, pkgInfoEntry]) {
    if (!jsonEntry) continue;
    const raw = await extractZipEntryBytes(file.bytes, jsonEntry);
    if (raw) {
      meta = { ...meta, ...parseJsonMeta(textDecoder.decode(raw)) };
    }
  }

  if (xmlManifestEntry) {
    const raw = await extractZipEntryBytes(file.bytes, xmlManifestEntry);
    if (raw) {
      const parsedXml = parsePlainXmlManifestMeta(textDecoder.decode(raw));
      meta = {
        ...parsedXml,
        ...meta,
      };
    }
  }

  const derived = deriveNameAndVersionFromFilename(file.name);

  if (format === 'apk') {
    const hasManifest = entries.some((e) => e.name === 'AndroidManifest.xml');
    const hasDex = entries.some((e) => /^classes\d*\.dex$/i.test(e.name));
    const isSigned = entries.some(
      (e) =>
        e.name.startsWith('META-INF/') &&
        (e.name.endsWith('.SF') || e.name.endsWith('.RSA') || e.name.endsWith('.DSA')),
    );

    if (!hasManifest) {
      warnings.push('AndroidManifest.xml was not found inside this APK archive.');
    }
    if (!isSigned) {
      warnings.push('No APK v1 signature block found in META-INF (may use v2/v3 signing only or be unsigned).');
    }

    const components: InstallSplitComponent[] = [
      {
        id: 'apk-base',
        filename: file.name,
        sizeBytes: file.bytes.length,
        kind: 'base',
        description: `Standalone APK (${entries.length} archive entries)`,
        selected: true,
        crc32: sha256.slice(0, 8).toUpperCase(),
      },
    ];

    return {
      id: `inst-${Date.now()}-${sha256.slice(0, 6)}`,
      displayName: meta.appName ?? derived.displayName,
      packageName:
        meta.packageName ??
        `app.local.${sanitizeSegment(derived.displayName).toLowerCase() || 'package'}`,
      versionName: meta.versionName ?? derived.versionName,
      versionCode: meta.versionCode ?? null,
      minSdk: meta.minSdk ?? null,
      targetSdk: meta.targetSdk ?? null,
      format,
      sourceFilenames: [file.name],
      totalBytes,
      sha256,
      isSigned,
      hasDexCode: hasDex,
      hasManifest,
      hasObbAssets: false,
      components,
      warnings,
      rawArchiveBytes: file.bytes,
    };
  }

  // Container bundles: .xapk, .apks, .apkm
  const nestedApks = entries.filter((e) => e.name.toLowerCase().endsWith('.apk'));
  const nestedObbs = entries.filter((e) => e.name.toLowerCase().endsWith('.obb'));

  // Fall back to nested base.apk's AndroidManifest.xml if container JSON missed SDK or package IDs
  if (
    nestedApks.length > 0 &&
    (!meta.packageName || !meta.appName || !meta.targetSdk || !meta.versionName)
  ) {
    const baseApkEntry =
      nestedApks.find((e) => classifySplitComponent(e.name).kind === 'base') ??
      nestedApks[0];
    try {
      const innerApkBytes = await extractZipEntryBytes(file.bytes, baseApkEntry);
      if (innerApkBytes) {
        const innerEntries = inspectZipArchive(innerApkBytes);
        const innerManifest = innerEntries.find((e) => e.name === 'AndroidManifest.xml');
        if (innerManifest) {
          const manifestBytes = await extractZipEntryBytes(innerApkBytes, innerManifest);
          if (manifestBytes) {
            const parsedInner = parsePlainXmlManifestMeta(textDecoder.decode(manifestBytes));
            meta = {
              appName: meta.appName ?? parsedInner.appName,
              packageName: meta.packageName ?? parsedInner.packageName,
              versionName: meta.versionName ?? parsedInner.versionName,
              versionCode: meta.versionCode ?? parsedInner.versionCode,
              minSdk: meta.minSdk ?? parsedInner.minSdk,
              targetSdk: meta.targetSdk ?? parsedInner.targetSdk,
            };
          }
        }
      }
    } catch {
      // Binary AXML manifests in third-party APKs are expected; keep JSON/filename metadata
    }
  }

  if (nestedApks.length === 0) {
    warnings.push(
      `No nested .apk files detected in ${file.name}. This bundle may only contain metadata or non-APK payloads.`,
    );
  }
  if (nestedObbs.length > 0) {
    warnings.push(
      `${nestedObbs.length} OBB expansion file(s) included. Android apps copy OBB data into Android/obb/<package>/ during install.`,
    );
  }

  const components: InstallSplitComponent[] = [...nestedApks, ...nestedObbs].map(
    (entry, idx) => {
      const { kind, description } = classifySplitComponent(entry.name);
      return {
        id: `entry-${idx}-${entry.name}`,
        filename: entry.name,
        sizeBytes: entry.uncompressedSize || entry.compressedSize,
        kind,
        description,
        selected: true,
        crc32: entry.crc32,
        archiveEntry: entry,
      };
    },
  );

  // Sort base APK first, then splits, then OBBs
  const kindOrder: Record<InstallSplitComponent['kind'], number> = {
    base: 0,
    abi: 1,
    density: 2,
    locale: 3,
    feature: 4,
    obb: 5,
  };
  components.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind]);

  return {
    id: `inst-${Date.now()}-${sha256.slice(0, 6)}`,
    displayName: meta.appName ?? derived.displayName,
    packageName:
      meta.packageName ??
      `app.bundle.${sanitizeSegment(derived.displayName).toLowerCase() || 'package'}`,
    versionName: meta.versionName ?? derived.versionName,
    versionCode: meta.versionCode ?? null,
    minSdk: meta.minSdk ?? null,
    targetSdk: meta.targetSdk ?? null,
    format,
    sourceFilenames: [file.name],
    totalBytes,
    sha256,
    isSigned: nestedApks.length > 0,
    hasDexCode: nestedApks.length > 0,
    hasManifest: Boolean(manifestJsonEntry || infoJsonEntry || nestedApks.length > 0),
    hasObbAssets: nestedObbs.length > 0,
    components,
    warnings,
    rawArchiveBytes: file.bytes,
  };
}

/**
 * Generates an offline ADB install / install-multiple command tailored to the inspected package.
 */
export function buildAdbInstallCommand(pkg: InspectedInstallPackage): string {
  const selectedApks = pkg.components.filter((c) => c.selected && c.kind !== 'obb');
  if (pkg.format === 'apk' || selectedApks.length <= 1) {
    const target = selectedApks[0]?.filename ?? pkg.sourceFilenames[0] ?? 'app.apk';
    return `adb install -r "${target.split('/').pop() ?? target}"`;
  }
  const names = selectedApks
    .map((c) => `"${c.filename.split('/').pop() ?? c.filename}"`)
    .join(' ');
  return `adb install-multiple -r ${names}`;
}

/**
 * Generates realistic, standards-compliant sample packages for instant testing
 * of .apk, .xapk, .apks, .apkm, and Split APK formats.
 */
export function buildSampleInstallBundle(
  format: InstallPackageFormat,
): InstallInputFile[] {
  const dexStub = new Uint8Array(48);
  dexStub.set(textEncoder.encode('dex\n035\0'), 0);

  const mkMiniApk = (pkgName: string, label: string, splitName?: string): Uint8Array => {
    const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${pkgName}" android:versionCode="240100" android:versionName="4.2.1">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35" />
  <application android:label="${label}" />
</manifest>`;
    return createZipArchive([
      { name: 'AndroidManifest.xml', data: textEncoder.encode(manifest) },
      { name: 'classes.dex', data: dexStub },
      {
        name: 'META-INF/MANIFEST.MF',
        data: textEncoder.encode(`Manifest-Version: 1.0\r\nSplit: ${splitName ?? 'base'}\r\n`),
      },
      {
        name: 'META-INF/CERT.SF',
        data: textEncoder.encode('Signature-Version: 1.0\r\nX-Android-APK-Signed: 2, 3\r\n'),
      },
    ]);
  };

  if (format === 'apk') {
    return [
      {
        name: 'Organic_Maps_2026.11.apk',
        bytes: mkMiniApk('app.organicmaps', 'Organic Maps'),
      },
    ];
  }

  if (format === 'split_apk') {
    return [
      { name: 'base.apk', bytes: mkMiniApk('org.mozilla.firefox', 'Firefox') },
      {
        name: 'split_config.arm64_v8a.apk',
        bytes: mkMiniApk('org.mozilla.firefox', 'Firefox', 'arm64_v8a'),
      },
      {
        name: 'split_config.xxhdpi.apk',
        bytes: mkMiniApk('org.mozilla.firefox', 'Firefox', 'xxhdpi'),
      },
      {
        name: 'split_config.en.apk',
        bytes: mkMiniApk('org.mozilla.firefox', 'Firefox', 'en'),
      },
    ];
  }

  if (format === 'xapk') {
    const manifestJson = JSON.stringify(
      {
        xapk_version: 2,
        package_name: 'com.spotify.music',
        name: 'Spotify Music',
        version_code: '90140321',
        version_name: '9.0.14.321',
        min_sdk_version: '24',
        target_sdk_version: '35',
        split_apks: [
          { file: 'com.spotify.music.apk', id: 'base' },
          { file: 'config.arm64_v8a.apk', id: 'arm64_v8a' },
          { file: 'config.xhdpi.apk', id: 'xhdpi' },
        ],
      },
      null,
      2,
    );
    const bytes = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(manifestJson) },
      { name: 'base.apk', data: mkMiniApk('com.spotify.music', 'Spotify Music') },
      {
        name: 'config.arm64_v8a.apk',
        data: mkMiniApk('com.spotify.music', 'Spotify Music', 'arm64_v8a'),
      },
      {
        name: 'config.xhdpi.apk',
        data: mkMiniApk('com.spotify.music', 'Spotify Music', 'xhdpi'),
      },
    ]);
    return [{ name: 'Spotify_Music_9.0.14.xapk', bytes }];
  }

  if (format === 'apkm') {
    const infoJson = JSON.stringify(
      {
        apkm_version: 2,
        app_name: 'Obsidian Notes',
        pname: 'md.obsidian',
        release_version: '1.8.4',
        versioncode: 18400,
        min_api: 26,
      },
      null,
      2,
    );
    const bytes = createZipArchive([
      { name: 'info.json', data: textEncoder.encode(infoJson) },
      { name: 'base.apk', data: mkMiniApk('md.obsidian', 'Obsidian Notes') },
      {
        name: 'split_config.arm64_v8a.apk',
        data: mkMiniApk('md.obsidian', 'Obsidian Notes', 'arm64_v8a'),
      },
      {
        name: 'split_config.en.apk',
        data: mkMiniApk('md.obsidian', 'Obsidian Notes', 'en'),
      },
    ]);
    return [{ name: 'Obsidian_1.8.4.apkm', bytes }];
  }

  // .apks
  const bytes = createZipArchive([
    {
      name: 'base.apk',
      data: mkMiniApk('org.thoughtcrime.securesms', 'Signal Private Messenger'),
    },
    {
      name: 'splits/split_config.arm64_v8a.apk',
      data: mkMiniApk('org.thoughtcrime.securesms', 'Signal Private Messenger', 'arm64_v8a'),
    },
    {
      name: 'splits/split_config.xxhdpi.apk',
      data: mkMiniApk('org.thoughtcrime.securesms', 'Signal Private Messenger', 'xxhdpi'),
    },
  ]);
  return [{ name: 'Signal_7.28.4.apks', bytes }];
}
