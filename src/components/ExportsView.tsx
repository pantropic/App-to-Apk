import { useState } from 'react';
import {
  Archive,
  Copy,
  FolderDown,
  Package,
  QrCode,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ExportedApk } from '../types/apk';
import { formatBytes } from '../utils/apkPackager';
import { AppIconGlyph } from './AppIconGlyph';
import { QrCodeSvg } from './QrCodeSvg';

interface ExportsViewProps {
  exportsList: ExportedApk[];
  onSave: (item: ExportedApk) => void;
  onShare: (item: ExportedApk) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onCopyText: (text: string, message: string) => void;
  onGoToApps: () => void;
}

export function ExportsView({
  exportsList,
  onSave,
  onShare,
  onDelete,
  onClearAll,
  onCopyText,
  onGoToApps,
}: ExportsViewProps) {
  const [expandedQrId, setExpandedQrId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const totalBytes = exportsList.reduce((acc, item) => acc + item.outputSizeBytes, 0);

  if (exportsList.length === 0) {
    return (
      <section className="max-w-3xl mx-auto py-14 px-4 text-center flex flex-col items-center">
        <div className="w-16 h-16 rounded-3xl bg-[var(--m3-surface-container)] text-[var(--m3-on-surface-variant)] flex items-center justify-center mb-4">
          <Archive size={28} aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-[var(--m3-on-surface)]">
          No exported APKs yet
        </h2>
        <p className="text-sm text-[var(--m3-on-surface-variant)] mt-2 max-w-sm leading-relaxed">
          Convert any app from the Apps list or import a local package file. Your ready-to-share APKs and checksums will appear here.
        </p>
        <button
          type="button"
          onClick={onGoToApps}
          className="m3-focus mt-6 min-h-[46px] px-6 py-2.5 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer hover:brightness-105"
        >
          <Package size={17} aria-hidden="true" />
          <span>Browse installed apps</span>
        </button>
      </section>
    );
  }

  return (
    <section className="max-w-5xl mx-auto w-full flex flex-col gap-5">
      {/* Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--m3-on-surface)]">
            Exported APKs
          </h1>
          <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 font-mono tabular-nums">
            {exportsList.length} {exportsList.length === 1 ? 'package' : 'packages'} ·{' '}
            {formatBytes(totalBytes)} archived locally
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirmClear ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="m3-focus min-h-[40px] px-4 rounded-full bg-[var(--m3-error-container)] text-[var(--m3-on-error-container)] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Confirm clear all
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="m3-focus min-h-[40px] px-3.5 rounded-full bg-[var(--m3-surface-high)] text-[var(--m3-on-surface)] text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="m3-focus min-h-[40px] px-4 rounded-full bg-[var(--m3-surface-high)] text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Clear history
            </button>
          )}
        </div>
      </div>

      {/* Exports List */}
      <ul
        data-testid="exports-list"
        className="flex flex-col gap-3"
      >
        {exportsList.map((item) => {
          const isQrOpen = expandedQrId === item.id;
          return (
            <li
              key={item.id}
              className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-4 sm:p-5 flex flex-col gap-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <AppIconGlyph
                    glyph={item.glyph}
                    accentBg={item.accentBg}
                    accentFg={item.accentFg}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)] truncate">
                      {item.filename}
                    </h3>
                    <p className="text-xs font-mono text-[var(--m3-on-surface-variant)] truncate mt-0.5">
                      {item.packageName}
                    </p>
                    <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-[var(--m3-on-surface-variant)] mt-1 font-mono tabular-nums">
                      <span>v{item.versionName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(item.outputSizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>SHA-256 {item.sha256.slice(0, 10)}…</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSave(item)}
                    aria-label={`Save ${item.filename}`}
                    className="m3-focus min-h-[42px] px-4 rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
                  >
                    <FolderDown size={15} aria-hidden="true" />
                    <span>Save</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onShare(item)}
                    aria-label={`Share ${item.filename}`}
                    className="m3-focus min-h-[42px] px-4 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
                  >
                    <Share2 size={15} aria-hidden="true" />
                    <span>Share</span>
                  </button>

                  <button
                    type="button"
                    data-circle="true"
                    onClick={() =>
                      setExpandedQrId((cur) => (cur === item.id ? null : item.id))
                    }
                    aria-label={`Toggle QR transfer code for ${item.filename}`}
                    aria-expanded={isQrOpen}
                    className="m3-focus min-h-[42px] min-w-[42px] rounded-full bg-[var(--m3-surface-high)] text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] flex items-center justify-center cursor-pointer"
                  >
                    <QrCode size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    data-circle="true"
                    onClick={() =>
                      onCopyText(item.sha256, `Copied SHA-256 for ${item.appName}`)
                    }
                    aria-label={`Copy SHA-256 checksum for ${item.filename}`}
                    className="m3-focus min-h-[42px] min-w-[42px] rounded-full bg-[var(--m3-surface-high)] text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] flex items-center justify-center cursor-pointer"
                  >
                    <Copy size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    data-circle="true"
                    onClick={() => onDelete(item.id)}
                    aria-label={`Delete ${item.filename}`}
                    className="m3-focus min-h-[42px] min-w-[42px] rounded-full text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-error-container)] hover:text-[var(--m3-on-error-container)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {isQrOpen && (
                <div className="pt-3 border-t border-[var(--m3-outline-variant)]/40 flex items-center gap-4">
                  <QrCodeSvg
                    value={`parcel://apk/${item.packageName}/${item.versionCode}/${item.sha256.slice(0, 12)}`}
                    label={`QR transfer code for ${item.filename}`}
                    size={92}
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[var(--m3-on-surface)]">
                      Full SHA-256 digest
                    </p>
                    <p className="font-mono text-[11px] text-[var(--m3-on-surface-variant)] break-all mt-1">
                      {item.sha256}
                    </p>
                    <p className="text-[var(--m3-on-surface-variant)] mt-1.5">
                      {item.includedEntries.length} packaged entries verified inside archive.
                    </p>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
