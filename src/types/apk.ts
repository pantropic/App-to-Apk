export type AppCategory = 'user' | 'system';

export type AppFilter = 'all' | 'user' | 'system' | 'split';

export type SortKey = 'name' | 'size' | 'updated';

export type FilenamePattern =
  | 'name_version'
  | 'package_versionCode'
  | 'name_only';

export type ThemeSeed = 'sage' | 'ocean' | 'slate' | 'clay';

export type ActiveTab = 'apps' | 'installer' | 'exports' | 'settings';

export type InstallPackageFormat = 'apk' | 'split_apk' | 'xapk' | 'apks' | 'apkm';

export type AppGlyphKey =
  | 'signal'
  | 'vlc'
  | 'obsidian'
  | 'firefox'
  | 'spotify'
  | 'telegram'
  | 'files'
  | 'gallery'
  | 'calculator'
  | 'camera'
  | 'maps'
  | 'notes'
  | 'podcast'
  | 'calendar'
  | 'package';

export interface AndroidApp {
  id: string;
  name: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  minSdk: number;
  targetSdk: number;
  category: AppCategory;
  isSplitApk: boolean;
  splitModules: string[];
  updatedAt: string; // ISO date string
  sourcePath: string;
  glyph: AppGlyphKey;
  accentBg: string;
  accentFg: string;
  signatureAlgo: 'APK Signature Scheme v3' | 'APK Signature Scheme v2';
  permissionsCount: number;
}

export interface ConversionOptions {
  format: 'apk' | 'apks';
  includeSplits: boolean;
  stripDebugInfo: boolean;
  signArchive: boolean;
  filenamePattern: FilenamePattern;
}

export interface ZipEntryInfo {
  name: string;
  uncompressedSize: number;
  compressedSize: number;
  crc32: string;
  compressionMethod?: number;
  localHeaderOffset?: number;
}

export interface InstallSplitComponent {
  id: string;
  filename: string;
  sizeBytes: number;
  kind: 'base' | 'abi' | 'density' | 'locale' | 'feature' | 'obb';
  description: string;
  selected: boolean;
  crc32?: string;
  rawBytes?: Uint8Array;
  archiveEntry?: ZipEntryInfo;
}

export interface InspectedInstallPackage {
  id: string;
  displayName: string;
  packageName: string;
  versionName: string;
  versionCode: number | null;
  minSdk: number | null;
  targetSdk: number | null;
  format: InstallPackageFormat;
  sourceFilenames: string[];
  totalBytes: number;
  sha256: string;
  isSigned: boolean;
  hasDexCode: boolean;
  hasManifest: boolean;
  hasObbAssets: boolean;
  components: InstallSplitComponent[];
  warnings: string[];
  rawArchiveBytes?: Uint8Array;
}

export interface ExportedApk {
  id: string;
  appId: string;
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  filename: string;
  format: 'apk' | 'apks';
  originalSizeBytes: number;
  outputSizeBytes: number;
  sha256: string;
  createdAt: string;
  glyph: AppGlyphKey;
  accentBg: string;
  accentFg: string;
  includedEntries: string[];
  isImported?: boolean;
  isSplitMerged?: boolean;
  conversionFlags?: {
    includeSplits: boolean;
    stripDebugInfo: boolean;
    signArchive: boolean;
  };
  sourceUrl?: string;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  themeMode: ThemeMode;
  themeSeed: ThemeSeed;
  useMaterial3: boolean;
  matchSystemColors: boolean;
  saveDirectoryName: string | null;
  filenamePattern: FilenamePattern;
  defaultIncludeSplits: boolean;
  defaultStripDebug: boolean;
  defaultSignArchive: boolean;
}
