import { Check, ChevronRight, PackageCheck } from 'lucide-react';
import type { AndroidApp } from '../types/apk';
import { formatBytes } from '../utils/apkPackager';
import { AppIconGlyph } from './AppIconGlyph';

interface AppListRowProps {
  app: AndroidApp;
  isSelected: boolean;
  isBatchChecked: boolean;
  batchMode: boolean;
  hasExported: boolean;
  isConverting: boolean;
  onSelect: (app: AndroidApp) => void;
  onToggleBatch: (appId: string) => void;
  onQuickConvert: (app: AndroidApp) => void;
}

export function AppListRow({
  app,
  isSelected,
  isBatchChecked,
  batchMode,
  hasExported,
  isConverting,
  onSelect,
  onToggleBatch,
  onQuickConvert,
}: AppListRowProps) {
  return (
    <li
      className={`group flex items-center gap-3 px-3 sm:px-4 py-2.5 min-h-[72px] rounded-2xl transition-colors ${
        isSelected
          ? 'bg-[var(--m3-secondary-container)]/65'
          : 'hover:bg-[var(--m3-surface-container)]'
      }`}
    >
      {/* Optional Multi-select Checkbox */}
      {batchMode && (
        <button
          type="button"
          role="checkbox"
          aria-checked={isBatchChecked}
          aria-label={`Select ${app.name} for batch conversion`}
          onClick={() => onToggleBatch(app.id)}
          className={`m3-focus shrink-0 w-10 h-10 -ml-1 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--m3-surface-highest)]`}
        >
          <span
            className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
              isBatchChecked
                ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)] text-[var(--m3-on-primary)]'
                : 'border-[var(--m3-outline)] bg-transparent'
            }`}
          >
            {isBatchChecked && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </span>
        </button>
      )}

      {/* Primary Tap Area: Inspect App */}
      <button
        type="button"
        onClick={() => (batchMode ? onToggleBatch(app.id) : onSelect(app))}
        aria-label={`Inspect ${app.name}`}
        className="m3-focus flex-1 min-w-0 flex items-center gap-3.5 text-left py-1 rounded-xl cursor-pointer"
      >
        <AppIconGlyph
          glyph={app.glyph}
          accentBg={app.accentBg}
          accentFg={app.accentFg}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[15px] font-semibold text-[var(--m3-on-surface)] truncate">
              {app.name}
            </span>
            {hasExported && (
              <span
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--m3-primary)] shrink-0"
                title="APK exported in this session"
              >
                <PackageCheck size={14} aria-hidden="true" />
                <span className="sr-only">Exported</span>
              </span>
            )}
          </div>

          <p className="text-xs font-mono text-[var(--m3-on-surface-variant)] truncate mt-0.5">
            {app.packageName}
          </p>

          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-[var(--m3-on-surface-variant)] mt-0.5 font-mono tabular-nums">
            <span>v{app.versionName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(app.sizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">
              {app.isSplitApk ? `Split (${app.splitModules.length + 1} files)` : 'Universal APK'}
            </span>
            {app.category === 'system' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans">System</span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Direct Convert Button on Desktop / Disclosure on Mobile */}
      {!batchMode && (
        <div className="shrink-0 flex items-center gap-1">
          <button
            type="button"
            disabled={isConverting}
            onClick={() => onQuickConvert(app)}
            aria-label={`Convert ${app.name} to APK`}
            className="m3-focus hidden sm:inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold bg-[var(--m3-surface-high)] text-[var(--m3-on-surface)] hover:bg-[var(--m3-primary-container)] hover:text-[var(--m3-on-primary-container)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Convert
          </button>
          <button
            type="button"
            onClick={() => onSelect(app)}
            aria-label={`Open details for ${app.name}`}
            className="m3-focus sm:hidden min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  );
}
