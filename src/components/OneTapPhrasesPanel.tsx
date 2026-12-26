import { useMemo } from 'react';
import {
  buildOneTapPhrasesForPair,
  type OneTapPhraseItem,
} from '../utils/interpreterState';
import { getLanguageByCode, getLanguageDirection } from '../utils/languages';
import type { OfflineLanguagePack } from '../utils/offlinePacks';

interface OneTapPhrasesPanelProps {
  sourceLang: string;
  targetLang: string;
  installedPacks: Record<string, OfflineLanguagePack>;
  isTranslating: boolean;
  onTapPhrase: (phrase: OneTapPhraseItem) => void;
  onOpenOfflinePacks: () => void;
}

export function OneTapPhrasesPanel({
  sourceLang,
  targetLang,
  installedPacks,
  isTranslating,
  onTapPhrase,
  onOpenOfflinePacks,
}: OneTapPhrasesPanelProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);

  const phrases = useMemo(
    () => buildOneTapPhrasesForPair(sourceLang, targetLang, installedPacks),
    [sourceLang, targetLang, installedPacks],
  );

  const hasOfflinePack = Boolean(
    (sourceLang === 'en' && installedPacks[targetLang]) ||
      (targetLang === 'en' && installedPacks[sourceLang]) ||
      (installedPacks[sourceLang] && installedPacks[targetLang]),
  );

  return (
    <aside
      aria-label="One-tap travel phrases"
      className="lg:col-span-4 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            One-Tap Phrases ({langA.name} → {langB.name})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {hasOfflinePack
              ? 'Instant pre-translated phrases from your saved pack.'
              : 'Tap any starter to translate live, or download the offline pack.'}
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {phrases.map((phrase) => (
          <button
            key={phrase.id}
            type="button"
            disabled={isTranslating && phrase.requiresLiveTranslation}
            onClick={() => onTapPhrase(phrase)}
            className="w-full text-left py-3 hover:bg-slate-50 dark:hover:bg-[#141f35] px-2 -mx-2 rounded-lg transition-colors space-y-1 disabled:opacity-50"
          >
            <p
              dir={getLanguageDirection(phrase.sourceLang)}
              lang={getLanguageByCode(phrase.sourceLang).bcp47}
              className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug"
            >
              {phrase.sourceText}
            </p>
            {phrase.translatedText ? (
              <p
                dir={getLanguageDirection(phrase.targetLang)}
                lang={getLanguageByCode(phrase.targetLang).bcp47}
                className="text-xs text-slate-600 dark:text-slate-300 leading-snug"
              >
                {phrase.translatedText}
              </p>
            ) : (
              <p className="text-[11px] text-[#8f6814] dark:text-[#d9ac48] font-medium">
                Tap to translate into {langB.name}
              </p>
            )}
          </button>
        ))}
      </div>

      {!hasOfflinePack && (
        <button
          type="button"
          onClick={onOpenOfflinePacks}
          className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#8f6814] dark:text-[#d9ac48] hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
        >
          Download {langB.code === 'en' ? langA.name : langB.name} pack for instant offline phrases
        </button>
      )}
    </aside>
  );
}
