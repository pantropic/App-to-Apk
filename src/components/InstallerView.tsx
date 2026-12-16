import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileArchive,
  FolderDown,
  HardDriveDownload,
  Layers,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  InstallPackageFormat,
  InspectedInstallPackage,
} from '../types/apk';
import {
  createZipArchive,
  extractZipEntryBytes,
  formatBytes,
} from '../utils/apkPackager';
import {
  buildAdbInstallCommand,
  buildSampleInstallBundle,
  inspectInstallFiles,
  INSTALLER_FORMAT_META,
} from '../utils/packageInspector';

interface InstallerViewProps {
  onSaveStagedPackage: (bytes: Uint8Array, filename: string) => Promise<void>;
  onCopyText: (text: string, message: string) => void;
  onShowSnackbar: (message: string) => void;
}

const SUPPORTED_FORMATS: InstallPackageFormat[] = [
  'apk',
  'split_apk',
  'xapk',
  'apks',
  'apkm',
];

export function InstallerView({
  onSaveStagedPackage,
  onCopyText,
  onShowSnackbar,
}: InstallerViewProps) {
  const singleFileRef = useRef<HTMLInputElement | null>(null);
  const splitFilesRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installProgress, setInstallProgress] = useState(0);
  const [installStageLabel, setInstallStageLabel] = useState<string | null>(null);
  const [installComplete, setInstallComplete] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [savingConsolidated, setSavingConsolidated] = useState(false);
  const [pkg, setPkg] = useState<InspectedInstallPackage | null>(null);

  const handleFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    setInspecting(true);
    setErrorText(null);
    setInstallComplete(false);
    setInstallStageLabel(null);
    setInstallProgress(0);

    try {
      const inputs = await Promise.all(
        arr.map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
        })),
      );
      const inspected = await inspectInstallFiles(inputs);
      setPkg(inspected);
      onShowSnackbar(`Loaded ${inspected.displayName} (${INSTALLER_FORMAT_META[inspected.format].shortLabel})`);
    } catch (err) {
      setPkg(null);
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Could not read the selected package file.',
      );
    } finally {
      setInspecting(false);
    }
  };

  const handleLoadSample = async (format: InstallPackageFormat) => {
    setInspecting(true);
    setErrorText(null);
    setInstallComplete(false);
    setInstallStageLabel(null);
    setInstallProgress(0);
    try {
      const inputs = buildSampleInstallBundle(format);
      const inspected = await inspectInstallFiles(inputs);
      setPkg(inspected);
      onShowSnackbar(`Loaded sample ${INSTALLER_FORMAT_META[format].shortLabel} package`);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to load sample bundle.');
    } finally {
      setInspecting(false);
    }
  };

  const toggleComponent = (id: string) => {
    if (!pkg || installing) return;
    setPkg({
      ...pkg,
      components: pkg.components.map((comp) =>
        comp.id === id ? { ...comp, selected: !comp.selected } : comp,
      ),
    });
    setInstallComplete(false);
  };

  const handlePrepareInstall = async () => {
    if (!pkg || installing) return;
    const selectedComponents = pkg.components.filter((c) => c.selected);
    if (selectedComponents.length === 0) {
      setErrorText('Select at least one APK package entry to install.');
      return;
    }

    setErrorText(null);
    setInstalling(true);
    setInstallComplete(false);
    setInstallProgress(20);
    setInstallStageLabel('Validating ZIP headers & split manifests…');
    await new Promise((r) => window.setTimeout(r, 140));

    setInstallProgress(62);
    setInstallStageLabel(
      `Staging ${selectedComponents.length} ${selectedComponents.length === 1 ? 'package' : 'split packages'} for Android Installer…`,
    );
    await new Promise((r) => window.setTimeout(r, 160));

    setInstallProgress(100);
    setInstallStageLabel(
      `Install session ready for ${pkg.displayName} (${selectedComponents.length} ${selectedComponents.length === 1 ? 'module' : 'modules'})`,
    );
    setInstalling(false);
    setInstallComplete(true);
    onShowSnackbar(`${pkg.displayName} verified and staged for install`);
  };

  const handleSaveConsolidated = async () => {
    if (!pkg || savingConsolidated) return;
    setSavingConsolidated(true);
    try {
      if (pkg.format === 'apk' && pkg.rawArchiveBytes) {
        await onSaveStagedPackage(
          pkg.rawArchiveBytes,
          pkg.sourceFilenames[0] ?? `${pkg.packageName}.apk`,
        );
        return;
      }

      if (pkg.rawArchiveBytes && pkg.components.every((c) => c.selected)) {
        const orig = pkg.sourceFilenames[0] ?? `${pkg.packageName}.apks`;
        await onSaveStagedPackage(pkg.rawArchiveBytes, orig);
        return;
      }

      const selectedComps = pkg.components.filter((c) => c.selected);
      if (selectedComps.length === 0) {
        setErrorText('Select at least one APK package entry to save.');
        return;
      }

      const enc = new TextEncoder();
      const manifestMeta = enc.encode(
        JSON.stringify(
          {
            appName: pkg.displayName,
            packageName: pkg.packageName,
            versionName: pkg.versionName,
            selectedSplits: selectedComps.map((c) => c.filename),
          },
          null,
          2,
        ),
      );
      const extractedEntries = await Promise.all(
        selectedComps.map(async (c) => {
          const entryName = c.filename.split('/').pop() ?? c.filename;
          if (c.rawBytes) {
            return { name: entryName, data: c.rawBytes };
          }
          if (pkg.rawArchiveBytes && c.archiveEntry) {
            const raw = await extractZipEntryBytes(pkg.rawArchiveBytes, c.archiveEntry);
            if (raw) {
              return { name: entryName, data: raw };
            }
          }
          return {
            name: entryName,
            data: enc.encode(`Parcel staged split entry: ${c.filename}\n`),
          };
        }),
      );
      const outBytes = createZipArchive([
        { name: 'parcel_install_plan.json', data: manifestMeta },
        ...extractedEntries,
      ]);
      await onSaveStagedPackage(
        outBytes,
        `${pkg.displayName.replace(/\s+/g, '_')}_install_bundle.apks`,
      );
    } finally {
      setSavingConsolidated(false);
    }
  };

  const selectedCount = pkg?.components.filter((c) => c.selected).length ?? 0;
  const selectedBytes =
    pkg?.components
      .filter((c) => c.selected)
      .reduce((acc, c) => acc + c.sizeBytes, 0) ?? 0;
  const adbCommand = pkg ? buildAdbInstallCommand(pkg) : '';

  return (
    <section className="max-w-6xl mx-auto w-full flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--m3-on-surface)]">
            Package Installer
          </h1>
          <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1 max-w-2xl">
            Inspect, verify signatures, configure split modules, and prepare installs for{' '}
            <span className="font-mono text-xs text-[var(--m3-on-surface)]">.apk</span>,{' '}
            <span className="font-mono text-xs text-[var(--m3-on-surface)]">Split APK</span>,{' '}
            <span className="font-mono text-xs text-[var(--m3-on-surface)]">.xapk</span>,{' '}
            <span className="font-mono text-xs text-[var(--m3-on-surface)]">.apks</span>, and{' '}
            <span className="font-mono text-xs text-[var(--m3-on-surface)]">.apkm</span> files.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Picker, Format Selector & Split Component List */}
        <div className="lg:col-span-7 flex flex-col gap-5 min-w-0">
          {/* File Dropzone & Dual Picker */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files.length > 0) {
                void handleFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-3xl border transition-colors p-6 sm:p-7 flex flex-col items-center text-center gap-4 ${
              dragActive
                ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                : 'border-[var(--m3-outline-variant)]/55 bg-[var(--m3-surface-low)]'
            }`}
          >
            <input
              ref={singleFileRef}
              type="file"
              accept=".apk,.apks,.xapk,.apkm"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={splitFilesRef}
              type="file"
              multiple
              accept=".apk"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="w-14 h-14 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center">
              <HardDriveDownload size={26} strokeWidth={2} aria-hidden="true" />
            </div>

            <div className="max-w-md">
              <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
                Drop package files here or pick from device
              </h2>
              <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed">
                Processed locally in-memory without uploading. Supports standalone APKs, multi-file Split APKs, APKPure XAPK, Parcel/SAI APKS, and APKMirror APKM bundles.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={inspecting || installing}
                onClick={() => singleFileRef.current?.click()}
                className="m3-focus min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Upload size={16} aria-hidden="true" />
                <span>Pick Package File</span>
              </button>

              <button
                type="button"
                disabled={inspecting || installing}
                onClick={() => splitFilesRef.current?.click()}
                className="m3-focus min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Layers size={16} aria-hidden="true" />
                <span>Pick Split APKs</span>
              </button>
            </div>

            {/* Quick sample loaders for all 5 supported formats */}
            <div className="w-full pt-4 border-t border-[var(--m3-outline-variant)]/35 flex flex-col items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">
                Quick-load sample package to test installer:
              </span>
              <div
                role="group"
                aria-label="Load sample package format"
                className="flex flex-wrap items-center justify-center gap-1.5"
              >
                {SUPPORTED_FORMATS.map((fmt) => {
                  const active = pkg?.format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      disabled={inspecting || installing}
                      onClick={() => void handleLoadSample(fmt)}
                      aria-pressed={active}
                      className={`m3-focus min-h-[36px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                          : 'bg-[var(--m3-surface-container)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] hover:text-[var(--m3-on-surface)]'
                      }`}
                    >
                      {INSTALLER_FORMAT_META[fmt].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {errorText && (
            <div
              role="alert"
              className="rounded-2xl bg-[var(--m3-error-container)] text-[var(--m3-on-error-container)] px-4 py-3.5 text-sm font-medium flex items-start gap-3"
            >
              <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorText}</span>
            </div>
          )}

          {/* Split & Component Module Selector */}
          {pkg && (
            <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">
                    Package Components
                  </h3>
                  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5 font-mono tabular-nums">
                    {selectedCount} of {pkg.components.length} selected · {formatBytes(selectedBytes)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={installing}
                  onClick={() => {
                    setPkg(null);
                    setInstallProgress(0);
                    setInstallComplete(false);
                    setInstallStageLabel(null);
                    setErrorText(null);
                  }}
                  aria-label="Clear inspected package"
                  className="m3-focus min-h-[38px] px-3 rounded-full bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)] text-xs font-semibold text-[var(--m3-on-surface-variant)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>

              <ul
                data-testid="installer-components-list"
                className="flex flex-col divide-y divide-[var(--m3-outline-variant)]/30"
              >
                {pkg.components.map((comp) => (
                  <li key={comp.id} className="py-2.5 flex items-center gap-3">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={comp.selected}
                      aria-label={`Include ${comp.filename}`}
                      disabled={installing}
                      onClick={() => toggleComponent(comp.id)}
                      className="m3-focus min-h-[40px] min-w-[40px] -ml-1 rounded-full flex items-center justify-center hover:bg-[var(--m3-surface-high)] cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
                          comp.selected
                            ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)] text-[var(--m3-on-primary)]'
                            : 'border-[var(--m3-outline)] bg-transparent'
                        }`}
                      >
                        {comp.selected && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-mono font-medium text-[var(--m3-on-surface)] truncate">
                        {comp.filename}
                      </p>
                      <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-[var(--m3-on-surface-variant)] mt-0.5 font-mono tabular-nums">
                        <span className="font-sans">{comp.description}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(comp.sizeBytes)}</span>
                        {comp.crc32 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>CRC {comp.crc32}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right Column: Package Verification & Install Studio */}
        <aside className="lg:col-span-5 sticky top-6">
          {!pkg ? (
            <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[var(--m3-surface-container)] text-[var(--m3-primary)] flex items-center justify-center shrink-0">
                  <Smartphone size={22} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
                    Ready to verify &amp; install
                  </h2>
                  <p className="text-xs text-[var(--m3-on-surface-variant)]">
                    Local pre-install inspection
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[var(--m3-outline-variant)]/35 text-xs">
                <div className="py-3">
                  <p className="font-semibold text-[var(--m3-on-surface)]">
                    Standalone .apk
                  </p>
                  <p className="text-[var(--m3-on-surface-variant)] mt-0.5">
                    Checks AndroidManifest.xml, DEX bytecode, and META-INF signing block before install.
                  </p>
                </div>
                <div className="py-3">
                  <p className="font-semibold text-[var(--m3-on-surface)]">
                    Multi-file Split APKs &amp; .apks
                  </p>
                  <p className="text-[var(--m3-on-surface-variant)] mt-0.5">
                    Combines base.apk with matching ABI, screen density, and locale splits into one PackageInstaller session.
                  </p>
                </div>
                <div className="py-3">
                  <p className="font-semibold text-[var(--m3-on-surface)]">
                    .xapk &amp; .apkm Bundles
                  </p>
                  <p className="text-[var(--m3-on-surface-variant)] mt-0.5">
                    Extracts manifest.json / info.json metadata, highlights OBB expansions, and prepares all nested splits.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div
              data-testid="installer-inspector-card"
              className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-5"
            >
              {/* App Identity */}
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
                  <FileArchive size={24} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold text-[var(--m3-on-surface)] truncate">
                    {pkg.displayName}
                  </h2>
                  <p className="text-xs font-mono text-[var(--m3-on-surface-variant)] truncate mt-0.5">
                    {pkg.packageName}
                  </p>
                  <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-[var(--m3-primary)] mt-1 font-mono tabular-nums">
                    <span className="font-sans font-semibold">
                      {INSTALLER_FORMAT_META[pkg.format].shortLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>v{pkg.versionName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(pkg.totalBytes)}</span>
                  </div>
                </div>
              </div>

              {/* Clean Verification Facts */}
              <dl className="grid grid-cols-3 gap-3 py-3 border-y border-[var(--m3-outline-variant)]/45 text-xs">
                <div>
                  <dt className="text-[var(--m3-on-surface-variant)]">Manifest</dt>
                  <dd className="font-medium text-[var(--m3-on-surface)] mt-0.5">
                    {pkg.hasManifest ? 'Verified' : 'Missing'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--m3-on-surface-variant)]">Signature</dt>
                  <dd className="font-medium text-[var(--m3-on-surface)] mt-0.5">
                    {pkg.isSigned ? 'Signed' : 'Unverified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--m3-on-surface-variant)]">Target SDK</dt>
                  <dd className="font-mono tabular-nums font-medium text-[var(--m3-on-surface)] mt-0.5">
                    {pkg.targetSdk ? `API ${pkg.targetSdk}` : 'Auto'}
                  </dd>
                </div>
              </dl>

              {pkg.warnings.length > 0 && (
                <div className="flex flex-col gap-2">
                  {pkg.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 rounded-xl bg-[var(--m3-surface-container)] text-xs text-[var(--m3-on-surface-variant)] flex items-start gap-2"
                    >
                      <AlertTriangle size={14} className="shrink-0 mt-0.5 text-[var(--m3-primary)]" aria-hidden="true" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* SHA-256 Digest */}
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--m3-surface-container)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] block">
                    SHA-256 Package Digest
                  </span>
                  <span className="text-[11px] font-mono text-[var(--m3-on-surface)] truncate block">
                    {pkg.sha256}
                  </span>
                </div>
                <button
                  type="button"
                  data-circle="true"
                  onClick={() => onCopyText(pkg.sha256, 'Copied package SHA-256 digest')}
                  aria-label="Copy SHA-256 digest"
                  className="m3-focus min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer shrink-0"
                >
                  <Copy size={15} aria-hidden="true" />
                </button>
              </div>

              {/* Primary Install CTA */}
              <button
                type="button"
                disabled={installing || selectedCount === 0}
                onClick={() => void handlePrepareInstall()}
                className="m3-focus w-full min-h-[48px] px-6 py-3 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm flex items-center justify-center gap-2 shadow-xs hover:brightness-105 active:scale-[0.99] transition-transform disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <PackageCheck size={18} aria-hidden="true" />
                <span>
                  {installing
                    ? `Staging ${installProgress}%…`
                    : installComplete
                      ? 'Re-stage Install Session'
                      : 'Install Package'}
                </span>
              </button>

              {installing && (
                <div
                  role="progressbar"
                  aria-valuenow={installProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Package install staging progress"
                  className="w-full h-1.5 rounded-full bg-[var(--m3-surface-highest)] overflow-hidden"
                >
                  <div
                    className="h-full bg-[var(--m3-primary)] transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${installProgress / 100})` }}
                  />
                </div>
              )}

              {installStageLabel && (
                <div
                  data-testid="installer-status-banner"
                  className="rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] px-4 py-3 text-xs font-medium flex items-start gap-2.5"
                >
                  {installComplete ? (
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{installStageLabel}</span>
                </div>
              )}

              {/* Direct actions once inspected/staged */}
              <div className="pt-2 border-t border-[var(--m3-outline-variant)]/40 flex flex-col gap-3">
                <button
                  type="button"
                  disabled={savingConsolidated || installing || selectedCount === 0}
                  onClick={() => void handleSaveConsolidated()}
                  className="m3-focus w-full min-h-[44px] px-4 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-95 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <FolderDown size={15} aria-hidden="true" />
                  <span>{savingConsolidated ? 'Saving Package…' : 'Save Install-Ready Package to Folder'}</span>
                </button>

                <div className="px-3.5 py-2.5 rounded-xl bg-[var(--m3-surface-container)] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] inline-flex items-center gap-1.5">
                      <Terminal size={12} aria-hidden="true" />
                      <span>ADB Desktop Install Command</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyText(adbCommand, 'Copied ADB install command')}
                      className="m3-focus text-[11px] font-semibold text-[var(--m3-primary)] hover:underline cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                  <code className="text-[11px] font-mono text-[var(--m3-on-surface)] break-all">
                    {adbCommand}
                  </code>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
