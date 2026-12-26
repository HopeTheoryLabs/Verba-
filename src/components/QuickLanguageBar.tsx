import { ArrowLeftRight } from 'lucide-react';
import {
  languageLabel,
  QUICK_PAIR_SHORTCUTS,
  textAttributes,
  TRAVEL_LANGUAGES,
  type TravelLanguage,
} from '../utils/languages';

interface QuickLanguageBarProps {
  sourceLang: string;
  targetLang: string;
  langA: TravelLanguage;
  langB: TravelLanguage;
  needsSignIn: boolean;
  secondaryHint: string;
  onChangeSource: (code: string) => void;
  onChangeTarget: (code: string) => void;
  onSwap: () => void;
}

export function QuickLanguageBar({
  sourceLang,
  targetLang,
  langA,
  langB,
  needsSignIn,
  secondaryHint,
  onChangeSource,
  onChangeTarget,
  onSwap,
}: QuickLanguageBarProps) {
  return (
    <div className="flex w-full flex-col items-center gap-2 text-center">
      <div className="grid w-full max-w-md grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5">
        <label className="sr-only" htmlFor="quick-lang-a">
          Your language
        </label>
        <select
          id="quick-lang-a"
          data-testid="quick-lang-a"
          value={sourceLang}
          onChange={(e) => onChangeSource(e.target.value)}
          className="w-full min-w-0 text-ellipsis min-h-[48px] bg-white dark:bg-[#0f172a] hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
        >
          {TRAVEL_LANGUAGES.map((lang) => (
            <option
              key={lang.code}
              value={lang.code}
              className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
            >
              {languageLabel(lang)}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onSwap}
          aria-label={`Swap ${langA.name} and ${langB.name}`}
          className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#8f6814] dark:hover:text-[#d9ac48] hover:bg-white/70 dark:hover:bg-[#141f35]/80 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <label className="sr-only" htmlFor="quick-lang-b">
          Their language
        </label>
        <select
          id="quick-lang-b"
          data-testid="quick-lang-b"
          value={targetLang}
          onChange={(e) => onChangeTarget(e.target.value)}
          className="w-full min-w-0 text-ellipsis min-h-[48px] bg-white dark:bg-[#0f172a] hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
        >
          {TRAVEL_LANGUAGES.map((lang) => (
            <option
              key={lang.code}
              value={lang.code}
              className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
            >
              {languageLabel(lang)}
            </option>
          ))}
        </select>
      </div>

      {!needsSignIn && <p className="text-xs text-slate-600 dark:text-slate-400">{secondaryHint}</p>}
    </div>
  );
}

interface QuickPairShortcutsProps {
  langAName: string;
  targetLang: string;
  isActive: boolean;
  onSelectShortcut: (code: string) => void;
}

export function QuickPairShortcuts({
  langAName,
  targetLang,
  isActive,
  onSelectShortcut,
}: QuickPairShortcutsProps) {
  return (
    <div
      role="group"
      aria-label={`Quickly pair ${langAName} with another language`}
      data-testid="quick-language-shortcuts"
      className={`pt-2 w-full flex-col items-center gap-2 ${isActive ? 'hidden sm:flex' : 'flex'}`}
    >
      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
        Pair {langAName} with
      </span>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full max-w-md">
        {QUICK_PAIR_SHORTCUTS.map((shortcut) => {
          const isSelected = targetLang === shortcut.code;
          return (
            <button
              key={shortcut.code}
              type="button"
              data-testid={`quick-shortcut-${shortcut.code}`}
              aria-pressed={isSelected}
              onClick={() => onSelectShortcut(shortcut.code)}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-center flex flex-col items-center justify-center leading-tight transition-all cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633] ${
                isSelected
                  ? 'border-[#c59633] dark:border-[#d9ac48] bg-[#c59633]/12 dark:bg-[#d9ac48]/15 text-[#7c580f] dark:text-[#f2cc70] shadow-[0_0_20px_-6px_rgba(197,150,51,0.45)]'
                  : 'border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-[#0f172a]/80 hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 hover:bg-white dark:hover:bg-[#141f35] text-[#0b1220] dark:text-slate-200'
              }`}
            >
              <span className="text-xs font-semibold whitespace-nowrap">{shortcut.label}</span>
              <span
                {...textAttributes(shortcut.code)}
                className={`text-[11px] mt-0.5 whitespace-nowrap ${
                  isSelected
                    ? 'text-[#7c580f] dark:text-[#d9ac48]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {shortcut.nativeLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
