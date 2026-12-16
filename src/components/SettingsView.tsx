import {
  Check,
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import type {
  AppSettings,
  FilenamePattern,
  ThemeMode,
  ThemeSeed,
} from '../types/apk';
import { formatApkFilename } from '../utils/apkPackager';
import { M3Switch } from './M3Switch';
import { ParcelLogo } from './ParcelLogo';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onChangeSaveDirectory: () => void;
  onResetSaveDirectory: () => void;
  onDownloadAndroidSource: () => void;
}

const THEME_MODES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

const THEME_SEEDS: {
  id: ThemeSeed;
  label: string;
  swatch: string;
}[] = [
  { id: 'sage', label: 'Sage', swatch: '#266A41' },
  { id: 'ocean', label: 'Ocean', swatch: '#1A5F8C' },
  { id: 'slate', label: 'Slate', swatch: '#455992' },
  { id: 'clay', label: 'Clay', swatch: '#8B4A2B' },
];

const NAMING_OPTIONS: {
  id: FilenamePattern;
  label: string;
  description: string;
}[] = [
  {
    id: 'name_version',
    label: 'App Name + Version',
    description: 'Clean and human-readable for direct sharing',
  },
  {
    id: 'package_versionCode',
    label: 'Package ID + Version Code',
    description: 'Precise build identifier for sideload archives',
  },
  {
    id: 'name_only',
    label: 'App Name Only',
    description: 'Shortest filename when sharing single versions',
  },
];

const SAMPLE_APP = {
  name: 'Signal',
  packageName: 'org.thoughtcrime.securesms',
  versionName: '7.28.4',
  versionCode: 151402,
};

export const GITHUB_REPO_URL = 'https://github.com/pantropic/App-to-Apk';

export function SettingsView({
  settings,
  onUpdateSettings,
  onChangeSaveDirectory,
  onResetSaveDirectory,
  onDownloadAndroidSource,
}: SettingsViewProps) {
  return (
    <section className="max-w-4xl mx-auto w-full flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--m3-on-surface)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1">
          Configure permanent APK save folder, Material Design &amp; system colors, and packaging defaults.
        </p>
      </div>

      {/* Permanent Save Directory Card */}
      <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
            <FolderOpen size={21} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              APK Save Directory
            </h2>
            <p
              data-testid="settings-save-dir"
              className="text-xs font-mono text-[var(--m3-primary)] mt-1 break-all"
            >
              {settings.saveDirectoryName ?? 'Not selected (asks once on first save)'}
            </p>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed">
              Every APK you save goes straight into this single folder without asking again.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {settings.saveDirectoryName && (
            <button
              type="button"
              onClick={onResetSaveDirectory}
              aria-label="Reset saved folder"
              className="m3-focus min-h-[42px] px-3.5 rounded-full bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)] text-xs font-semibold text-[var(--m3-on-surface-variant)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={onChangeSaveDirectory}
            className="m3-focus min-h-[44px] px-4 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <FolderOpen size={15} aria-hidden="true" />
            <span>{settings.saveDirectoryName ? 'Change folder' : 'Choose folder'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Material Design, Light/Dark & Match System Colors */}
        <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              Appearance &amp; Material Design
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
              Switch Light/Dark mode, latest Material 3 styling, and system color matching.
            </p>
          </div>

          {/* Light / Dark / System Mode Segmented Toggle */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--m3-on-surface)]">
              Theme mode
            </span>
            <div
              role="group"
              aria-label="Theme mode"
              className="grid grid-cols-3 rounded-full p-1 bg-[var(--m3-surface-high)] gap-1"
            >
              {THEME_MODES.map((mode) => {
                const Icon = mode.icon;
                const active = settings.themeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdateSettings({ ...settings, themeMode: mode.id })
                    }
                    className={`m3-focus min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                        : 'text-[var(--m3-on-surface-variant)]'
                    }`}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Latest Material Design & Match System Colors Toggles */}
          <div className="divide-y divide-[var(--m3-outline-variant)]/35">
            <M3Switch
              id="setting-latest-m3"
              checked={settings.useMaterial3}
              onChange={(val) =>
                onUpdateSettings({ ...settings, useMaterial3: val })
              }
              label="Latest Material Design (M3)"
              description="Use Material 3 expressive tonal surfaces and rounded shapes."
            />

            <M3Switch
              id="setting-match-system-colors"
              checked={settings.matchSystemColors}
              onChange={(val) =>
                onUpdateSettings({ ...settings, matchSystemColors: val })
              }
              label="Match system colors"
              description="Sync accent and tonal palette with your device's system colors."
            />
          </div>

          {/* Seed Swatches — 2x2 grid */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-medium text-[var(--m3-on-surface)]">
                Custom tonal palette
              </span>
              {settings.matchSystemColors && (
                <span className="text-[11px] text-[var(--m3-primary)] font-medium">
                  System active
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_SEEDS.map((seed) => {
                const active =
                  !settings.matchSystemColors && settings.themeSeed === seed.id;
                return (
                  <button
                    key={seed.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        matchSystemColors: false,
                        themeSeed: seed.id,
                      })
                    }
                    className={`m3-focus min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--m3-primary)] bg-[var(--m3-secondary-container)]/60'
                        : 'border-[var(--m3-outline-variant)]/50 bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)]'
                    }`}
                  >
                    <span
                      data-circle="true"
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: seed.swatch }}
                      aria-hidden="true"
                    >
                      {active && <Check size={14} color="#ffffff" strokeWidth={3} />}
                    </span>
                    <span className="text-sm font-semibold text-[var(--m3-on-surface)] whitespace-nowrap">
                      {seed.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Naming Convention */}
        <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              APK Filename Pattern
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
              Applied automatically to single, saved, and batch exports.
            </p>
          </div>

          <div className="flex flex-col gap-2" role="radiogroup" aria-label="APK filename pattern">
            {NAMING_OPTIONS.map((opt) => {
              const selected = settings.filenamePattern === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    onUpdateSettings({ ...settings, filenamePattern: opt.id })
                  }
                  className={`m3-focus text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--m3-primary)] bg-[var(--m3-secondary-container)]/55'
                      : 'border-[var(--m3-outline-variant)]/45 bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--m3-on-surface)] whitespace-nowrap">
                      {opt.label}
                    </span>
                    {selected && (
                      <Check size={16} className="text-[var(--m3-primary)] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-[var(--m3-primary)] truncate mt-1">
                    {formatApkFilename(SAMPLE_APP, opt.id, 'apk')}
                  </p>
                  <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Default Packaging Rules */}
      <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
          Default Packaging Behavior
        </h2>
        <div className="mt-2 divide-y divide-[var(--m3-outline-variant)]/35">
          <M3Switch
            id="setting-include-splits"
            checked={settings.defaultIncludeSplits}
            onChange={(val) =>
              onUpdateSettings({ ...settings, defaultIncludeSplits: val })
            }
            label="Include split APK configurations by default"
            description="Automatically bundle ABI and screen-density splits for Play Store apps."
          />

          <M3Switch
            id="setting-preserve-signature"
            checked={settings.defaultSignArchive}
            onChange={(val) =>
              onUpdateSettings({ ...settings, defaultSignArchive: val })
            }
            label="Preserve original APK signature metadata"
            description="Maintains verification compatibility when reinstalling updates."
          />

          <M3Switch
            id="setting-strip-debug"
            checked={settings.defaultStripDebug}
            onChange={(val) =>
              onUpdateSettings({ ...settings, defaultStripDebug: val })
            }
            label="Strip debug metadata for lighter transfers"
            description="Excludes non-essential debug entries when packaging exports."
          />
        </div>
      </div>

      {/* Direct GitHub Repository Link & About Parcel v3 */}
      <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <ParcelLogo size={44} className="shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              Parcel · v3 · by AK
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5 leading-relaxed">
              Source code, Android APK releases, and issue tracker on GitHub.
            </p>
            <p className="text-xs font-mono text-[var(--m3-primary)] truncate mt-1">
              {GITHUB_REPO_URL}
            </p>
          </div>
        </div>

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="m3-focus min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
        >
          <span>Visit GitHub Repository</span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </div>

      {/* Native Lightweight Android Studio Project Export */}
      <div className="rounded-3xl bg-[var(--m3-surface-container)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
            <Code2 size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              Native Android Material 3 Source (v3)
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed max-w-xl">
              Download the lightweight Jetpack Compose Kotlin project using{' '}
              <span className="font-mono">PackageManager</span>,{' '}
              <span className="font-mono">OpenDocumentTree</span> permanent save directory,{' '}
              <span className="font-mono">FileProvider</span>, and{' '}
              <span className="font-mono">Intent.ACTION_SEND</span>.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDownloadAndroidSource}
          className="m3-focus min-h-[46px] px-5 py-2.5 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download size={16} aria-hidden="true" />
          <span>Export Android Project</span>
        </button>
      </div>
    </section>
  );
}
