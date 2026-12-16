import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  FileArchive,
  HardDriveDownload,
  Moon,
  Search,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { INSTALLED_APPS } from './data/installedApps';
import type {
  ActiveTab,
  AndroidApp,
  AppFilter,
  AppSettings,
  ConversionOptions,
  ExportedApk,
  SortKey,
} from './types/apk';
import {
  buildAndroidProjectZip,
  buildApkBytes,
  computeSha256Hex,
  filterAndSortApps,
  formatApkFilename,
  formatBytes,
} from './utils/apkPackager';
import {
  clearDirectoryHandle,
  writeBytesToPersistedDirectory,
} from './utils/directoryStorage';
import { AppListRow } from './components/AppListRow';
import { ExportsView } from './components/ExportsView';
import { ImportPackageModal } from './components/ImportPackageModal';
import { InspectorPanel } from './components/InspectorPanel';
import { InstallerView } from './components/InstallerView';
import {
  DesktopNavigationRail,
  MobileBottomBar,
} from './components/NavigationChrome';
import { ParcelLogo } from './components/ParcelLogo';
import { SaveFolderModal } from './components/SaveFolderModal';
import { SettingsView } from './components/SettingsView';

const STORAGE_EXPORTS_KEY = 'parcel_exports_v1';
const STORAGE_SETTINGS_KEY = 'parcel_settings_v2';
const LEGACY_SETTINGS_KEY = 'parcel_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'system',
  themeSeed: 'sage',
  useMaterial3: true,
  matchSystemColors: false,
  saveDirectoryName: null,
  filenamePattern: 'name_version',
  defaultIncludeSplits: true,
  defaultStripDebug: true,
  defaultSignArchive: true,
};

const VALID_MODES = new Set(['system', 'light', 'dark']);
const VALID_SEEDS = new Set(['sage', 'ocean', 'slate', 'clay']);
const VALID_PATTERNS = new Set(['name_version', 'package_versionCode', 'name_only']);

function loadInitialSettings(): AppSettings {
  try {
    const raw =
      localStorage.getItem(STORAGE_SETTINGS_KEY) ??
      localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      themeMode:
        parsed.themeMode && VALID_MODES.has(parsed.themeMode)
          ? parsed.themeMode
          : DEFAULT_SETTINGS.themeMode,
      themeSeed:
        parsed.themeSeed && VALID_SEEDS.has(parsed.themeSeed)
          ? parsed.themeSeed
          : DEFAULT_SETTINGS.themeSeed,
      useMaterial3:
        typeof parsed.useMaterial3 === 'boolean'
          ? parsed.useMaterial3
          : DEFAULT_SETTINGS.useMaterial3,
      matchSystemColors:
        typeof parsed.matchSystemColors === 'boolean'
          ? parsed.matchSystemColors
          : DEFAULT_SETTINGS.matchSystemColors,
      saveDirectoryName:
        typeof parsed.saveDirectoryName === 'string' && parsed.saveDirectoryName.trim()
          ? parsed.saveDirectoryName.trim()
          : null,
      filenamePattern:
        parsed.filenamePattern && VALID_PATTERNS.has(parsed.filenamePattern)
          ? parsed.filenamePattern
          : DEFAULT_SETTINGS.filenamePattern,
      defaultIncludeSplits:
        typeof parsed.defaultIncludeSplits === 'boolean'
          ? parsed.defaultIncludeSplits
          : DEFAULT_SETTINGS.defaultIncludeSplits,
      defaultStripDebug:
        typeof parsed.defaultStripDebug === 'boolean'
          ? parsed.defaultStripDebug
          : DEFAULT_SETTINGS.defaultStripDebug,
      defaultSignArchive:
        typeof parsed.defaultSignArchive === 'boolean'
          ? parsed.defaultSignArchive
          : DEFAULT_SETTINGS.defaultSignArchive,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadInitialExports(): ExportedApk[] {
  try {
    const raw = localStorage.getItem(STORAGE_EXPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const FILTER_TABS: { id: AppFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'user', label: 'User' },
  { id: 'system', label: 'System' },
  { id: 'split', label: 'Split APKs' },
];

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [activeTab, setActiveTab] = useState<ActiveTab>('apps');
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<AppFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('name');

  const [selectedAppId, setSelectedAppId] = useState<string>('app-antennapod');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [batchMode, setBatchMode] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);

  const [conversionOptions, setConversionOptions] = useState<ConversionOptions>(() => ({
    format: 'apk',
    includeSplits: settings.defaultIncludeSplits,
    stripDebugInfo: settings.defaultStripDebug,
    signArchive: settings.defaultSignArchive,
    filenamePattern: settings.filenamePattern,
  }));

  const [isConverting, setIsConverting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);

  const [exportsList, setExportsList] = useState<ExportedApk[]>(loadInitialExports);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [saveFolderModalOpen, setSaveFolderModalOpen] = useState(false);
  const [pendingSaveItem, setPendingSaveItem] = useState<ExportedApk | null>(null);
  const [pendingRawSave, setPendingRawSave] = useState<{
    bytes: Uint8Array;
    filename: string;
  } | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  // In-memory store for real binary APK bytes generated/imported during session
  const binaryCacheRef = useRef<Map<string, Uint8Array>>(new Map());
  const snackbarTimerRef = useRef<number | null>(null);

  const cacheBinary = (id: string, bytes: Uint8Array) => {
    const cache = binaryCacheRef.current;
    if (cache.size >= 40 && !cache.has(id)) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(id, bytes);
  };

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' && systemDark);

  // Sync dark mode class, Material 3 flag, and color seed attribute on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.seed = settings.matchSystemColors ? 'system' : settings.themeSeed;
    root.dataset.m3 = settings.useMaterial3 ? 'true' : 'false';
    if (resolvedDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings, resolvedDark]);

  // Keep active conversion options synced with global defaults when changed in Settings
  useEffect(() => {
    setConversionOptions((prev) => ({
      ...prev,
      filenamePattern: settings.filenamePattern,
      includeSplits: settings.defaultIncludeSplits,
      stripDebugInfo: settings.defaultStripDebug,
      signArchive: settings.defaultSignArchive,
    }));
  }, [
    settings.filenamePattern,
    settings.defaultIncludeSplits,
    settings.defaultStripDebug,
    settings.defaultSignArchive,
  ]);

  // Persist exports history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_EXPORTS_KEY, JSON.stringify(exportsList));
    } catch {
      // Ignore storage quota errors
    }
  }, [exportsList]);

  // Clean up snackbar timer on unmount
  useEffect(() => {
    return () => {
      if (snackbarTimerRef.current) {
        window.clearTimeout(snackbarTimerRef.current);
      }
    };
  }, []);

  // Lock body scroll when overlay modal is open, and allow Escape to close sheet
  useEffect(() => {
    const overlayOpen = mobileSheetOpen || importModalOpen || saveFolderModalOpen;
    if (!overlayOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (saveFolderModalOpen) {
          setSaveFolderModalOpen(false);
          setPendingSaveItem(null);
          setPendingRawSave(null);
        } else if (mobileSheetOpen) {
          setMobileSheetOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileSheetOpen, importModalOpen, saveFolderModalOpen]);

  const showSnackbar = (message: string) => {
    setSnackbarMessage(message);
    if (snackbarTimerRef.current) {
      window.clearTimeout(snackbarTimerRef.current);
    }
    snackbarTimerRef.current = window.setTimeout(() => {
      setSnackbarMessage(null);
    }, 3200);
  };

  const filteredApps = useMemo(
    () => filterAndSortApps(INSTALLED_APPS, searchQuery, filter, sortBy),
    [searchQuery, filter, sortBy],
  );

  const selectedApp = useMemo(
    () => INSTALLED_APPS.find((a) => a.id === selectedAppId) ?? null,
    [selectedAppId],
  );

  const exportedAppIdSet = useMemo(
    () => new Set(exportsList.map((e) => e.appId)),
    [exportsList],
  );

  const latestExportForSelected = useMemo(() => {
    if (!selectedApp) return null;
    return exportsList.find((e) => e.appId === selectedApp.id) ?? null;
  }, [exportsList, selectedApp]);

  const totalDeviceAppSize = useMemo(
    () => filteredApps.reduce((sum, app) => sum + app.sizeBytes, 0),
    [filteredApps],
  );

  const triggerBinaryDownload = (bytes: Uint8Array, filename: string, mimeType: string) => {
    const bufferCopy = new Uint8Array(bytes.byteLength);
    bufferCopy.set(bytes);
    const blob = new Blob([bufferCopy.buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const getOrRebuildBytes = (item: ExportedApk): Uint8Array => {
    const cached = binaryCacheRef.current.get(item.id);
    if (cached) return cached;

    const matchedApp = INSTALLED_APPS.find((a) => a.id === item.appId) ?? {
      id: item.appId,
      name: item.appName,
      packageName: item.packageName,
      versionName: item.versionName,
      versionCode: item.versionCode,
      sizeBytes: item.originalSizeBytes,
      minSdk: 24,
      targetSdk: 35,
      category: 'user' as const,
      isSplitApk: Boolean(item.isSplitMerged),
      splitModules: [],
      updatedAt: item.createdAt.slice(0, 10),
      sourcePath: item.sourceUrl ?? `/data/app/${item.packageName}/base.apk`,
      glyph: item.glyph,
      accentBg: item.accentBg,
      accentFg: item.accentFg,
      signatureAlgo: 'APK Signature Scheme v3' as const,
      permissionsCount: 2,
    };

    const { bytes } = buildApkBytes(matchedApp, {
      format: item.format,
      includeSplits: item.conversionFlags?.includeSplits ?? true,
      stripDebugInfo: item.conversionFlags?.stripDebugInfo ?? true,
      signArchive: item.conversionFlags?.signArchive ?? true,
      filenamePattern: settings.filenamePattern,
    });
    cacheBinary(item.id, bytes);
    return bytes;
  };

  const convertSingleApp = async (app: AndroidApp, openInspector = false) => {
    if (isConverting) return;

    setSelectedAppId(app.id);
    if (openInspector && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }

    setIsConverting(true);
    setProgressPercent(25);

    // Brief yield so progress bar renders smoothly
    await new Promise((r) => window.setTimeout(r, 90));
    setProgressPercent(65);

    const effectiveOptions: ConversionOptions = { ...conversionOptions };

    const { bytes, entries } = buildApkBytes(app, effectiveOptions);
    const sha256 = await computeSha256Hex(bytes);
    setProgressPercent(100);

    await new Promise((r) => window.setTimeout(r, 70));

    const filename = formatApkFilename(
      app,
      effectiveOptions.filenamePattern,
      effectiveOptions.format,
    );
    const exportId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    cacheBinary(exportId, bytes);

    const record: ExportedApk = {
      id: exportId,
      appId: app.id,
      appName: app.name,
      packageName: app.packageName,
      versionName: app.versionName,
      versionCode: app.versionCode,
      filename,
      format: effectiveOptions.format,
      originalSizeBytes: app.sizeBytes,
      outputSizeBytes: bytes.length,
      sha256,
      createdAt: new Date().toISOString(),
      glyph: app.glyph,
      accentBg: app.accentBg,
      accentFg: app.accentFg,
      includedEntries: entries,
      isSplitMerged: app.isSplitApk && effectiveOptions.includeSplits,
      conversionFlags: {
        includeSplits: effectiveOptions.includeSplits,
        stripDebugInfo: effectiveOptions.stripDebugInfo,
        signArchive: effectiveOptions.signArchive,
      },
    };

    setExportsList((prev) => [record, ...prev]);
    setIsConverting(false);
    setProgressPercent(0);
    showSnackbar(`Converted ${app.name} to ${filename}`);
  };

  const handleBatchConvert = async () => {
    if (batchIds.length === 0) return;
    const targets = INSTALLED_APPS.filter((a) => batchIds.includes(a.id));
    setIsConverting(true);
    const created: ExportedApk[] = [];

    for (let i = 0; i < targets.length; i++) {
      const app = targets[i];
      setProgressPercent(Math.round(((i + 0.5) / targets.length) * 100));
      const { bytes, entries } = buildApkBytes(app, conversionOptions);
      const sha256 = await computeSha256Hex(bytes);
      const filename = formatApkFilename(
        app,
        conversionOptions.filenamePattern,
        conversionOptions.format,
      );
      const exportId = `exp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      cacheBinary(exportId, bytes);

      created.push({
        id: exportId,
        appId: app.id,
        appName: app.name,
        packageName: app.packageName,
        versionName: app.versionName,
        versionCode: app.versionCode,
        filename,
        format: conversionOptions.format,
        originalSizeBytes: app.sizeBytes,
        outputSizeBytes: bytes.length,
        sha256,
        createdAt: new Date().toISOString(),
        glyph: app.glyph,
        accentBg: app.accentBg,
        accentFg: app.accentFg,
        includedEntries: entries,
        isSplitMerged: app.isSplitApk && conversionOptions.includeSplits,
        conversionFlags: {
          includeSplits: conversionOptions.includeSplits,
          stripDebugInfo: conversionOptions.stripDebugInfo,
          signArchive: conversionOptions.signArchive,
        },
      });
    }

    setExportsList((prev) => [...created, ...prev]);
    setIsConverting(false);
    setProgressPercent(0);
    setBatchIds([]);
    setBatchMode(false);
    showSnackbar(`Converted ${created.length} apps to APK`);
  };

  const executeSaveRawToDirectory = async (
    bytes: Uint8Array,
    filename: string,
    dirName: string,
  ) => {
    const nativeWrite = await writeBytesToPersistedDirectory(bytes, filename);
    if (nativeWrite.ok) {
      showSnackbar(
        `Saved ${filename} to ${nativeWrite.directoryName ?? dirName}`,
      );
      return;
    }

    triggerBinaryDownload(
      bytes,
      filename,
      filename.endsWith('.apk')
        ? 'application/vnd.android.package-archive'
        : 'application/octet-stream',
    );
    showSnackbar(`Saved ${filename} (${dirName})`);
  };

  const executeSaveToDirectory = async (item: ExportedApk, dirName: string) => {
    const bytes = getOrRebuildBytes(item);
    await executeSaveRawToDirectory(bytes, item.filename, dirName);
  };

  const handleSaveExport = async (item: ExportedApk) => {
    if (!settings.saveDirectoryName) {
      setPendingRawSave(null);
      setPendingSaveItem(item);
      setSaveFolderModalOpen(true);
      return;
    }
    await executeSaveToDirectory(item, settings.saveDirectoryName);
  };

  const handleSaveStagedPackage = async (
    bytes: Uint8Array,
    filename: string,
  ) => {
    if (!settings.saveDirectoryName) {
      setPendingSaveItem(null);
      setPendingRawSave({ bytes, filename });
      setSaveFolderModalOpen(true);
      return;
    }
    await executeSaveRawToDirectory(bytes, filename, settings.saveDirectoryName);
  };

  const handleSelectSaveFolder = async (
    folderName: string,
    isNativeHandle: boolean,
  ) => {
    if (!isNativeHandle) {
      await clearDirectoryHandle();
    }
    setSettings((prev) => ({ ...prev, saveDirectoryName: folderName }));
    setSaveFolderModalOpen(false);
    const pending = pendingSaveItem;
    const rawPending = pendingRawSave;
    setPendingSaveItem(null);
    setPendingRawSave(null);
    if (pending) {
      await executeSaveToDirectory(pending, folderName);
    } else if (rawPending) {
      await executeSaveRawToDirectory(
        rawPending.bytes,
        rawPending.filename,
        folderName,
      );
    } else {
      showSnackbar(`Save directory set to ${folderName}`);
    }
  };

  const handleResetSaveDirectory = async () => {
    await clearDirectoryHandle();
    setSettings((prev) => ({ ...prev, saveDirectoryName: null }));
    showSnackbar('Reset saved directory — Parcel will ask on next save');
  };

  const handleShareExport = async (item: ExportedApk) => {
    const bytes = getOrRebuildBytes(item);
    const bufferCopy = new Uint8Array(bytes.byteLength);
    bufferCopy.set(bytes);
    const file = new File([bufferCopy.buffer], item.filename, {
      type: 'application/vnd.android.package-archive',
    });

    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({
          title: `${item.appName} APK`,
          text: `${item.filename} (${item.packageName}) · SHA-256: ${item.sha256.slice(0, 16)}…`,
          files: [file],
        });
        showSnackbar(`Shared ${item.filename}`);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const summary = `${item.appName} (${item.filename})\nPackage: ${item.packageName}\nVersion: ${item.versionName}\nSHA-256: ${item.sha256}`;
    try {
      await navigator.clipboard.writeText(summary);
      showSnackbar('Share details copied — download APK to transfer directly');
    } catch {
      showSnackbar(`Ready to share ${item.filename} via Download or QR`);
    }
  };

  const handleCopyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
    showSnackbar(message);
  };

  const handleImportArchiveComplete = (result: {
    filename: string;
    appName: string;
    packageName: string;
    versionName: string;
    bytes: Uint8Array;
    sha256: string;
    entries: string[];
  }) => {
    const exportId = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    cacheBinary(exportId, result.bytes);

    const record: ExportedApk = {
      id: exportId,
      appId: exportId,
      appName: result.appName,
      packageName: result.packageName,
      versionName: result.versionName,
      versionCode: 1,
      filename: result.filename,
      format: result.filename.endsWith('.apks') ? 'apks' : 'apk',
      originalSizeBytes: result.bytes.length,
      outputSizeBytes: result.bytes.length,
      sha256: result.sha256,
      createdAt: new Date().toISOString(),
      glyph: 'package',
      accentBg: '#266A41',
      accentFg: '#FFFFFF',
      includedEntries: result.entries,
      isImported: true,
    };

    setExportsList((prev) => [record, ...prev]);
    setActiveTab('exports');
    showSnackbar(`Imported ${result.filename}`);
  };

  const handleCreateWebAppApk = async (input: {
    appName: string;
    packageName: string;
    versionName: string;
    startUrl: string;
  }) => {
    const syntheticApp: AndroidApp = {
      id: `web-${Date.now()}`,
      name: input.appName,
      packageName: input.packageName,
      versionName: input.versionName,
      versionCode: 100,
      sizeBytes: 1_840_000,
      minSdk: 24,
      targetSdk: 35,
      category: 'user',
      isSplitApk: false,
      splitModules: [],
      updatedAt: new Date().toISOString().slice(0, 10),
      sourcePath: input.startUrl,
      glyph: 'firefox',
      accentBg: '#1A5F8C',
      accentFg: '#FFFFFF',
      signatureAlgo: 'APK Signature Scheme v3',
      permissionsCount: 2,
    };

    const { bytes, entries } = buildApkBytes(syntheticApp, {
      ...conversionOptions,
      format: 'apk',
    });
    const sha256 = await computeSha256Hex(bytes);
    const filename = formatApkFilename(syntheticApp, settings.filenamePattern, 'apk');
    const exportId = `webexp-${Date.now()}`;
    cacheBinary(exportId, bytes);

    const record: ExportedApk = {
      id: exportId,
      appId: syntheticApp.id,
      appName: syntheticApp.name,
      packageName: syntheticApp.packageName,
      versionName: syntheticApp.versionName,
      versionCode: syntheticApp.versionCode,
      filename,
      format: 'apk',
      originalSizeBytes: bytes.length,
      outputSizeBytes: bytes.length,
      sha256,
      createdAt: new Date().toISOString(),
      glyph: 'package',
      accentBg: '#1A5F8C',
      accentFg: '#FFFFFF',
      includedEntries: entries,
      isImported: true,
      conversionFlags: {
        includeSplits: conversionOptions.includeSplits,
        stripDebugInfo: conversionOptions.stripDebugInfo,
        signArchive: conversionOptions.signArchive,
      },
      sourceUrl: input.startUrl,
    };

    setExportsList((prev) => [record, ...prev]);
    setActiveTab('exports');
    showSnackbar(`Built ${filename}`);
  };

  const handleDownloadAndroidSource = () => {
    const zipBytes = buildAndroidProjectZip();
    triggerBinaryDownload(zipBytes, 'parcel-android-material3.zip', 'application/zip');
    showSnackbar('Downloaded parcel-android-material3.zip');
  };

  const handleSelectRow = (app: AndroidApp) => {
    setSelectedAppId(app.id);
    if (window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const toggleBatchItem = (appId: string) => {
    setBatchIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId],
    );
  };

  return (
    <div className="min-h-screen bg-[var(--m3-surface)] text-[var(--m3-on-surface)] flex">
      {/* Desktop Material 3 Navigation Rail */}
      <DesktopNavigationRail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        exportsCount={exportsList.length}
        resolvedDark={resolvedDark}
        onToggleTheme={() =>
          setSettings((s) => ({
            ...s,
            themeMode: resolvedDark ? 'light' : 'dark',
          }))
        }
        onOpenImport={() => setImportModalOpen(true)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top App Bar (56px, paired with 64px Bottom Bar = 120px <= 15% of 844px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-[var(--m3-surface)]/92 backdrop-blur-md border-b border-[var(--m3-outline-variant)]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ParcelLogo size={32} className="shrink-0" />
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-lg font-bold tracking-tight text-[var(--m3-on-surface)] truncate">
                Parcel
              </span>
              <span className="text-[11px] font-mono text-[var(--m3-on-surface-variant)] shrink-0">
                v3
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-circle="true"
              onClick={() => setImportModalOpen(true)}
              aria-label="Import APK or Web App"
              className="m3-focus min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
            >
              <Upload size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              data-circle="true"
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  themeMode: resolvedDark ? 'light' : 'dark',
                }))
              }
              aria-label={
                resolvedDark
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
              className="m3-focus min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
            >
              {resolvedDark ? (
                <Sun size={19} aria-hidden="true" />
              ) : (
                <Moon size={19} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Main Scroll Workspace */}
        <main className="flex-1 w-full max-w-[1340px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10">
          {/* Desktop Brand Heading Bar */}
          <div className="hidden lg:flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--m3-outline-variant)]/40">
            <div className="flex items-center gap-3">
              <ParcelLogo size={38} className="shrink-0" />
              <div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xl font-bold tracking-tight text-[var(--m3-on-surface)]">
                    Parcel
                  </span>
                  <span className="text-xs font-mono text-[var(--m3-on-surface-variant)]">
                    v3
                  </span>
                </div>
                <p className="text-xs text-[var(--m3-on-surface-variant)]">
                  Material 3 APK Converter, Package Installer &amp; Sharer
                </p>
              </div>
            </div>

            {activeTab !== 'installer' && (
              <button
                type="button"
                onClick={() => setActiveTab('installer')}
                className="m3-focus min-h-[40px] px-4 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-95 transition-colors cursor-pointer whitespace-nowrap"
              >
                <HardDriveDownload size={15} aria-hidden="true" />
                <span>Open Installer</span>
              </button>
            )}
          </div>
          {activeTab === 'apps' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left / Primary Column: Installed Apps List */}
              <section className="lg:col-span-7 xl:col-span-7 flex flex-col gap-4 min-w-0">
                {/* Page Title + Summary */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--m3-on-surface)]">
                      Installed Apps
                    </h1>
                    <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 font-mono tabular-nums">
                      {filteredApps.length} {filteredApps.length === 1 ? 'app' : 'apps'} shown ·{' '}
                      {formatBytes(totalDeviceAppSize)} total
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBatchMode((prev) => !prev);
                        setBatchIds([]);
                      }}
                      aria-pressed={batchMode}
                      className={`m3-focus min-h-[40px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        batchMode
                          ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                          : 'bg-[var(--m3-surface-container)] text-[var(--m3-on-surface)] hover:bg-[var(--m3-surface-high)]'
                      }`}
                    >
                      <CheckSquare size={15} aria-hidden="true" />
                      <span>{batchMode ? 'Done selecting' : 'Select multiple'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setImportModalOpen(true)}
                      className="m3-focus hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)] text-xs font-semibold text-[var(--m3-on-surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload size={15} aria-hidden="true" />
                      <span>Import file</span>
                    </button>
                  </div>
                </div>

                {/* Material 3 Search Bar + Sort */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      size={18}
                      aria-hidden="true"
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)] pointer-events-none"
                    />
                    <label htmlFor="app-search-input" className="sr-only">
                      Search installed apps by name or package ID
                    </label>
                    <input
                      id="app-search-input"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search apps or package ID…"
                      className="m3-focus w-full h-12 pl-11 pr-10 rounded-full bg-[var(--m3-surface-container)] text-sm text-[var(--m3-on-surface)] placeholder:text-[var(--m3-on-surface-variant)] border border-transparent focus:border-[var(--m3-primary)]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search query"
                        className="m3-focus absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="relative shrink-0">
                    <label htmlFor="sort-apps-select" className="sr-only">
                      Sort apps
                    </label>
                    <select
                      id="sort-apps-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortKey)}
                      className="m3-focus appearance-none w-full sm:w-auto h-12 pl-4 pr-10 rounded-full bg-[var(--m3-surface-container)] text-xs font-semibold text-[var(--m3-on-surface)] border border-transparent cursor-pointer"
                    >
                      <option value="name">Sort: Name (A–Z)</option>
                      <option value="size">Sort: Largest first</option>
                      <option value="updated">Sort: Recently updated</option>
                    </select>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--m3-on-surface-variant)]"
                    />
                  </div>
                </div>

                {/* Filter Segmented Control */}
                <div
                  role="group"
                  aria-label="Filter installed apps"
                  className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                >
                  {FILTER_TABS.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFilter(tab.id)}
                        className={`m3-focus min-h-[40px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)]'
                            : 'bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/60 text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Batch Action Bar */}
                {batchMode && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
                    <span className="text-sm font-semibold font-mono tabular-nums">
                      {batchIds.length} selected
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const allVisibleSelected =
                            filteredApps.length > 0 &&
                            filteredApps.every((a) => batchIds.includes(a.id));
                          setBatchIds(
                            allVisibleSelected ? [] : filteredApps.map((a) => a.id),
                          );
                        }}
                        className="m3-focus min-h-[38px] px-3 rounded-full text-xs font-semibold hover:bg-black/10 cursor-pointer whitespace-nowrap"
                      >
                        {filteredApps.length > 0 &&
                        filteredApps.every((a) => batchIds.includes(a.id))
                          ? 'Deselect all'
                          : 'Select all'}
                      </button>
                      <button
                        type="button"
                        disabled={batchIds.length === 0 || isConverting}
                        onClick={handleBatchConvert}
                        className="m3-focus min-h-[40px] px-4 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <FileArchive size={15} aria-hidden="true" />
                        <span>
                          Convert {batchIds.length}{' '}
                          {batchIds.length === 1 ? 'APK' : 'APKs'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* App List Container */}
                {filteredApps.length === 0 ? (
                  <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-10 text-center flex flex-col items-center">
                    <p className="text-base font-semibold text-[var(--m3-on-surface)]">
                      No matching apps found
                    </p>
                    <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1">
                      Try a different search term or reset your active filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setFilter('all');
                      }}
                      className="m3-focus mt-4 min-h-[42px] px-5 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <ul
                    data-testid="installed-apps-list"
                    className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-2 flex flex-col divide-y divide-[var(--m3-outline-variant)]/25"
                  >
                    {filteredApps.map((app) => (
                      <AppListRow
                        key={app.id}
                        app={app}
                        isSelected={selectedAppId === app.id}
                        isBatchChecked={batchIds.includes(app.id)}
                        batchMode={batchMode}
                        hasExported={exportedAppIdSet.has(app.id)}
                        isConverting={isConverting}
                        onSelect={handleSelectRow}
                        onToggleBatch={toggleBatchItem}
                        onQuickConvert={(target) => convertSingleApp(target, true)}
                      />
                    ))}
                  </ul>
                )}
              </section>

              {/* Right / Secondary Column (Desktop): Persistent Material 3 Conversion & Share Studio */}
              <aside className="hidden lg:block lg:col-span-5 xl:col-span-5 sticky top-6">
                <InspectorPanel
                  app={selectedApp}
                  options={conversionOptions}
                  onChangeOptions={setConversionOptions}
                  isConverting={isConverting}
                  progressPercent={progressPercent}
                  latestExport={latestExportForSelected}
                  onConvert={(target) => convertSingleApp(target, false)}
                  onSaveExport={handleSaveExport}
                  onShareExport={handleShareExport}
                  saveDirectoryName={settings.saveDirectoryName}
                  onCopyText={handleCopyText}
                />
              </aside>
            </div>
          )}

          {activeTab === 'installer' && (
            <InstallerView
              onSaveStagedPackage={handleSaveStagedPackage}
              onCopyText={handleCopyText}
              onShowSnackbar={showSnackbar}
            />
          )}

          {activeTab === 'exports' && (
            <ExportsView
              exportsList={exportsList}
              onSave={handleSaveExport}
              onShare={handleShareExport}
              onDelete={(id) => {
                setExportsList((prev) => prev.filter((item) => item.id !== id));
                binaryCacheRef.current.delete(id);
                showSnackbar('Removed exported APK');
              }}
              onClearAll={() => {
                setExportsList([]);
                binaryCacheRef.current.clear();
                showSnackbar('Cleared export history');
              }}
              onCopyText={handleCopyText}
              onGoToApps={() => setActiveTab('apps')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={setSettings}
              onChangeSaveDirectory={() => {
                setPendingSaveItem(null);
                setPendingRawSave(null);
                setSaveFolderModalOpen(true);
              }}
              onResetSaveDirectory={handleResetSaveDirectory}
              onDownloadAndroidSource={handleDownloadAndroidSource}
            />
          )}
        </main>
      </div>

      {/* Mobile Material 3 Bottom Navigation Bar */}
      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        exportsCount={exportsList.length}
      />

      {/* Mobile Material 3 Modal Bottom Sheet for App Conversion & Sharing */}
      {mobileSheetOpen && selectedApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedApp.name} APK conversion sheet`}
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSheetOpen(false);
          }}
        >
          <div className="w-full max-h-[88vh] overflow-y-auto rounded-t-3xl bg-[var(--m3-surface)] p-5 pb-8 shadow-2xl">
            <div className="w-10 h-1.5 rounded-full bg-[var(--m3-outline-variant)] mx-auto mb-4" />
            <InspectorPanel
              app={selectedApp}
              options={conversionOptions}
              onChangeOptions={setConversionOptions}
              isConverting={isConverting}
              progressPercent={progressPercent}
              latestExport={latestExportForSelected}
              onConvert={(target) => convertSingleApp(target, false)}
              onSaveExport={handleSaveExport}
              onShareExport={handleShareExport}
              saveDirectoryName={settings.saveDirectoryName}
              onCopyText={handleCopyText}
              onCloseMobile={() => setMobileSheetOpen(false)}
              isSheet
            />
          </div>
        </div>
      )}

      {/* Permanent Save Directory Selection Modal (first save or Settings change) */}
      <SaveFolderModal
        isOpen={saveFolderModalOpen}
        currentFolder={settings.saveDirectoryName}
        pendingFilename={pendingSaveItem?.filename ?? pendingRawSave?.filename ?? null}
        onClose={() => {
          setSaveFolderModalOpen(false);
          setPendingSaveItem(null);
          setPendingRawSave(null);
        }}
        onSelectFolder={handleSelectSaveFolder}
      />

      {/* Import Local Archive / Web App to APK Modal */}
      <ImportPackageModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportComplete={handleImportArchiveComplete}
        onCreateWebAppApk={handleCreateWebAppApk}
      />

      {/* Material 3 Snackbar Feedback */}
      {snackbarMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 lg:left-1/2 lg:right-auto lg:-translate-x-1/2 bottom-20 lg:bottom-6 z-50 lg:min-w-[320px] lg:max-w-md px-4 py-3 rounded-2xl bg-[var(--m3-on-surface)] text-[var(--m3-surface)] text-sm font-medium shadow-lg flex items-center justify-between gap-3"
        >
          <span className="truncate">{snackbarMessage}</span>
          <button
            type="button"
            onClick={() => setSnackbarMessage(null)}
            aria-label="Dismiss notification"
            className="text-xs font-semibold opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}
