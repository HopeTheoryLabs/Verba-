import { Check, Plus, Trash2 } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { getRegionalPackPhoto } from '../data/openSourceAssets';
import { getLanguageByCode, languageLabel } from '../utils/languages';
import { calculatePackSizeKb, OFFLINE_LANGUAGE_PACKS } from '../utils/offlinePacks';
import { LanguageFlag, OpenSourcePhotoFrame } from './OpenSourceMedia';

interface OfflinePackCatalogProps {
  downloadedSet: ReadonlySet<string>;
  onDownloadPack: (langCode: string) => void;
  onRemovePack: (langCode: string) => void;
}

export function OfflinePackCatalog({
  downloadedSet,
  onDownloadPack,
  onRemovePack,
}: OfflinePackCatalogProps) {
  const { t } = useUiLocale();

  return (
    <section
      aria-label="Downloadable language packs"
      className="lg:col-span-5 bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden transition-colors"
    >
      <div className="px-5 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/35 dark:bg-[#111110]">
        <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#111110] dark:text-[#F3F2EE]">
          {t.offline.regionalPacksTitle}
        </h2>
        <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-0.5">
          {t.offline.regionalPacksSubtitle}
        </p>
      </div>

      <div
        data-testid="offline-pack-list"
        className="divide-y divide-[#D1CEC6] dark:divide-[#2A2A27] px-5"
      >
        {OFFLINE_LANGUAGE_PACKS.map((pack) => {
          const lang = getLanguageByCode(pack.langCode);
          const photo = getRegionalPackPhoto(pack.langCode);
          const isDownloaded = downloadedSet.has(pack.langCode);
          const sizeKb = calculatePackSizeKb(pack);

          return (
            <div key={pack.langCode} className="py-3.5 flex items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <OpenSourcePhotoFrame
                  photo={photo}
                  scrim={false}
                  className="w-12 h-9 sm:w-14 sm:h-10 rounded-[2px] shrink-0 border border-[#D1CEC6] dark:border-[#2A2A27]"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-[#111110] dark:text-[#F3F2EE] flex items-center gap-1.5 min-w-0">
                    <LanguageFlag code={lang.code} size="xs" />
                    <span className="truncate">{languageLabel(lang)}</span>
                  </p>
                  <p className="text-xs text-[#595751] dark:text-[#A3A19A] truncate mt-0.5">
                    {pack.regionLabel}
                  </p>
                  <p className="text-[10px] text-[#595751] dark:text-[#9A9891] font-mono tabular-nums truncate mt-0.5">
                    {pack.entries.length} phrases · {sizeKb} KB · v{pack.version}
                  </p>
                </div>
              </div>

              {isDownloaded ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono uppercase tracking-[0.06em] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 mr-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.offline.added}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemovePack(pack.langCode)}
                    aria-label={`Remove ${lang.name} offline pack`}
                    className="min-h-[40px] min-w-[40px] px-2 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] text-[#595751] dark:text-[#A3A19A] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#251212] transition-colors flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onDownloadPack(pack.langCode)}
                  aria-label={`Add ${lang.name} offline pack`}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F04E32] dark:text-[#D9381E]" />
                  <span>{t.offline.add}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
