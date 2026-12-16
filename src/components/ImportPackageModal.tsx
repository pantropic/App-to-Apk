import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileArchive, Globe, Upload, X } from 'lucide-react';
import type { ZipEntryInfo } from '../types/apk';
import {
  computeSha256Hex,
  formatBytes,
  inspectZipArchive,
  sanitizeSegment,
} from '../utils/apkPackager';

interface ImportedArchiveResult {
  filename: string;
  appName: string;
  packageName: string;
  versionName: string;
  bytes: Uint8Array;
  sha256: string;
  entries: string[];
}

interface ImportPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: (result: ImportedArchiveResult) => void;
  onCreateWebAppApk: (input: {
    appName: string;
    packageName: string;
    versionName: string;
    startUrl: string;
  }) => Promise<void>;
}

export function ImportPackageModal({
  isOpen,
  onClose,
  onImportComplete,
  onCreateWebAppApk,
}: ImportPackageModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'file' | 'webapp'>('file');

  // File import state
  const [parsedFile, setParsedFile] = useState<{
    originalName: string;
    bytes: Uint8Array;
    sha256: string;
    entries: ZipEntryInfo[];
  } | null>(null);
  const [customOutputName, setCustomOutputName] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);

  // Web App wrapper form state
  const [webAppName, setWebAppName] = useState('');
  const [webPackageId, setWebPackageId] = useState('');
  const [webUrl, setWebUrl] = useState('');
  const [webVersion, setWebVersion] = useState('1.0.0');
  const [webError, setWebError] = useState<string | null>(null);
  const [submittingWeb, setSubmittingWeb] = useState(false);

  const handleClose = useCallback(() => {
    setParsedFile(null);
    setCustomOutputName('');
    setFileError(null);
    setWebError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      setFileError(null);
      setWebError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const entries = inspectZipArchive(bytes);
      if (entries.length === 0) {
        setFileError('Archive contains no readable entries.');
        return;
      }
      const sha256 = await computeSha256Hex(bytes);
      const baseName = file.name.replace(/\.(apk|apks|xapk|apkm|zip)$/i, '');
      setCustomOutputName(`${sanitizeSegment(baseName) || 'imported_app'}.apk`);
      setParsedFile({
        originalName: file.name,
        bytes,
        sha256,
        entries,
      });
    } catch (err) {
      setParsedFile(null);
      setFileError(
        err instanceof Error
          ? err.message
          : 'Unable to parse file. Please select a valid .apk, .apks, .xapk, or .zip archive.',
      );
    }
  };

  const handleConfirmFileImport = () => {
    if (!parsedFile) return;
    const trimmed = customOutputName.trim();
    if (!trimmed) {
      setFileError('Please enter a valid output filename.');
      return;
    }
    const finalName = trimmed.endsWith('.apk') || trimmed.endsWith('.apks')
      ? trimmed
      : `${trimmed}.apk`;
    const cleanTitle = finalName.replace(/\.(apk|apks)$/i, '').replace(/[_-]+/g, ' ');

    onImportComplete({
      filename: finalName,
      appName: cleanTitle,
      packageName: `local.import.${sanitizeSegment(cleanTitle).toLowerCase() || 'package'}`,
      versionName: '1.0',
      bytes: parsedFile.bytes,
      sha256: parsedFile.sha256,
      entries: parsedFile.entries.map((e) => e.name),
    });

    setParsedFile(null);
    setCustomOutputName('');
    setFileError(null);
    onClose();
  };

  const handleWebFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebError(null);

    const trimmedName = webAppName.trim();
    const trimmedPkg = webPackageId.trim();
    const trimmedUrl = webUrl.trim();
    const trimmedVer = webVersion.trim() || '1.0.0';

    if (!trimmedName) {
      setWebError('App name is required.');
      return;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(trimmedPkg)) {
      setWebError('Enter a valid Android package ID (e.g. com.example.myapp).');
      return;
    }
    let validHttpUrl = false;
    try {
      const parsedUrl = new URL(trimmedUrl);
      validHttpUrl =
        (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') &&
        Boolean(parsedUrl.hostname);
    } catch {
      validHttpUrl = false;
    }
    if (!validHttpUrl) {
      setWebError('Enter a valid URL starting with https:// or http://.');
      return;
    }

    setSubmittingWeb(true);
    try {
      await onCreateWebAppApk({
        appName: trimmedName,
        packageName: trimmedPkg,
        versionName: trimmedVer,
        startUrl: trimmedUrl,
      });
      setWebAppName('');
      setWebPackageId('');
      setWebUrl('');
      setWebVersion('1.0.0');
      onClose();
    } catch (err) {
      setWebError(
        err instanceof Error ? err.message : 'Unable to build Web App APK.',
      );
    } finally {
      setSubmittingWeb(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--m3-surface)] border border-[var(--m3-outline-variant)]/50 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="w-10 h-1 rounded-full bg-[var(--m3-outline-variant)] mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <h2
            id="import-modal-title"
            className="text-lg font-semibold text-[var(--m3-on-surface)]"
          >
            Package external app
          </h2>
          <button
            type="button"
            data-circle="true"
            onClick={handleClose}
            aria-label="Close package modal"
            className="m3-focus min-h-[44px] min-w-[44px] -mr-2 rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Mode Switch */}
        <div
          role="tablist"
          aria-label="Package source type"
          className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--m3-surface-high)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'file'}
            onClick={() => setMode('file')}
            className={`m3-focus min-h-[40px] rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'file'
                ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                : 'text-[var(--m3-on-surface-variant)]'
            }`}
          >
            <FileArchive size={15} aria-hidden="true" />
            <span>Import APK / APKS</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'webapp'}
            onClick={() => setMode('webapp')}
            className={`m3-focus min-h-[40px] rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'webapp'
                ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                : 'text-[var(--m3-on-surface-variant)]'
            }`}
          >
            <Globe size={15} aria-hidden="true" />
            <span>Web App to APK</span>
          </button>
        </div>

        {mode === 'file' ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="text-sm text-[var(--m3-on-surface-variant)] leading-relaxed">
              Select any local <span className="font-mono text-xs">.apk</span>,{' '}
              <span className="font-mono text-xs">.apks</span>,{' '}
              <span className="font-mono text-xs">.xapk</span>,{' '}
              <span className="font-mono text-xs">.apkm</span>, or{' '}
              <span className="font-mono text-xs">.zip</span> bundle to inspect its entries, verify SHA-256, and repackage it for sharing.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".apk,.apks,.xapk,.apkm,.zip"
              className="hidden"
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="m3-focus w-full py-8 px-4 rounded-2xl border border-dashed border-[var(--m3-outline)] bg-[var(--m3-surface-low)] hover:bg-[var(--m3-surface-container)] transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
            >
              <Upload size={24} className="text-[var(--m3-primary)]" aria-hidden="true" />
              <span className="text-sm font-semibold text-[var(--m3-on-surface)]">
                Choose archive from device
              </span>
              <span className="text-xs text-[var(--m3-on-surface-variant)]">
                Processed locally on your device — never uploaded
              </span>
            </button>

            {fileError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--m3-error-container)] text-[var(--m3-on-error-container)] text-xs font-medium"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{fileError}</span>
              </div>
            )}

            {parsedFile && (
              <div className="p-4 rounded-2xl bg-[var(--m3-surface-container)] flex flex-col gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--m3-primary)]">
                  <CheckCircle2 size={17} aria-hidden="true" />
                  <span className="truncate">{parsedFile.originalName}</span>
                </div>
                <div className="text-xs font-mono tabular-nums text-[var(--m3-on-surface-variant)] flex items-center gap-2 flex-wrap">
                  <span>{formatBytes(parsedFile.bytes.length)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{parsedFile.entries.length} entries</span>
                  <span aria-hidden="true">·</span>
                  <span>SHA-256 {parsedFile.sha256.slice(0, 12)}…</span>
                </div>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--m3-on-surface)]">
                  <span>Output filename</span>
                  <input
                    type="text"
                    value={customOutputName}
                    onChange={(e) => setCustomOutputName(e.target.value)}
                    className="m3-focus w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--m3-surface-card)] border border-[var(--m3-outline-variant)] font-mono text-xs text-[var(--m3-on-surface)]"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleConfirmFileImport}
                  className="m3-focus w-full min-h-[46px] rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm cursor-pointer hover:brightness-105"
                >
                  Save to Exports &amp; Ready to Share
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleWebFormSubmit} className="mt-5 flex flex-col gap-3.5" noValidate>
            <p className="text-sm text-[var(--m3-on-surface-variant)] leading-relaxed">
              Package a Progressive Web App or website link into a clean Android APK manifest wrapper for easy sharing.
            </p>

            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--m3-on-surface)]">
              <span>App name</span>
              <input
                type="text"
                required
                placeholder="Pocket Tracker"
                value={webAppName}
                onChange={(e) => setWebAppName(e.target.value)}
                className="m3-focus w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] text-sm text-[var(--m3-on-surface)]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--m3-on-surface)]">
              <span>Android package ID</span>
              <input
                type="text"
                required
                placeholder="app.example.tracker"
                value={webPackageId}
                onChange={(e) => setWebPackageId(e.target.value)}
                className="m3-focus w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] font-mono text-xs text-[var(--m3-on-surface)]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-medium text-[var(--m3-on-surface)]">
                <span>Start URL</span>
                <input
                  type="url"
                  required
                  placeholder="https://app.example.com"
                  value={webUrl}
                  onChange={(e) => setWebUrl(e.target.value)}
                  className="m3-focus w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] text-sm text-[var(--m3-on-surface)]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--m3-on-surface)]">
                <span>Version</span>
                <input
                  type="text"
                  value={webVersion}
                  onChange={(e) => setWebVersion(e.target.value)}
                  className="m3-focus w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)] font-mono text-xs text-[var(--m3-on-surface)]"
                />
              </label>
            </div>

            {webError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--m3-error-container)] text-[var(--m3-on-error-container)] text-xs font-medium"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{webError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingWeb}
              className="m3-focus mt-1 w-full min-h-[48px] rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm cursor-pointer hover:brightness-105 disabled:opacity-60"
            >
              {submittingWeb ? 'Packaging APK…' : 'Build Web App APK'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
