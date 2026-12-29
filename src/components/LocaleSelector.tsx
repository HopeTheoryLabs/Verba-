import { Check, ChevronDown, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { getUiLocaleMeta, UI_LOCALES } from '../utils/i18n';

export function LocaleSelector() {
  const { locale, setLocale, t } = useUiLocale();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentMeta = getUiLocaleMeta(locale);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-testid="ui-locale-toggle-btn"
        className="min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-mono font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E]"
      >
        <Globe className="w-3.5 h-3.5 text-[#595751] dark:text-[#A3A19A] shrink-0" />
        <span className="sr-only">{t.nav.switchLocaleLabel}: {currentMeta.nativeName} (</span>
        <span>{currentMeta.shortLabel}</span>
        <span className="sr-only">)</span>
        <ChevronDown
          className={`w-3 h-3 text-[#595751] dark:text-[#A3A19A] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.nav.switchLocaleLabel}
          data-testid="ui-locale-popover"
          className="absolute top-full end-0 mt-1.5 z-50 w-52 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] shadow-xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/45 dark:bg-[#111110] text-[10px] font-mono uppercase tracking-[0.12em] text-[#595751] dark:text-[#A3A19A]">
            {t.nav.switchLocaleLabel}
          </div>
          <div className="divide-y divide-[#D1CEC6]/60 dark:divide-[#2A2A27]/60">
            {UI_LOCALES.map((item) => {
              const selected = item.code === locale;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`ui-locale-option-${item.code}`}
                  onClick={() => {
                    setLocale(item.code);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 text-start text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#EFECE6] dark:bg-[#1E1E1B] text-[#111110] dark:text-[#F3F2EE] font-semibold'
                      : 'text-[#3F3E39] dark:text-[#D4D2C9] hover:bg-[#ECEAE3]/70 dark:hover:bg-[#1B1B19]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="truncate">{item.nativeName}</span>
                    {item.nativeName !== item.englishName && (
                      <span className="text-[11px] text-[#595751] dark:text-[#A3A19A]">
                        {item.englishName}
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    {item.dir === 'rtl' && (
                      <span className="px-1 py-0.5 rounded-[1px] border border-[#D1CEC6] dark:border-[#2A2A27] font-mono text-[9px] uppercase tracking-[0.08em] text-[#595751] dark:text-[#A3A19A]">
                        RTL
                      </span>
                    )}
                    {selected && <Check className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
