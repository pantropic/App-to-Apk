import { Archive, Moon, Package, Settings, Sun, Upload } from 'lucide-react';
import type { ActiveTab } from '../types/apk';

interface NavigationChromeProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  exportsCount: number;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenImport: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Package }[] = [
  { id: 'apps', label: 'Apps', icon: Package },
  { id: 'exports', label: 'Exports', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function DesktopNavigationRail({
  activeTab,
  onSelectTab,
  exportsCount,
  themeMode,
  onToggleTheme,
  onOpenImport,
}: NavigationChromeProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className="hidden lg:flex flex-col items-center justify-between w-24 shrink-0 py-5 bg-[var(--m3-surface-low)] border-r border-[var(--m3-outline-variant)]/50 sticky top-0 h-screen"
    >
      <div className="flex flex-col items-center gap-6 w-full">
        {/* Compact Brand Emblem */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="w-11 h-11 rounded-2xl bg-[var(--m3-primary)] text-[var(--m3-on-primary)] flex items-center justify-center shadow-xs">
            <Package size={22} strokeWidth={2.2} aria-hidden="true" />
          </div>
          <span className="text-xs font-semibold tracking-tight text-[var(--m3-on-surface)]">
            Parcel
          </span>
        </div>

        {/* Material 3 FAB for importing local APK/APKS files */}
        <button
          type="button"
          onClick={onOpenImport}
          aria-label="Import APK or bundle file"
          title="Import local APK or APKS file"
          className="m3-focus w-14 h-14 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shadow-sm hover:brightness-95 active:scale-95 transition-transform cursor-pointer"
        >
          <Upload size={22} strokeWidth={2} aria-hidden="true" />
        </button>

        {/* M3 Rail Destinations */}
        <nav className="flex flex-col items-center gap-3 w-full px-2" aria-label="Main sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="m3-focus group flex flex-col items-center gap-1 w-full py-1 cursor-pointer"
              >
                <span
                  className={`relative w-14 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)]'
                      : 'text-[var(--m3-on-surface-variant)] group-hover:bg-[var(--m3-surface-high)]'
                  }`}
                >
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} aria-hidden="true" />
                  {item.id === 'exports' && exportsCount > 0 && (
                    <span
                      data-testid="rail-exports-count"
                      className="absolute -top-1 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] text-[10px] font-semibold leading-[18px] text-center font-mono tabular-nums"
                    >
                      {exportsCount > 99 ? '99+' : exportsCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-xs whitespace-nowrap ${
                    isActive
                      ? 'font-semibold text-[var(--m3-on-surface)]'
                      : 'font-medium text-[var(--m3-on-surface-variant)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Theme Switch */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={themeMode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="m3-focus min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] transition-colors cursor-pointer"
      >
        {themeMode === 'dark' ? (
          <Sun size={20} aria-hidden="true" />
        ) : (
          <Moon size={20} aria-hidden="true" />
        )}
      </button>
    </aside>
  );
}

export function MobileBottomBar({
  activeTab,
  onSelectTab,
  exportsCount,
}: Pick<NavigationChromeProps, 'activeTab' | 'onSelectTab' | 'exportsCount'>) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[var(--m3-surface-low)]/95 backdrop-blur-md border-t border-[var(--m3-outline-variant)]/50 grid grid-cols-3 items-center px-2"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className="m3-focus flex flex-col items-center justify-center min-h-[48px] gap-0.5 cursor-pointer"
          >
            <span
              className={`relative w-16 h-7 rounded-full flex items-center justify-center transition-colors ${
                isActive
                  ? 'bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)]'
                  : 'text-[var(--m3-on-surface-variant)]'
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} aria-hidden="true" />
              {item.id === 'exports' && exportsCount > 0 && (
                <span className="absolute -top-1 right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] text-[10px] font-semibold leading-[16px] text-center font-mono tabular-nums">
                  {exportsCount > 99 ? '99+' : exportsCount}
                </span>
              )}
            </span>
            <span
              className={`text-[11px] tracking-tight whitespace-nowrap ${
                isActive
                  ? 'font-semibold text-[var(--m3-on-surface)]'
                  : 'font-medium text-[var(--m3-on-surface-variant)]'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
