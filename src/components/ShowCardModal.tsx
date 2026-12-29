import {
  Check,
  Contrast,
  Copy,
  FlipVertical2,
  Square,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import {
  getLanguageByCode,
  textAttributes,
  type PlaybackRate,
  type VoicePreset,
} from '../utils/languages';
import { LanguageFlag } from './OpenSourceMedia';

export interface ShowCardPayload {
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  pronunciation?: string;
  culturalNote?: string;
}

interface ShowCardModalProps {
  card: ShowCardPayload | null;
  voicePreset: VoicePreset;
  playbackRate: PlaybackRate;
  preferOffline: boolean;
  onClose: () => void;
}

export function ShowCardModal({
  card,
  voicePreset,
  playbackRate,
  preferOffline,
  onClose,
}: ShowCardModalProps) {
  const { t } = useUiLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [extraLarge, setExtraLarge] = useState(false);
  const [highContrastDark, setHighContrastDark] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  useWakeLock(Boolean(card));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!card || !dialog) return;
    setFlipped(false);
    setExtraLarge(false);
    setCopied(false);
    setIsPlaying(false);
    if (!dialog.open) dialog.showModal();
    return () => {
      stopActiveTts();
      if (dialog.open) dialog.close();
    };
  }, [card]);

  if (!card) return null;

  const fromLang = getLanguageByCode(card.sourceLang);
  const toLang = getLanguageByCode(card.targetLang);

  const handleTogglePlay = async () => {
    if (isPlaying) {
      stopActiveTts();
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    try {
      await playTravelTts({
        text: card.translatedText,
        bcp47: toLang.bcp47,
        voice: voicePreset,
        preferOffline,
        playbackRate,
      });
    } catch {
      // Ignore user interruption errors
    } finally {
      setIsPlaying(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(card.translatedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const surfaceClass = highContrastDark
    ? 'bg-[#090908] text-[#FAFAF7] border-[#2E2E2A]'
    : 'bg-[#FAFAF7] dark:bg-[#0E0E0D] text-[#111110] dark:text-[#FAFAF7] border-[#D1CEC6] dark:border-[#2A2A27]';

  const barClass = highContrastDark
    ? 'bg-[#141413] border-[#2E2E2A] text-[#A3A19A]'
    : 'bg-[#EFECE6] dark:bg-[#141413] border-[#D1CEC6] dark:border-[#2A2A27] text-[#595751] dark:text-[#A3A19A]';

  const buttonClass = highContrastDark
    ? 'border-[#33332F] bg-[#191917] text-[#FAFAF7] hover:bg-[#252522]'
    : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#E5E2DB] dark:hover:bg-[#242421]';

  const activeBtnClass = 'border-[#D9381E] bg-[#D9381E] text-white';

  return (
    <dialog
      ref={dialogRef}
      data-testid="show-card-modal"
      aria-label={t.showCard.title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 w-screen h-screen max-w-none max-h-none p-0 bg-transparent backdrop:bg-[#0B0B0A]/85"
    >
      <div className={`w-full h-full flex flex-col justify-between transition-colors ${surfaceClass}`}>
        {/* Top Utility Strip */}
        <header className={`px-4 sm:px-8 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${barClass}`}>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.1em]">
            <span className="w-2 h-2 rounded-[1px] bg-[#D9381E] dark:bg-[#F04E32]" aria-hidden="true" />
            <span className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
              {t.showCard.title}
            </span>
            <span aria-hidden="true" className="opacity-45">
              /
            </span>
            <span className="inline-flex items-center gap-1.5 normal-case tracking-normal font-sans font-medium">
              <LanguageFlag code={fromLang.code} size="xs" />
              <span>{fromLang.name}</span>
              <span aria-hidden="true">→</span>
              <LanguageFlag code={toLang.code} size="xs" />
              <span>{toLang.name}</span>
            </span>
          </div>

          <button
            type="button"
            data-testid="show-card-close-btn"
            onClick={onClose}
            aria-label={t.showCard.close}
            className={`min-h-[42px] px-3.5 rounded-[2px] border text-xs font-mono font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${buttonClass}`}
          >
            <X className="w-4 h-4" />
            <span>{t.showCard.close}</span>
          </button>
        </header>

        {/* Center Giant Flashcard Stage */}
        <main
          data-testid="show-card-stage"
          data-flipped={flipped ? 'true' : 'false'}
          className={`flex-1 flex flex-col items-center justify-center px-6 sm:px-14 py-8 overflow-y-auto text-center transition-transform duration-300 ${
            flipped ? 'rotate-180' : ''
          }`}
        >
          <div className="max-w-4xl w-full space-y-5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[2px] border border-current/15 text-[11px] font-mono uppercase tracking-[0.12em] opacity-75">
              <LanguageFlag code={toLang.code} size="xs" />
              <span>{toLang.name}</span>
              {toLang.nativeName !== toLang.name && <span>· {toLang.nativeName}</span>}
            </div>

            <p
              {...textAttributes(card.targetLang)}
              data-testid="show-card-translation"
              className={`font-display font-semibold leading-[1.15] tracking-[-0.02em] break-words ${
                extraLarge
                  ? 'text-5xl sm:text-7xl md:text-8xl'
                  : 'text-3xl sm:text-5xl md:text-6xl'
              }`}
            >
              {card.translatedText}
            </p>

            {card.pronunciation && (
              <p
                className={`font-mono text-[#D9381E] dark:text-[#F04E32] leading-relaxed ${
                  extraLarge ? 'text-xl sm:text-2xl' : 'text-base sm:text-xl'
                }`}
              >
                {card.pronunciation}
              </p>
            )}

            <div className="pt-4 border-t border-current/15 max-w-2xl mx-auto space-y-1.5">
              <p
                {...textAttributes(card.sourceLang)}
                className="text-base sm:text-lg opacity-70 leading-relaxed"
              >
                {card.sourceText}
              </p>
              {card.culturalNote && (
                <p className="text-xs font-mono opacity-60">{card.culturalNote}</p>
              )}
            </div>
          </div>
        </main>

        {/* Bottom Hardware Control Strip */}
        <footer className={`px-4 sm:px-8 py-3.5 border-t flex flex-wrap items-center justify-center gap-2 ${barClass}`}>
          <button
            type="button"
            data-testid="show-card-play-btn"
            onClick={() => void handleTogglePlay()}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              isPlaying ? activeBtnClass : buttonClass
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4" />}
            <span>{isPlaying ? t.speak.stop : t.interpret.listen}</span>
          </button>

          <button
            type="button"
            data-testid="show-card-flip-btn"
            aria-pressed={flipped}
            onClick={() => setFlipped((prev) => !prev)}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              flipped ? activeBtnClass : buttonClass
            }`}
          >
            <FlipVertical2 className="w-4 h-4" />
            <span>{t.showCard.flip180}</span>
          </button>

          <button
            type="button"
            data-testid="show-card-size-btn"
            aria-pressed={extraLarge}
            onClick={() => setExtraLarge((prev) => !prev)}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              extraLarge ? activeBtnClass : buttonClass
            }`}
          >
            <Type className="w-4 h-4" />
            <span>{extraLarge ? t.showCard.sizeNormal : t.showCard.sizeXl}</span>
          </button>

          <button
            type="button"
            data-testid="show-card-contrast-btn"
            aria-pressed={highContrastDark}
            onClick={() => setHighContrastDark((prev) => !prev)}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              highContrastDark ? activeBtnClass : buttonClass
            }`}
          >
            <Contrast className="w-4 h-4" />
            <span>{t.showCard.contrast}</span>
          </button>

          <button
            type="button"
            data-testid="show-card-copy-btn"
            onClick={() => void handleCopy()}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${buttonClass}`}
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copied ? t.interpret.copied : t.interpret.copy}</span>
          </button>
        </footer>
      </div>
    </dialog>
  );
}
