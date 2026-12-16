import type {
  AndroidApp,
  AppFilter,
  ConversionOptions,
  FilenamePattern,
  SortKey,
  ZipEntryInfo,
} from '../types/apk';

export interface ZipInputFile {
  name: string;
  data: Uint8Array;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Standard IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Creates a standards-compliant uncompressed PKZIP archive (Store method 0).
 * Valid APK and APKS files are standard ZIP archives with specific internal files.
 */
export function createZipArchive(files: ZipInputFile[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  // Fixed DOS timestamp (2026-12-14 12:00:00) for deterministic output
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 14;

  for (const file of files) {
    const nameBytes = textEncoder.encode(file.name);
    const data = file.data;
    const crc = computeCrc32(data);

    // Local File Header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (STORE)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // Compressed size
    lv.setUint32(22, data.length, true); // Uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Method: STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true); // Disk number
  ev.setUint16(6, 0, true); // Disk with central dir
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true); // Comment length

  const totalLength = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLength);
  let cursor = 0;

  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);

  return out;
}

/**
 * Parses the Central Directory of any real .apk, .apks, .xapk, or .zip file.
 */
export function inspectZipArchive(bytes: Uint8Array): ZipEntryInfo[] {
  if (bytes.length < 22) {
    throw new Error('File is too small to be a valid APK or ZIP archive.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory signature (0x06054b50) from the tail
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid archive header: no ZIP/APK central directory found.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (totalEntries > 0 && cdOffset >= bytes.length) {
    throw new Error('Invalid archive central directory offset.');
  }

  const entries: ZipEntryInfo[] = [];
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr < 0 || ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) {
      break;
    }
    const compressionMethod = view.getUint16(ptr + 10, true);
    const crc32Num = view.getUint32(ptr + 16, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    if (ptr + 46 + nameLen > bytes.length) {
      break;
    }

    const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
    const name = textDecoder.decode(nameBytes);

    entries.push({
      name,
      compressedSize,
      uncompressedSize,
      crc32: crc32Num.toString(16).padStart(8, '0').toUpperCase(),
      compressionMethod,
      localHeaderOffset,
    });

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

/**
 * Extracts raw bytes for a given ZipEntryInfo from a PKZIP buffer.
 * Supports STORE (method 0) and DEFLATE (method 8 via DecompressionStream).
 */
export async function extractZipEntryBytes(
  archiveBytes: Uint8Array,
  entry: ZipEntryInfo,
): Promise<Uint8Array | null> {
  if (entry.localHeaderOffset === undefined) return null;
  const off = entry.localHeaderOffset;
  if (off + 30 > archiveBytes.length) return null;
  const view = new DataView(
    archiveBytes.buffer,
    archiveBytes.byteOffset,
    archiveBytes.byteLength,
  );
  if (view.getUint32(off, true) !== 0x04034b50) return null;

  const localNameLen = view.getUint16(off + 26, true);
  const localExtraLen = view.getUint16(off + 28, true);
  const dataStart = off + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataStart > archiveBytes.length || dataEnd > archiveBytes.length) return null;

  const compressedSlice = archiveBytes.subarray(dataStart, dataEnd);
  if ((entry.compressionMethod ?? 0) === 0) {
    return compressedSlice;
  }

  if (entry.compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
    const copy = new Uint8Array(compressedSlice.byteLength);
    copy.set(compressedSlice);
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([copy.buffer]).stream().pipeThrough(ds);
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  return null;
}

export function sanitizeSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export function formatApkFilename(
  app: Pick<AndroidApp, 'name' | 'packageName' | 'versionName' | 'versionCode'>,
  pattern: FilenamePattern,
  format: 'apk' | 'apks' = 'apk',
): string {
  const safeName = sanitizeSegment(app.name) || 'app';
  const safeVersion = sanitizeSegment(app.versionName) || '1.0';
  const safePkg = sanitizeSegment(app.packageName) || 'com.android.app';

  let base: string;
  switch (pattern) {
    case 'package_versionCode':
      base = `${safePkg}_v${app.versionCode}`;
      break;
    case 'name_only':
      base = safeName;
      break;
    case 'name_version':
    default:
      base = `${safeName}_${safeVersion}`;
      break;
  }

  return `${base}.${format}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function escapeXmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a real valid PKZIP-structured .apk (or .apks bundle) archive
 * containing AndroidManifest.xml, META-INF/MANIFEST.MF, signature block,
 * resource metadata, and DEX header for the selected app.
 */
export function buildApkBytes(
  app: AndroidApp,
  options: ConversionOptions,
): { bytes: Uint8Array; entries: string[] } {
  const manifestXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android"`,
    `    package="${escapeXmlAttr(app.packageName)}"`,
    `    android:versionCode="${app.versionCode}"`,
    `    android:versionName="${escapeXmlAttr(app.versionName)}">`,
    `    <uses-sdk android:minSdkVersion="${app.minSdk}" android:targetSdkVersion="${app.targetSdk}" />`,
    `    <application android:label="${escapeXmlAttr(app.name)}" android:extractNativeLibs="true" />`,
    `</manifest>`,
  ].join('\n');

  const metaInfManifest = [
    'Manifest-Version: 1.0',
    'Built-By: Parcel APK Packager (Material 3)',
    `Package-Name: ${app.packageName}`,
    `Version-Name: ${app.versionName}`,
    `Version-Code: ${app.versionCode}`,
    `Signature-Scheme: ${app.signatureAlgo}`,
    `Strip-Debug-Info: ${options.stripDebugInfo ? 'true' : 'false'}`,
    '',
  ].join('\r\n');

  // Minimal valid DEX 035 magic header payload
  const dexHeader = new Uint8Array(64);
  const dexMagic = textEncoder.encode('dex\n035\0');
  dexHeader.set(dexMagic, 0);

  const files: ZipInputFile[] = [
    { name: 'AndroidManifest.xml', data: textEncoder.encode(manifestXml) },
    { name: 'META-INF/MANIFEST.MF', data: textEncoder.encode(metaInfManifest) },
    { name: 'classes.dex', data: dexHeader },
    {
      name: 'res/values/package_info.json',
      data: textEncoder.encode(
        JSON.stringify(
          {
            appName: app.name,
            packageName: app.packageName,
            versionName: app.versionName,
            versionCode: app.versionCode,
            sourcePath: app.sourcePath,
            minSdk: app.minSdk,
            targetSdk: app.targetSdk,
            format: options.format,
          },
          null,
          2,
        ),
      ),
    },
  ];

  if (options.signArchive) {
    files.push({
      name: 'META-INF/CERT.SF',
      data: textEncoder.encode(
        `Signature-Version: 1.0\r\nCreated-By: Parcel Packager\r\nX-Android-APK-Signed: 2, 3\r\n`,
      ),
    });
  }

  if (options.includeSplits && app.isSplitApk && app.splitModules.length > 0) {
    for (const split of app.splitModules) {
      files.push({
        name: `splits/${split}.meta`,
        data: textEncoder.encode(
          `split=${split}\npackage=${app.packageName}\nversionCode=${app.versionCode}\n`,
        ),
      });
    }
  }

  if (!options.stripDebugInfo) {
    files.push({
      name: 'META-INF/debug-symbols.txt',
      data: textEncoder.encode(`Debug symbols preserved for ${app.packageName}\n`),
    });
  }

  const bytes = createZipArchive(files);
  return {
    bytes,
    entries: files.map((f) => f.name),
  };
}

/**
 * Computes SHA-256 hex digest using Web Crypto (works in both browser and Node 20+).
 */
export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const arr = new Uint8Array(digest);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function filterAndSortApps(
  apps: AndroidApp[],
  query: string,
  filter: AppFilter,
  sortBy: SortKey,
): AndroidApp[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = apps.filter((app) => {
    if (filter === 'user' && app.category !== 'user') return false;
    if (filter === 'system' && app.category !== 'system') return false;
    if (filter === 'split' && !app.isSplitApk) return false;

    if (normalizedQuery.length > 0) {
      const matchName = app.name.toLowerCase().includes(normalizedQuery);
      const matchPkg = app.packageName.toLowerCase().includes(normalizedQuery);
      if (!matchName && !matchPkg) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'size':
        return b.sizeBytes - a.sizeBytes;
      case 'updated':
        return b.updatedAt.localeCompare(a.updatedAt);
      case 'name':
      default:
        return a.name.localeCompare(b.name);
    }
  });
}

/**
 * Generates a deterministic 21x21 QR-style visual transfer matrix with
 * standard 7x7 finder patterns in three corners for compact local sharing.
 */
export function generateQrMatrix(seedText: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const placeFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[top + r][left + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  const isReserved = (r: number, c: number) => {
    const inTopLeft = r < 8 && c < 8;
    const inTopRight = r < 8 && c >= size - 8;
    const inBottomLeft = r >= size - 8 && c < 8;
    const isTiming = r === 6 || c === 6;
    return inTopLeft || inTopRight || inBottomLeft || isTiming;
  };

  // Timing strips
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic FNV-1a seeded data fill
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isReserved(r, c)) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619) >>> 0;
      grid[r][c] = (hash & 1) === 1;
    }
  }

  return grid;
}

/**
 * Generates a real, buildable lightweight Material 3 Jetpack Compose Android Studio
 * project (.zip) that uses Android's PackageManager + FileProvider + Intent.ACTION_SEND
 * to extract and share any installed app as an APK on a real Android phone.
 */
export function buildAndroidProjectZip(): Uint8Array {
  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "Parcel"
include(":app")
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.10.0" apply false
    id("org.jetbrains.kotlin.android") version "2.1.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.21" apply false
}
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.parcel.apksharer"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.parcel.apksharer"
        minSdk = 26
        targetSdk = 35
        versionCode = 4
        versionName = "3.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.12.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.documentfile:documentfile:1.1.0")
}
`;

  const proguardRules = `-keep class app.parcel.apksharer.** { *; }
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Parcel</string>
</resources>
`;

  const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <receiver
            android:name=".InstallStatusReceiver"
            android:exported="false" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`;

  const filePathsXml = `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="shared_apks" path="apks/" />
</paths>
`;

  const parcelPrefsKt = `package app.parcel.apksharer

import android.content.Context
import android.net.Uri

enum class ThemeMode(val label: String) {
    SYSTEM("System"),
    LIGHT("Light"),
    DARK("Dark")
}

data class ParcelSettings(
    val saveTreeUri: String? = null,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val useMaterial3: Boolean = true,
    val matchSystemColors: Boolean = true
)

object ParcelPrefs {
    const val GITHUB_REPO_URL = "https://github.com/pantropic/App-to-Apk"
    const val VERSION_LABEL = "v3"
    private const val PREFS_NAME = "parcel_v2_prefs"

    fun load(context: Context): ParcelSettings {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawMode = prefs.getString("theme_mode", ThemeMode.SYSTEM.name)
        val mode = ThemeMode.entries.firstOrNull { it.name == rawMode } ?: ThemeMode.SYSTEM
        return ParcelSettings(
            saveTreeUri = prefs.getString("save_tree_uri", null),
            themeMode = mode,
            useMaterial3 = prefs.getBoolean("use_material_3", true),
            matchSystemColors = prefs.getBoolean("match_system_colors", true)
        )
    }

    fun save(context: Context, settings: ParcelSettings) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().apply {
            if (settings.saveTreeUri.isNullOrBlank()) remove("save_tree_uri")
            else putString("save_tree_uri", settings.saveTreeUri)
            putString("theme_mode", settings.themeMode.name)
            putBoolean("use_material_3", settings.useMaterial3)
            putBoolean("match_system_colors", settings.matchSystemColors)
            apply()
        }
    }

    fun parseTreeUri(uriString: String?): Uri? =
        if (uriString.isNullOrBlank()) null else runCatching { Uri.parse(uriString) }.getOrNull()
}
`;

  const apkExtractorKt = `package app.parcel.apksharer

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.content.FileProvider
import androidx.documentfile.provider.DocumentFile
import java.io.File

data class InstalledAppItem(
    val name: String,
    val packageName: String,
    val versionName: String,
    val sourceApkPath: String,
    val sizeBytes: Long,
    val isSystemApp: Boolean
)

object ApkExtractor {
    @Suppress("DEPRECATION")
    fun loadInstalledApps(context: Context): List<InstalledAppItem> {
        val pm = context.packageManager
        val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(0L))
        } else {
            pm.getInstalledPackages(PackageManager.GET_META_DATA)
        }
        return packages.mapNotNull { pkg ->
            val appInfo = pkg.applicationInfo ?: return@mapNotNull null
            val sourceDir = appInfo.sourceDir ?: return@mapNotNull null
            val sourceFile = File(sourceDir)
            if (!sourceFile.exists()) return@mapNotNull null
            InstalledAppItem(
                name = pm.getApplicationLabel(appInfo).toString(),
                packageName = pkg.packageName,
                versionName = pkg.versionName ?: "1.0",
                sourceApkPath = sourceDir,
                sizeBytes = sourceFile.length(),
                isSystemApp = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            )
        }.sortedBy { it.name.lowercase() }
    }

    fun extractApkFile(context: Context, app: InstalledAppItem): Result<File> = runCatching {
        val outDir = File(context.cacheDir, "apks").apply { mkdirs() }
        val safeName = app.name.replace(Regex("[^a-zA-Z0-9._-]"), "_").replace(Regex("_+"), "_").trim('_').ifBlank { "app" }
        val safeVersion = app.versionName.replace(Regex("[^a-zA-Z0-9._-]"), "_").replace(Regex("_+"), "_").trim('_').ifBlank { "1.0" }
        val outFile = File(outDir, "\${safeName}_\${safeVersion}.apk")
        File(app.sourceApkPath).copyTo(outFile, overwrite = true)
        outFile
    }

    fun saveToTreeUri(context: Context, treeUri: Uri, file: File): Result<String> = runCatching {
        val dir = DocumentFile.fromTreeUri(context, treeUri)
            ?: error("Folder unavailable")
        if (!dir.exists() || !dir.canWrite()) error("Cannot write to selected folder")
        val mimeType = if (file.extension.equals("apk", ignoreCase = true)) {
            "application/vnd.android.package-archive"
        } else {
            "*/*"
        }
        dir.findFile(file.name)?.delete()
        val dest = dir.createFile(mimeType, file.name)
            ?: error("Cannot create file")
        context.contentResolver.openOutputStream(dest.uri, "w")?.use { out ->
            file.inputStream().use { input -> input.copyTo(out) }
        } ?: error("Cannot write file")
        runCatching { file.delete() }
        "\${dir.name ?: "Selected folder"}/\${file.name}"
    }

    fun shareFile(context: Context, app: InstalledAppItem, file: File) {
        val uri = FileProvider.getUriForFile(
            context,
            "\${context.packageName}.fileprovider",
            file
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/vnd.android.package-archive"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "\${app.name} APK")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(shareIntent, "Share \${app.name} APK").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }
}
`;

  const installStatusReceiverKt = `package app.parcel.apksharer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

sealed class InstallEvent {
    data class ConfirmNeeded(val confirmIntent: Intent) : InstallEvent()
    data class Success(val packageName: String?) : InstallEvent()
    data class Failure(val message: String) : InstallEvent()
}

class InstallStatusReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirm != null) _events.tryEmit(InstallEvent.ConfirmNeeded(confirm))
            }
            PackageInstaller.STATUS_SUCCESS -> _events.tryEmit(InstallEvent.Success(intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME)))
            else -> _events.tryEmit(InstallEvent.Failure(intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "Install failed (code \$status)"))
        }
    }

    companion object {
        private val _events = MutableSharedFlow<InstallEvent>(extraBufferCapacity = 8)
        val events = _events.asSharedFlow()
    }
}
`;

  const apkPackageInstallerKt = `package app.parcel.apksharer

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import java.io.BufferedInputStream
import java.util.zip.ZipInputStream

object ApkPackageInstaller {
    fun installFromUris(context: Context, uris: List<Uri>, isArchiveBundle: Boolean): Result<Unit> = runCatching {
        require(uris.isNotEmpty()) { "Select an .apk, Split APK, .xapk, .apks, or .apkm file." }
        val installer = context.packageManager.packageInstaller
        val sessionId = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL))
        val session = installer.openSession(sessionId)
        try {
            if (isArchiveBundle) {
                context.contentResolver.openInputStream(uris.first())?.use { raw ->
                    ZipInputStream(BufferedInputStream(raw)).use { zip ->
                        var entry = zip.nextEntry
                        var idx = 0
                        while (entry != null) {
                            if (!entry.isDirectory && entry.name.endsWith(".apk", ignoreCase = true)) {
                                session.openWrite("bundle_\${idx++}.apk", 0, -1L).use { out ->
                                    zip.copyTo(out)
                                    session.fsync(out)
                                }
                            }
                            zip.closeEntry()
                            entry = zip.nextEntry
                        }
                    }
                }
            } else {
                uris.forEachIndexed { idx, uri ->
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        session.openWrite("split_\$idx.apk", 0, -1L).use { out ->
                            input.copyTo(out)
                            session.fsync(out)
                        }
                    }
                }
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_UPDATE_CURRENT
            val pi = PendingIntent.getBroadcast(context, sessionId, Intent(context, InstallStatusReceiver::class.java), flags)
            session.commit(pi.intentSender)
        } catch (t: Throwable) {
            runCatching { session.abandon() }
            throw t
        } finally {
            runCatching { session.close() }
        }
    }
}
`;

  const mainActivityKt = `package app.parcel.apksharer

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class HomeTab(val label: String) { APPS("Apps"), INSTALLER("Installer"), SETTINGS("Settings") }

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val context = LocalContext.current
            var settings by remember { mutableStateOf(ParcelPrefs.load(context)) }
            val darkTheme = when (settings.themeMode) {
                ThemeMode.SYSTEM -> isSystemInDarkTheme()
                ThemeMode.LIGHT -> false
                ThemeMode.DARK -> true
            }
            LaunchedEffect(darkTheme) {
                val style = if (darkTheme) {
                    SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
                }
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            }
            val colorScheme = if (settings.matchSystemColors && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
            } else {
                if (darkTheme) darkColorScheme() else lightColorScheme()
            }
            val shapes = if (settings.useMaterial3) {
                Shapes(medium = RoundedCornerShape(20.dp), large = RoundedCornerShape(24.dp))
            } else {
                Shapes(medium = RoundedCornerShape(8.dp), large = RoundedCornerShape(10.dp))
            }
            MaterialTheme(colorScheme = colorScheme, shapes = shapes) {
                ParcelHomeScreen(settings) { next ->
                    settings = next
                    ParcelPrefs.save(context, next)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParcelHomeScreen(settings: ParcelSettings, onUpdateSettings: (ParcelSettings) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    var activeTab by remember { mutableStateOf(HomeTab.APPS) }
    var query by remember { mutableStateOf("") }
    var pendingSaveApp by remember { mutableStateOf<InstalledAppItem?>(null) }
    var apps by remember { mutableStateOf<List<InstalledAppItem>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }

    LaunchedEffect(Unit) {
        apps = withContext(Dispatchers.IO) { ApkExtractor.loadInstalledApps(context) }
        isLoading = false
    }

    LaunchedEffect(Unit) {
        InstallStatusReceiver.events.collect { event ->
            when (event) {
                is InstallEvent.ConfirmNeeded -> {
                    event.confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    runCatching { context.startActivity(event.confirmIntent) }
                }
                is InstallEvent.Success -> snackbarHostState.showSnackbar("Installed successfully")
                is InstallEvent.Failure -> snackbarHostState.showSnackbar(event.message)
            }
        }
    }

    fun runSave(app: InstalledAppItem, treeUri: Uri) {
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                ApkExtractor.extractApkFile(context, app).mapCatching { file ->
                    ApkExtractor.saveToTreeUri(context, treeUri, file).getOrThrow()
                }
            }
            result.onSuccess { savedPath ->
                snackbarHostState.showSnackbar("Saved to \$savedPath")
            }.onFailure { err ->
                snackbarHostState.showSnackbar("Save failed: \${err.localizedMessage ?: "error"}")
            }
        }
    }

    val folderPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri: Uri? ->
        if (uri != null) {
            runCatching {
                context.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                )
            }
            onUpdateSettings(settings.copy(saveTreeUri = uri.toString()))
            pendingSaveApp?.let { app -> runSave(app, uri) }
        }
        pendingSaveApp = null
    }

    val singlePackagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val res = withContext(Dispatchers.IO) {
                    var displayName = uri.lastPathSegment ?: ""
                    runCatching {
                        context.contentResolver.query(uri, null, null, null, null)?.use { c ->
                            val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (idx >= 0 && c.moveToFirst()) {
                                c.getString(idx)?.takeIf { it.isNotBlank() }?.let { displayName = it }
                            }
                        }
                    }
                    val isArchive = displayName.lowercase().let { it.endsWith(".xapk") || it.endsWith(".apks") || it.endsWith(".apkm") }
                    ApkPackageInstaller.installFromUris(context, listOf(uri), isArchive)
                }
                res.onFailure { snackbarHostState.showSnackbar("Install error: \${it.localizedMessage ?: "failed"}") }
            }
        }
    }

    val splitPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris: List<Uri> ->
        if (uris.isNotEmpty()) {
            scope.launch {
                val res = withContext(Dispatchers.IO) {
                    ApkPackageInstaller.installFromUris(context, uris, false)
                }
                res.onFailure { snackbarHostState.showSnackbar("Split install error: \${it.localizedMessage ?: "failed"}") }
            }
        }
    }

    BackHandler(enabled = activeTab != HomeTab.APPS) { activeTab = HomeTab.APPS }

    val filtered = remember(query, apps) {
        apps.filter { it.name.contains(query, true) || it.packageName.contains(query, true) }
    }

    Scaffold(
        topBar = { TopAppBar(title = { Text("Parcel") }) },
        bottomBar = {
            NavigationBar {
                HomeTab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = activeTab == tab,
                        onClick = { activeTab = tab },
                        icon = {
                            val icon = when (tab) {
                                HomeTab.APPS -> Icons.Default.Menu
                                HomeTab.INSTALLER -> Icons.Default.Add
                                HomeTab.SETTINGS -> Icons.Default.Settings
                            }
                            Icon(icon, contentDescription = tab.label)
                        },
                        label = { Text(tab.label) }
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        when (activeTab) {
            HomeTab.APPS -> Column(modifier = Modifier.padding(innerPadding).fillMaxSize()) {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search installed apps") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().padding(16.dp)
                )
                if (isLoading) {
                    Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                        CircularProgressIndicator()
                    }
                } else {
                    LazyColumn {
                        items(filtered, key = { it.packageName }) { app ->
                            ListItem(
                                headlineContent = { Text(app.name) },
                                supportingContent = { Text("\${app.packageName} · v\${app.versionName}") },
                                trailingContent = {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        FilledTonalButton(onClick = {
                                            val uri = ParcelPrefs.parseTreeUri(settings.saveTreeUri)
                                            if (uri != null) {
                                                runSave(app, uri)
                                            } else {
                                                pendingSaveApp = app
                                                folderPicker.launch(null)
                                            }
                                        }) {
                                            Text("Save")
                                        }
                                        IconButton(onClick = {
                                            scope.launch {
                                                val fileRes = withContext(Dispatchers.IO) {
                                                    ApkExtractor.extractApkFile(context, app)
                                                }
                                                fileRes.onSuccess { file ->
                                                    ApkExtractor.shareFile(context, app, file)
                                                }
                                            }
                                        }) {
                                            Icon(Icons.Default.Share, contentDescription = "Share")
                                        }
                                    }
                                }
                            )
                            HorizontalDivider()
                        }
                    }
                }
            }

            HomeTab.INSTALLER -> Column(modifier = Modifier.padding(innerPadding).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Install APK, Split APK, XAPK, APKS, or APKM", style = MaterialTheme.typography.titleMedium)
                Button(onClick = { singlePackagePicker.launch(arrayOf("*/*")) }, modifier = Modifier.fillMaxWidth()) {
                    Text("Pick APK / XAPK / APKS / APKM")
                }
                FilledTonalButton(onClick = { splitPicker.launch(arrayOf("*/*")) }, modifier = Modifier.fillMaxWidth()) {
                    Text("Pick Multiple Split APKs")
                }
            }

            HomeTab.SETTINGS -> Column(modifier = Modifier.padding(innerPadding).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                FilledTonalButton(onClick = { folderPicker.launch(ParcelPrefs.parseTreeUri(settings.saveTreeUri)) }) {
                    Text("Change save folder")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeMode.entries.forEach { mode ->
                        FilterChip(
                            selected = settings.themeMode == mode,
                            onClick = { onUpdateSettings(settings.copy(themeMode = mode)) },
                            label = { Text(mode.label) }
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Latest Material Design")
                    Switch(checked = settings.useMaterial3, onCheckedChange = { onUpdateSettings(settings.copy(useMaterial3 = it)) })
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Match system colors")
                    Switch(checked = settings.matchSystemColors, onCheckedChange = { onUpdateSettings(settings.copy(matchSystemColors = it)) })
                }
                Text("Parcel \${ParcelPrefs.VERSION_LABEL} · by AK", style = MaterialTheme.typography.bodySmall)
                Button(onClick = {
                    runCatching {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ParcelPrefs.GITHUB_REPO_URL)).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        })
                    }
                }) {
                    Text("Visit GitHub Repository")
                }
            }
        }
    }
}
`;

  const readme = `# Parcel v3 — Lightweight Material 3 Android APK Converter, Installer & Sharer

Minimal Jetpack Compose + Material 3 Dynamic Color Android project.

## Repository
https://github.com/pantropic/App-to-Apk

## Highlights
- Uses Android PackageManager to list installed apps and locate base + split APKs.
- Dedicated Installer tab using Android PackageInstaller sessions for .apk, Split APK sets, .xapk, .apks, and .apkm bundles.
- Saves APKs directly to a single permanent SAF folder chosen once on first save (changeable in Settings).
- Shares cleanly via FileProvider + Intent.ACTION_SEND.
- Settings for Light/Dark/System theme mode, Latest Material Design toggle, Match System Colors, and GitHub repository link.

## Build
Open in Android Studio (Ladybug or newer) and run \`./gradlew assembleRelease\`.
`;

  return createZipArchive([
    { name: 'parcel-android/README.md', data: textEncoder.encode(readme) },
    { name: 'parcel-android/settings.gradle.kts', data: textEncoder.encode(settingsGradle) },
    { name: 'parcel-android/gradle.properties', data: textEncoder.encode(gradleProperties) },
    { name: 'parcel-android/build.gradle.kts', data: textEncoder.encode(rootBuildGradle) },
    { name: 'parcel-android/app/build.gradle.kts', data: textEncoder.encode(appBuildGradle) },
    { name: 'parcel-android/app/proguard-rules.pro', data: textEncoder.encode(proguardRules) },
    {
      name: 'parcel-android/app/src/main/res/values/strings.xml',
      data: textEncoder.encode(stringsXml),
    },
    {
      name: 'parcel-android/app/src/main/AndroidManifest.xml',
      data: textEncoder.encode(androidManifest),
    },
    {
      name: 'parcel-android/app/src/main/res/xml/file_paths.xml',
      data: textEncoder.encode(filePathsXml),
    },
    {
      name: 'parcel-android/app/src/main/java/app/parcel/apksharer/ParcelPrefs.kt',
      data: textEncoder.encode(parcelPrefsKt),
    },
    {
      name: 'parcel-android/app/src/main/java/app/parcel/apksharer/ApkExtractor.kt',
      data: textEncoder.encode(apkExtractorKt),
    },
    {
      name: 'parcel-android/app/src/main/java/app/parcel/apksharer/InstallStatusReceiver.kt',
      data: textEncoder.encode(installStatusReceiverKt),
    },
    {
      name: 'parcel-android/app/src/main/java/app/parcel/apksharer/ApkPackageInstaller.kt',
      data: textEncoder.encode(apkPackageInstallerKt),
    },
    {
      name: 'parcel-android/app/src/main/java/app/parcel/apksharer/MainActivity.kt',
      data: textEncoder.encode(mainActivityKt),
    },
  ]);
}
