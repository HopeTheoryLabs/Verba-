import { MessageSquareWarning, X } from 'lucide-react';
import { useEffect } from 'react';
import { getLanguageByCode, languageLabel, textAttributes } from '../utils/languages';
import { LanguageFlag } from './OpenSourceMedia';

interface PartnerNoticeCardProps {
  open: boolean;
  targetLang: string;
  saveHistory: boolean;
  onClose: () => void;
}

const LOCALIZED_NOTICES: Record<string, string> = {
  bn: 'আমি একটি AI অনুবাদক অ্যাপ (Verba) ব্যবহার করছি। এই কথোপকথনটি অনুবাদের জন্য প্রক্রিয়া করা হচ্ছে এবং লেখা হিসেবে সংরক্ষণ হতে পারে। আপনার কি আপত্তি আছে?',
  en: 'I am using an AI translator app (Verba). Speech is processed to translate our conversation and translated text may be saved. Is that okay with you?',
  es: 'Estoy usando una aplicación de traducción con IA (Verba). El audio se procesa para traducir nuestra conversación y el texto puede guardarse. ¿Está bien para usted?',
  fr: 'J’utilise une application de traduction par IA (Verba). La voix est traitée pour traduire notre conversation et le texte peut être enregistré. Êtes-vous d’accord ?',
  de: 'Ich nutze eine KI-Übersetzungs-App (Verba). Gesprochenes wird zur Übersetzung verarbeitet und der Text wird möglicherweise gespeichert. Ist das für Sie in Ordnung?',
  ja: 'AI翻訳アプリ（Verba）を使用しています。会話の音声は翻訳のために処理され、翻訳テキストが保存される場合があります。よろしいでしょうか？',
  ko: 'AI 번역 앱(Verba)을 사용하고 있습니다. 대화 음성이 번역을 위해 처리되며 번역된 텍스트가 저장될 수 있습니다. 괜찮으신가요?',
  zh: '我正在使用 AI 翻译应用（Verba）。语音将用于实时翻译，翻译文本可能会被保存。请问您同意吗？',
  ar: 'أستخدم تطبيق ترجمة بالذكاء الاصطناعي (Verba). تتم معالجة الصوت لترجمة محادثتنا وقد يتم حفظ النص المترجم. هل هذا مناسب لك؟',
  hi: 'मैं एक AI अनुवाद ऐप (Verba) का उपयोग कर रहा हूँ। हमारी बातचीत का अनुवाद करने के लिए आवाज़ प्रोसेस की जाती है और टेक्स्ट सेव हो सकता है। क्या आप सहमत हैं?',
  pt: 'Estou usando um aplicativo de tradução por IA (Verba). A fala é processada para traduzir nossa conversa e o texto pode ser salvo. Tudo bem para você?',
  it: 'Sto usando un’app di traduzione IA (Verba). La voce viene elaborata per tradurre la nostra conversazione e il testo potrebbe essere salvato. Va bene per lei?',
};

export function PartnerNoticeCard({
  open,
  targetLang,
  saveHistory,
  onClose,
}: PartnerNoticeCardProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const lang = getLanguageByCode(targetLang);
  const localized = LOCALIZED_NOTICES[lang.code] ?? LOCALIZED_NOTICES.en;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-notice-title"
      data-testid="partner-notice-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close speaker notice backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[#0B0B0A]/80 backdrop-blur-[2px]"
      />
      <div className="animate-modal-enter relative z-10 w-full max-w-lg bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[3px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#111110] text-[#F3F2EE] border-b border-[#2A2A27] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <LanguageFlag code={lang.code} size="md" />
            <div className="min-w-0">
              <h2
                id="partner-notice-title"
                className="font-mono text-xs uppercase tracking-[0.1em] font-semibold flex items-center gap-1.5 truncate"
              >
                <MessageSquareWarning className="w-4 h-4 text-[#F04E32] shrink-0" />
                <span className="truncate">Show to speaker · {languageLabel(lang)}</span>
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close speaker notice"
            className="min-h-[40px] min-w-[40px] rounded-[2px] text-[#A3A19A] hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p
            {...textAttributes(lang.code)}
            className="font-display text-xl sm:text-2xl font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug rtl:text-right"
          >
            {localized}
          </p>
          {lang.code !== 'en' && (
            <p className="text-xs text-[#595751] dark:text-[#A3A19A] leading-relaxed border-t border-[#D1CEC6] dark:border-[#2A2A27] pt-3">
              {LOCALIZED_NOTICES.en}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#D1CEC6] dark:border-[#2A2A27]">
            <p className="text-[11px] font-mono text-[#595751] dark:text-[#A3A19A]">
              History saving:{' '}
              <strong className="text-[#111110] dark:text-[#F3F2EE]">
                {saveHistory ? 'ON' : 'OFF'}
              </strong>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-[2px] bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
