import { textAttributes, type TravelLanguage } from '../utils/languages';
import type { DynamicQuickPhrase } from '../utils/offlinePacks';

interface QuickPhrasesSidebarProps {
  langA: TravelLanguage;
  langB: TravelLanguage;
  quickPhrases: DynamicQuickPhrase[];
  onTapPhrase: (phrase: DynamicQuickPhrase) => void;
}

export function QuickPhrasesSidebar({
  langA,
  langB,
  quickPhrases,
  onTapPhrase,
}: QuickPhrasesSidebarProps) {
  return (
    <aside
      aria-label="One-tap travel phrases"
      className="lg:col-span-4 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 transition-colors"
    >
      <div>
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Ready-made phrases
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {langA.name} to {langB.name}. Tap one to add it to the conversation.
        </p>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {quickPhrases.map((phrase) => (
          <button
            key={phrase.id}
            type="button"
            onClick={() => onTapPhrase(phrase)}
            className="w-full text-left py-3 hover:bg-slate-50 dark:hover:bg-[#141f35] px-2 -mx-2 rounded-lg transition-colors space-y-1 cursor-pointer"
          >
            <p
              {...textAttributes(phrase.sourceLang)}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug"
            >
              {phrase.sourceText}
            </p>
            <p
              {...textAttributes(phrase.targetLang)}
              className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed"
            >
              {phrase.translatedText}
            </p>
          </button>
        ))}
      </div>
    </aside>
  );
}
