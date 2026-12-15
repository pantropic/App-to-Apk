import { Check, Code2, Download, Moon, Sun } from 'lucide-react';
import type { AppSettings, FilenamePattern, ThemeSeed } from '../types/apk';
import { formatApkFilename } from '../utils/apkPackager';
import { M3Switch } from './M3Switch';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onDownloadAndroidSource: () => void;
}

const THEME_SEEDS: {
  id: ThemeSeed;
  label: string;
  swatch: string;
  container: string;
}[] = [
  { id: 'sage', label: 'Sage', swatch: '#266A41', container: '#AEF2BE' },
  { id: 'ocean', label: 'Ocean', swatch: '#1A5F8C', container: '#CDE5FF' },
  { id: 'slate', label: 'Slate', swatch: '#455992', container: '#D9E2FF' },
  { id: 'clay', label: 'Clay', swatch: '#8B4A2B', container: '#FFDBCC' },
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

export function SettingsView({
  settings,
  onUpdateSettings,
  onDownloadAndroidSource,
}: SettingsViewProps) {
  return (
    <section className="max-w-4xl mx-auto w-full flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--m3-on-surface)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--m3-on-surface-variant)] mt-1">
          Customize Material You appearance, APK output conventions, and native Android project export.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Material You Dynamic Color & Theme */}
        <div className="rounded-3xl bg-[var(--m3-surface-low)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              Material You Theme
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
              Choose tonal color seed and light or dark surface contrast.
            </p>
          </div>

          {/* Appearance Segmented Toggle */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--m3-on-surface)]">
              Appearance
            </span>
            <div
              role="group"
              aria-label="Theme mode"
              className="inline-flex rounded-full p-1 bg-[var(--m3-surface-high)]"
            >
              <button
                type="button"
                aria-pressed={settings.themeMode === 'light'}
                onClick={() =>
                  onUpdateSettings({ ...settings, themeMode: 'light' })
                }
                className={`m3-focus min-h-[38px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  settings.themeMode === 'light'
                    ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                    : 'text-[var(--m3-on-surface-variant)]'
                }`}
              >
                <Sun size={14} aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                aria-pressed={settings.themeMode === 'dark'}
                onClick={() =>
                  onUpdateSettings({ ...settings, themeMode: 'dark' })
                }
                className={`m3-focus min-h-[38px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  settings.themeMode === 'dark'
                    ? 'bg-[var(--m3-surface-card)] text-[var(--m3-on-surface)] shadow-xs'
                    : 'text-[var(--m3-on-surface-variant)]'
                }`}
              >
                <Moon size={14} aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* Seed Swatches — spacious 2x2 grid so labels never clip */}
          <div>
            <span className="block text-sm font-medium text-[var(--m3-on-surface)] mb-2.5">
              Tonal palette
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_SEEDS.map((seed) => {
                const active = settings.themeSeed === seed.id;
                return (
                  <button
                    key={seed.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdateSettings({ ...settings, themeSeed: seed.id })
                    }
                    className={`m3-focus min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--m3-primary)] bg-[var(--m3-secondary-container)]/60'
                        : 'border-[var(--m3-outline-variant)]/50 bg-[var(--m3-surface-container)] hover:bg-[var(--m3-surface-high)]'
                    }`}
                  >
                    <span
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
              Applied automatically to single and batch exports.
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

      {/* Native Lightweight Android Studio Project Export */}
      <div className="rounded-3xl bg-[var(--m3-surface-container)] border border-[var(--m3-outline-variant)]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
            <Code2 size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
              Native Android Material 3 Source
            </h2>
            <p className="text-xs text-[var(--m3-on-surface-variant)] mt-1 leading-relaxed max-w-xl">
              Download the lightweight Jetpack Compose Kotlin project using Android{' '}
              <span className="font-mono">PackageManager</span>,{' '}
              <span className="font-mono">FileProvider</span>, and{' '}
              <span className="font-mono">Intent.ACTION_SEND</span> to build a standalone sideloadable APK in Android Studio.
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
