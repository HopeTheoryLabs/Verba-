import { Check, ChevronDown, Copy, Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { ExportFormat } from '../utils/exportTranscript';

interface ExportFormatMenuProps {
  disabled?: boolean;
  label?: string;
  align?: 'left' | 'right';
  compact?: boolean;
  testId?: string;
  onSelectFormat: (format: ExportFormat) => void;
  onCopyMarkdown?: () => void;
}

const FORMAT_OPTIONS: {
  id: ExportFormat;
  ext: string;
  titleKey: 'exportMd' | 'exportTxt' | 'exportCsv' | 'exportJson';
  icon: typeof FileText;
}[] = [
  { id: 'md', ext: '.MD', titleKey: 'exportMd', icon: FileText },
  { id: 'txt', ext: '.TXT', titleKey: 'exportTxt', icon: FileText },
  { id: 'csv', ext: '.CSV', titleKey: 'exportCsv', icon: FileSpreadsheet },
  { id: 'json', ext: '.JSON', titleKey: 'exportJson', icon: FileCode2 },
];

export function ExportFormatMenu({
  disabled = false,
  label,
  align = 'right',
  compact = false,
  testId = 'export-menu-trigger',
  onSelectFormat,
  onCopyMarkdown,
}: ExportFormatMenuProps) {
  const { t } = useUiLocale();
  const [open, setOpen] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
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

  const handleCopy = () => {
    onCopyMarkdown?.();
    setCopiedMd(true);
    window.setTimeout(() => {
      setCopiedMd(false);
      setOpen(false);
    }, 850);
  };

  return (
    <div ref={wrapperRef} className="relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        className={`${
          compact ? 'min-h-[32px] px-2.5 py-1 text-[11px]' : 'min-h-[38px] px-3 py-1.5 text-xs'
        } hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] font-medium text-[#111110] dark:text-[#F3F2EE] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label ?? t.interpret.exportBtn}</span>
        <ChevronDown className={`w-3 h-3 text-[#787670] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t.exportMenu.menuLabel}
          data-testid="export-format-popover"
          className={`absolute top-full mt-1.5 z-40 w-52 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] shadow-xl overflow-hidden ${
            align === 'right' ? 'end-0' : 'start-0'
          }`}
        >
          <div className="px-3 py-1.5 border-b border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/45 dark:bg-[#111110] text-[10px] font-mono uppercase tracking-[0.12em] text-[#595751] dark:text-[#A3A19A]">
            {t.exportMenu.menuLabel}
          </div>
          <div className="divide-y divide-[#D1CEC6]/60 dark:divide-[#2A2A27]/60">
            {FORMAT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  data-testid={`export-format-${opt.id}`}
                  onClick={() => {
                    onSelectFormat(opt.id);
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2.5 text-start text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1B] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-[#595751] dark:text-[#A3A19A] shrink-0" />
                    <span className="truncate">{t.exportMenu[opt.titleKey]}</span>
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono text-[10px] font-semibold text-[#787670] dark:text-[#8E8C85]"
                  >
                    {opt.ext}
                  </span>
                </button>
              );
            })}
            {onCopyMarkdown && (
              <button
                type="button"
                role="menuitem"
                data-testid="export-copy-markdown"
                onClick={handleCopy}
                className="w-full px-3 py-2.5 text-start text-xs font-medium text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1B] flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {copiedMd ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32] shrink-0" />
                  )}
                  <span className="truncate">
                    {copiedMd ? t.interpret.copied : t.exportMenu.copyMarkdown}
                  </span>
                </span>
                <span className="font-mono text-[10px] font-semibold text-[#787670]">MD</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
