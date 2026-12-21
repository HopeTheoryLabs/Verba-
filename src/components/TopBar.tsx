import { Languages, WifiOff } from 'lucide-react';
import { HtlMonogram } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab = 'interpret' | 'offline';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  downloadedCount: number;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Languages }[] = [
  { id: 'interpret', label: 'Interpret', icon: Languages },
  { id: 'offline', label: 'Offline Packs', icon: WifiOff },
];

export function TopBar({ activeTab, onSelectTab, downloadedCount }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#0b1220]/95 backdrop-blur-md border-b border-slate-800/90 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-6">
        <a
          href="#interpret"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('interpret');
          }}
          aria-label="Verba by Hope Theory Labs — Home"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c59633] rounded"
        >
          <HtlMonogram size={24} variant="light" />
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            Verba
          </span>
        </a>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c59633] rounded inline-flex items-center gap-1.5 ${
                  isActive ? 'text-white font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'offline' && downloadedCount > 0 && (
                  <span className="font-mono text-[11px] text-[#d9ac48]">
                    ({downloadedCount})
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[15px] h-0.5 bg-[#c59633]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" />
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
}: {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 h-14"
    >
      <div className="grid grid-cols-2 h-full">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#c59633] ${
                isActive ? 'text-[#8f6814]' : 'text-slate-500 hover:text-[#0b1220]'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
