import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileArchive,
  FolderDown,
  Package,
  QrCode,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AndroidApp,
  ConversionOptions,
  ExportedApk,
} from '../types/apk';
import { formatApkFilename, formatBytes } from '../utils/apkPackager';
import { AppIconGlyph } from './AppIconGlyph';
import { M3Switch } from './M3Switch';
import { QrCodeSvg } from './QrCodeSvg';

interface InspectorPanelProps {
  app: AndroidApp | null;
  options: ConversionOptions;
  onChangeOptions: (next: ConversionOptions) => void;
  isConverting: boolean;
  progressPercent: number;
  latestExport: ExportedApk | null;
  onConvert: (app: AndroidApp) => void;
  onSaveExport: (item: ExportedApk) => void;
  onShareExport: (item: ExportedApk) => void;
  saveDirectoryName: string | null;
  onCopyText: (text: string, message: string) => void;
  onCloseMobile?: () => void;
  isSheet?: boolean;
}

export function InspectorPanel({
  app,
  options,
  onChangeOptions,
  isConverting,
  progressPercent,
  latestExport,
  onConvert,
  onSaveExport,
  onShareExport,
  saveDirectoryName,
  onCopyText,
  onCloseMobile,
  isSheet = false,
}: InspectorPanelProps) {
  const [showContents, setShowContents] = useState(false);
  const [showQr, setShowQr] = useState(true);
  const [copiedHash, setCopiedHash] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    setShowContents(false);
    setCopiedHash(false);
  }, [app?.id, latestExport?.id]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  if (!app) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-8 rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45">
        <div className="w-14 h-14 rounded-2xl bg-[var(--m3-surface-high)] text-[var(--m3-on-surface-variant)] flex items-center justify-center mb-4">
          <Package size={26} aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-[var(--m3-on-surface)]">
          Select an app to package
        </h2>
        <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1.5 max-w-xs leading-relaxed">
          Choose any installed Android app from the list to inspect its manifest, convert it into a standalone APK, and share it cleanly.
        </p>
      </div>
    );
  }

  const previewFilename = formatApkFilename(
    app,
    options.filenamePattern,
    options.format,
  );

  const handleCopyHash = () => {
    if (!latestExport) return;
    onCopyText(latestExport.sha256, 'SHA-256 checksum copied');
    setCopiedHash(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      copiedTimerRef.current = null;
      setCopiedHash(false);
    }, 1800);
  };

  return (
    <div
      className={
        isSheet
          ? 'flex flex-col gap-5'
          : 'rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-5'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <AppIconGlyph
            glyph={app.glyph}
            accentBg={app.accentBg}
            accentFg={app.accentFg}
            size="lg"
          />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--m3-on-surface)] truncate">
              {app.name}
            </h2>
            <p className="text-xs font-mono text-[var(--m3-on-surface-variant)] truncate mt-0.5">
              {app.packageName}
            </p>
            <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-[var(--m3-on-surface-variant)] mt-1 font-mono tabular-nums">
              <span>v{app.versionName}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(app.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>API {app.minSdk}–{app.targetSdk}</span>
            </div>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            data-circle="true"
            onClick={onCloseMobile}
            aria-label="Close app details"
            className="m3-focus min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Package Facts (Clean horizontal strip, no cards-in-cards) */}
      <dl className="grid grid-cols-3 gap-3 py-3 border-y border-[var(--m3-outline-variant)]/45 text-xs">
        <div>
          <dt className="text-[var(--m3-on-surface-variant)]">Version code</dt>
          <dd className="font-mono tabular-nums font-medium text-[var(--m3-on-surface)] mt-0.5 truncate">
            {app.versionCode}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--m3-on-surface-variant)]">Package type</dt>
          <dd className="font-medium text-[var(--m3-on-surface)] mt-0.5">
            {app.isSplitApk ? 'Split bundle' : 'Universal'}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--m3-on-surface-variant)]">Permissions</dt>
          <dd className="font-mono tabular-nums font-medium text-[var(--m3-on-surface)] mt-0.5">
            {app.permissionsCount} declared
          </dd>
        </div>
      </dl>

      {/* Conversion Controls */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[var(--m3-on-surface)]">
            Output format
          </span>
          <div
            role="group"
            aria-label="Output package format"
            className="inline-flex rounded-full p-1 bg-[var(--m3-surface-high)]"
          >
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, format: 'apk' })}
              aria-pressed={options.format === 'apk'}
              className={`m3-focus px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                options.format === 'apk'
                  ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                  : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)]'
              }`}
            >
              Standard .apk
            </button>
            <button
              type="button"
              onClick={() => onChangeOptions({ ...options, format: 'apks' })}
              aria-pressed={options.format === 'apks'}
              className={`m3-focus px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                options.format === 'apks'
                  ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                  : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)]'
              }`}
            >
              Bundle .apks
            </button>
          </div>
        </div>

        {/* Material 3 Switches */}
        <div className="flex flex-col divide-y divide-[var(--m3-outline-variant)]/35">
          {app.isSplitApk && (
            <M3Switch
              id="inspector-include-splits"
              checked={options.includeSplits}
              onChange={(checked) =>
                onChangeOptions({ ...options, includeSplits: checked })
              }
              label={`Include split configs (${app.splitModules.length})`}
              description="Bundle ABI, screen density, and language splits"
            />
          )}

          <M3Switch
            id="inspector-sign-archive"
            checked={options.signArchive}
            onChange={(checked) =>
              onChangeOptions({ ...options, signArchive: checked })
            }
            label="Preserve signature block"
            description={`Keep ${app.signatureAlgo} metadata`}
          />

          <M3Switch
            id="inspector-strip-debug"
            checked={options.stripDebugInfo}
            onChange={(checked) =>
              onChangeOptions({ ...options, stripDebugInfo: checked })
            }
            label="Strip debug metadata"
            description="Keep exported archive clean and lightweight"
          />
        </div>

        {/* Live Output Filename Preview */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--m3-surface-container)] text-xs">
          <span className="text-[var(--m3-on-surface-variant)] shrink-0">Output</span>
          <span
            data-testid="output-filename-preview"
            className="font-mono text-[var(--m3-on-surface)] truncate font-medium"
          >
            {previewFilename}
          </span>
        </div>

        {/* Primary Material 3 Filled Action Button */}
        <button
          type="button"
          disabled={isConverting}
          onClick={() => onConvert(app)}
          className="m3-focus w-full min-h-[48px] px-6 py-3 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm flex items-center justify-center gap-2 shadow-xs hover:brightness-105 active:scale-[0.99] transition-transform disabled:opacity-70 cursor-pointer whitespace-nowrap"
        >
          <FileArchive size={18} aria-hidden="true" />
          <span>
            {isConverting
              ? `Packaging ${progressPercent}%…`
              : latestExport
                ? `Re-convert to ${options.format.toUpperCase()}`
                : `Convert to ${options.format.toUpperCase()}`}
          </span>
        </button>

        {/* Linear M3 Progress Indicator */}
        {isConverting && (
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="APK packaging progress"
            className="w-full h-1.5 rounded-full bg-[var(--m3-surface-highest)] overflow-hidden"
          >
            <div
              className="h-full bg-[var(--m3-primary)] transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${progressPercent / 100})` }}
            />
          </div>
        )}
      </div>

      {/* Ready to Share Result Section */}
      {latestExport && !isConverting && (
        <div
          data-testid="conversion-ready-panel"
          className="pt-4 border-t border-[var(--m3-outline-variant)]/50 flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--m3-primary)]">
                <ShieldCheck size={18} aria-hidden="true" />
                <span>Ready to share</span>
              </div>
              <p className="text-xs font-mono text-[var(--m3-on-surface-variant)] truncate mt-0.5">
                {latestExport.filename}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--m3-on-surface-variant)] shrink-0">
              {formatBytes(latestExport.outputSizeBytes)} archive
            </span>
          </div>

          {/* Primary Save to Device + Share Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSaveExport(latestExport)}
              className="m3-focus min-h-[44px] px-4 py-2.5 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
            >
              <FolderDown size={16} aria-hidden="true" />
              <span>Save {latestExport.format.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={() => onShareExport(latestExport)}
              className="m3-focus min-h-[44px] px-4 py-2.5 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
            >
              <Share2 size={16} aria-hidden="true" />
              <span>Share {latestExport.format.toUpperCase()}</span>
            </button>
          </div>

          <p className="text-[11px] text-[var(--m3-on-surface-variant)]">
            {saveDirectoryName
              ? `Saving automatically to ${saveDirectoryName} · Change in Settings`
              : 'First save asks once for a permanent destination folder.'}
          </p>

          {/* SHA-256 Verification Row */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--m3-surface-container)]">
            <div className="min-w-0">
              <span className="block text-[11px] text-[var(--m3-on-surface-variant)]">
                SHA-256 fingerprint
              </span>
              <span
                data-testid="exported-sha256"
                className="block text-xs font-mono text-[var(--m3-on-surface)] truncate"
              >
                {latestExport.sha256}
              </span>
            </div>
            <button
              type="button"
              data-circle="true"
              onClick={handleCopyHash}
              aria-label="Copy SHA-256 checksum"
              className="m3-focus min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] shrink-0 cursor-pointer"
            >
              {copiedHash ? (
                <Check size={16} className="text-[var(--m3-primary)]" aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Local Transfer QR Code */}
          <div>
            <button
              type="button"
              onClick={() => setShowQr((prev) => !prev)}
              aria-expanded={showQr}
              className="m3-focus w-full flex items-center justify-between py-2 text-xs font-semibold text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <QrCode size={15} aria-hidden="true" />
                <span>Nearby device transfer code</span>
              </span>
              {showQr ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </button>

            {showQr && (
              <div className="mt-2 flex items-center gap-4 p-3 rounded-2xl bg-[var(--m3-surface-container)]">
                <QrCodeSvg
                  value={`parcel://apk/${latestExport.packageName}/${latestExport.versionCode}/${latestExport.sha256.slice(0, 12)}`}
                  label={`Transfer QR code for ${latestExport.filename}`}
                  size={96}
                />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-[var(--m3-on-surface)]">
                    Scan from another Android
                  </p>
                  <p className="text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed">
                    Carries package ID, version {latestExport.versionName}, and verified SHA-256 digest for quick sideload matching.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Archive Contents Disclosure */}
          <div>
            <button
              type="button"
              onClick={() => setShowContents((prev) => !prev)}
              aria-expanded={showContents}
              className="m3-focus w-full flex items-center justify-between py-2 text-xs font-semibold text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] cursor-pointer"
            >
              <span>Inspect archive contents ({latestExport.includedEntries.length} files)</span>
              {showContents ? (
                <ChevronUp size={16} aria-hidden="true" />
              ) : (
                <ChevronDown size={16} aria-hidden="true" />
              )}
            </button>

            {showContents && (
              <ul className="mt-1.5 space-y-1 px-3 py-2.5 rounded-xl bg-[var(--m3-surface-container)] font-mono text-[11px] text-[var(--m3-on-surface-variant)]">
                {latestExport.includedEntries.map((entry) => (
                  <li key={entry} className="truncate">
                    {entry}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
