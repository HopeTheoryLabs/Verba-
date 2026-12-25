import { Languages, LogIn, LogOut, Mic, Moon, Sun, WifiOff } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ThemeMode } from '../utils/theme';
import { HtlMonogram } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab = 'speak' | 'interpret' | 'offline';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  downloadedCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Languages }[] = [
  { id: 'speak', label: 'Speak', icon: Mic },
  { id: 'interpret', label: 'Interpret', icon: Languages },
  { id: 'offline', label: 'Offline Packs', icon: WifiOff },
];

export function TopBar({
  activeTab,
  onSelectTab,
  downloadedCount,
  theme,
  onToggleTheme,
  user,
  authReady,
  signingIn,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const isDark = theme === 'dark';
  const userInitial = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 bg-[#0b1220]/95 backdrop-blur-md border-b border-slate-800/90 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 sm:gap-6">
        <a
          href="#speak"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('speak');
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
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c59633] rounded inline-flex items-center gap-1.5 cursor-pointer ${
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
          {authReady && (
            user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${user.email || user.displayName || 'Google user'} — Sign out`}
                aria-label="Sign out"
                data-testid="auth-signout-btn"
                className="min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-700/90 bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
              >
                <span className="w-5 h-5 rounded-full bg-[#c59633]/25 border border-[#d9ac48]/60 text-[#f2cc70] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                data-testid="auth-signin-btn"
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#c59633] hover:bg-[#d9ac48] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'Signing in…' : 'Sign in'}</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            data-testid="theme-toggle-btn"
            className="min-h-[44px] min-w-[44px] sm:px-3 py-2 rounded-xl border border-slate-700/90 bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#d9ac48]" />
            ) : (
              <Moon className="w-4 h-4 text-[#d9ac48]" />
            )}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>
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
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0b1220]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)] transition-colors"
    >
      <div className="grid grid-cols-3 h-14">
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
                isActive
                  ? 'text-[#8f6814] dark:text-[#d9ac48]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0b1220] dark:hover:text-white'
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
