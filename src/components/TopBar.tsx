import { Languages, LogIn, LogOut, Mic, Moon, Sun, WifiOff } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { UsageBalance } from '../lib/apiClient';
import type { ThemeMode } from '../utils/theme';
import { HtlMonogram } from './BrandMark';
import { AudioDiagnosticMonitor } from './AudioDiagnosticMonitor';
import { LocaleSelector } from './LocaleSelector';
import { PWAInstallButton } from './PWAInstallButton';
import { UsageBalanceBadge } from './UsageBalanceBadge';

export type AppTab = 'speak' | 'interpret' | 'offline';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onPrefetchTab?: (tab: AppTab) => void;
  downloadedCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  usageBalance?: UsageBalance | null;
  usageRefreshing?: boolean;
  onRefreshUsage?: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onPrefetchTab,
  downloadedCount,
  theme,
  onToggleTheme,
  user,
  authReady,
  signingIn,
  onSignIn,
  onSignOut,
  usageBalance = null,
  usageRefreshing = false,
  onRefreshUsage,
}: TopBarProps) {
  const { t } = useUiLocale();
  const isDark = theme === 'dark';
  const userInitial = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();
  const navItems: { id: AppTab; label: string; icon: typeof Languages }[] = [
    { id: 'speak', label: t.nav.speak, icon: Mic },
    { id: 'interpret', label: t.nav.interpret, icon: Languages },
    { id: 'offline', label: t.nav.offline, icon: WifiOff },
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#FAFAF7]/96 dark:bg-[#111110]/96 backdrop-blur-md border-b border-[#D1CEC6] dark:border-[#2A2A27] text-[#111110] dark:text-[#F3F2EE] transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-[60px] flex items-center justify-between gap-3 sm:gap-5">
        <a
          href="#speak"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('speak');
          }}
          aria-label="Verba by Hope Theory Labs — Home"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9381E] group"
        >
          <span className="dark:hidden inline-flex">
            <HtlMonogram size={22} variant="dark" />
          </span>
          <span className="hidden dark:inline-flex">
            <HtlMonogram size={22} variant="light" />
          </span>
          <span className="font-display text-[17px] font-bold tracking-[-0.03em] text-[#111110] dark:text-[#F3F2EE]">
            Verba
          </span>
        </a>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8 h-full">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                onMouseEnter={() => onPrefetchTab?.(item.id)}
                onFocus={() => onPrefetchTab?.(item.id)}
                className={`relative h-full px-0.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#D9381E] inline-flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'text-[#111110] dark:text-[#F3F2EE] font-semibold'
                    : 'text-[#595751] dark:text-[#9A9891] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'offline' && downloadedCount > 0 && (
                  <span className="font-mono text-[11px] text-[#D9381E] dark:text-[#F04E32]">
                    {downloadedCount}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#D9381E] dark:bg-[#F04E32]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <AudioDiagnosticMonitor variant="desktop" />
          <div className="inline-flex items-center rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] bg-[#EFECE6]/70 dark:bg-[#191917]">
            <LocaleSelector />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-pressed={isDark}
              aria-label={isDark ? t.nav.switchToLight : t.nav.switchToDark}
              data-testid="theme-toggle-btn"
              className="min-h-[38px] min-w-[38px] sm:px-2.5 py-1.5 text-xs font-medium text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E]"
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-[#F04E32]" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#111110]" />
              )}
              <span className="hidden sm:inline">{isDark ? t.nav.light : t.nav.dark}</span>
            </button>
          </div>

          {authReady && user && usageBalance && (
            <UsageBalanceBadge
              balance={usageBalance}
              refreshing={usageRefreshing}
              onRefresh={() => onRefreshUsage?.()}
            />
          )}

          {authReady && (
            user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Signed in as ${user.email || user.displayName || 'Google user'} — ${t.nav.signOut}`}
                aria-label={`${user.displayName?.split(' ')[0] || t.nav.account} — ${t.nav.signOut}`}
                data-testid="auth-signout-btn"
                className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] text-[#111110] dark:text-[#F3F2EE] text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
              >
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] text-[11px] font-mono font-bold inline-flex items-center justify-center shrink-0"
                >
                  {userInitial}
                </span>
                <span className="hidden sm:inline max-w-[100px] truncate">
                  {user.displayName?.split(' ')[0] || t.nav.account}
                </span>
                <LogOut aria-hidden="true" className="w-3.5 h-3.5 text-[#595751] dark:text-[#A3A19A]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                data-testid="auth-signin-btn"
                className="min-h-[38px] px-3.5 py-1.5 rounded-[2px] bg-[#111110] hover:bg-[#262624] dark:bg-[#F3F2EE] dark:hover:bg-[#E0DED7] text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? t.nav.signingIn : t.nav.signIn}</span>
              </button>
            )
          )}

          <PWAInstallButton variant="header" />
        </div>
      </div>
      <div className="lg:hidden">
        <AudioDiagnosticMonitor variant="mobile-strip" />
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
  const { t } = useUiLocale();
  const navItems: { id: AppTab; label: string; icon: typeof Languages }[] = [
    { id: 'speak', label: t.nav.speak, icon: Mic },
    { id: 'interpret', label: t.nav.interpret, icon: Languages },
    { id: 'offline', label: t.nav.offline, icon: WifiOff },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAFAF7]/96 dark:bg-[#111110]/96 backdrop-blur-md border-t border-[#D1CEC6] dark:border-[#2A2A27] pb-[env(safe-area-inset-bottom)] transition-colors"
    >
      <div className="grid grid-cols-3 h-14 divide-x divide-[#D1CEC6]/60 dark:divide-[#2A2A27]/60">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#D9381E] ${
                isActive
                  ? 'text-[#D9381E] dark:text-[#F04E32] bg-[#EFECE6]/60 dark:bg-[#191917]'
                  : 'text-[#595751] dark:text-[#9A9891] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 right-0 h-[2px] bg-[#D9381E] dark:bg-[#F04E32]"
                />
              )}
              <Icon className="w-4 h-4" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
