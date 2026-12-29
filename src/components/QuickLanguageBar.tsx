import { ArrowLeftRight } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import {
  languageLabel,
  QUICK_PAIR_SHORTCUTS,
  textAttributes,
  TRAVEL_LANGUAGES,
  type TravelLanguage,
} from '../utils/languages';
import { LanguageFlag } from './OpenSourceMedia';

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
  const { t } = useUiLocale();

  return (
    <div className="w-full border-b border-[#D1CEC6] dark:border-[#2A2A27]">
      <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch divide-x divide-[#D1CEC6] dark:divide-[#2A2A27]">
        <div className="relative flex items-center min-w-0 px-3 sm:px-5 py-2.5 bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#EFECE6]/70 dark:hover:bg-[#1A1A18] transition-colors">
          <label className="sr-only" htmlFor="quick-lang-a">
            {t.speak.yourLanguage}
          </label>
          <span className="hidden sm:inline-block font-mono text-[10px] tracking-[0.08em] text-[#787670] dark:text-[#787670] me-2.5 shrink-0 select-none">
            CH A
          </span>
          <span className="pointer-events-none inline-flex items-center me-2 shrink-0">
            <LanguageFlag code={sourceLang} size="sm" />
          </span>
          <select
            id="quick-lang-a"
            data-testid="quick-lang-a"
            value={sourceLang}
            onChange={(e) => onChangeSource(e.target.value)}
            className="w-full min-w-0 text-ellipsis min-h-[40px] bg-transparent py-1 text-[13px] sm:text-sm font-display font-semibold text-[#111110] dark:text-[#F3F2EE] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE]"
              >
                {languageLabel(lang)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onSwap}
          aria-label={`Swap ${langA.name} and ${langB.name}`}
          className="min-h-[48px] min-w-[48px] sm:min-w-[56px] bg-[#EFECE6]/70 dark:bg-[#191917] text-[#595751] dark:text-[#A3A19A] hover:text-[#D9381E] dark:hover:text-[#F04E32] hover:bg-[#E5E2DB] dark:hover:bg-[#222220] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E]"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>

        <div className="relative flex items-center min-w-0 px-3 sm:px-5 py-2.5 bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#EFECE6]/70 dark:hover:bg-[#1A1A18] transition-colors">
          <label className="sr-only" htmlFor="quick-lang-b">
            {t.speak.theirLanguage}
          </label>
          <span className="hidden sm:inline-block font-mono text-[10px] tracking-[0.08em] text-[#787670] dark:text-[#787670] me-2.5 shrink-0 select-none">
            CH B
          </span>
          <span className="pointer-events-none inline-flex items-center me-2 shrink-0">
            <LanguageFlag code={targetLang} size="sm" />
          </span>
          <select
            id="quick-lang-b"
            data-testid="quick-lang-b"
            value={targetLang}
            onChange={(e) => onChangeTarget(e.target.value)}
            className="w-full min-w-0 text-ellipsis min-h-[40px] bg-transparent py-1 text-[13px] sm:text-sm font-display font-semibold text-[#111110] dark:text-[#F3F2EE] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE]"
              >
                {languageLabel(lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!needsSignIn && (
        <div className="px-4 sm:px-5 py-1.5 border-t border-[#D1CEC6]/70 dark:border-[#2A2A27]/80 bg-[#EFECE6]/55 dark:bg-[#111110] text-center">
          <p className="text-[11px] font-mono text-[#595751] dark:text-[#9A9891] truncate">
            {secondaryHint}
          </p>
        </div>
      )}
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
  const { t } = useUiLocale();

  return (
    <div
      role="group"
      aria-label={`${t.speak.instantPairWith} ${langAName}`}
      data-testid="quick-language-shortcuts"
      className={`pt-2 w-full flex-col items-center gap-2 ${isActive ? 'hidden sm:flex' : 'flex'}`}
    >
      <span className="text-[11px] font-mono text-[#595751] dark:text-[#9A9891]">
        {t.speak.instantPairWith} {langAName}
      </span>
      <div className="grid grid-cols-2 sm:grid-cols-4 w-full max-w-xl rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] divide-y sm:divide-y-0 sm:divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] overflow-hidden bg-[#FAFAF7] dark:bg-[#141413]">
        {QUICK_PAIR_SHORTCUTS.map((shortcut) => {
          const isSelected = targetLang === shortcut.code;
          return (
            <button
              key={shortcut.code}
              type="button"
              data-testid={`quick-shortcut-${shortcut.code}`}
              aria-pressed={isSelected}
              onClick={() => onSelectShortcut(shortcut.code)}
              className={`relative min-h-[50px] px-3 py-2 text-left flex items-center justify-center gap-2.5 leading-tight transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E] ${
                isSelected
                  ? 'bg-[#EFECE6] dark:bg-[#1E1E1B] text-[#111110] dark:text-[#F3F2EE]'
                  : 'bg-transparent hover:bg-[#EFECE6]/60 dark:hover:bg-[#1A1A18] text-[#111110] dark:text-[#D5D3CB]'
              }`}
            >
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 right-0 h-[2px] bg-[#D9381E] dark:bg-[#F04E32]"
                />
              )}
              <LanguageFlag code={shortcut.code} size="sm" />
              <span className="flex flex-col min-w-0">
                <span className="text-xs font-semibold whitespace-nowrap">{shortcut.label}</span>
                <span
                  {...textAttributes(shortcut.code)}
                  className={`text-[11px] mt-0.5 whitespace-nowrap ${
                    isSelected
                      ? 'text-[#D9381E] dark:text-[#F04E32] font-medium'
                      : 'text-[#595751] dark:text-[#9A9891]'
                  }`}
                >
                  {shortcut.nativeLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
