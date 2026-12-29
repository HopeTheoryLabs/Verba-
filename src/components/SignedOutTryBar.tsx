import { Activity, ArrowRight, Maximize2, Mic, Square, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  useAudioDiagnosticsActions,
  useAudioSignalStatus,
} from '../contexts/AudioDiagnosticsContext';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import {
  getLanguageByCode,
  textAttributes,
  type PlaybackRate,
  type VoicePreset,
} from '../utils/languages';
import { getQuickPhrasesForPair } from '../utils/offlinePacks';
import type { ShowCardPayload } from './ShowCardModal';

interface SignedOutTryBarProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  playbackRate: PlaybackRate;
  onShowCard: (card: ShowCardPayload) => void;
  onOpenOfflinePacks: () => void;
}

export function SignedOutTryBar({
  sourceLang,
  targetLang,
  voicePreset,
  playbackRate,
  onShowCard,
  onOpenOfflinePacks,
}: SignedOutTryBarProps) {
  const { t } = useUiLocale();
  const { toggleLocalMicMonitor, toggleSignalCalibration } = useAudioDiagnosticsActions();
  const { isTestingMic, signalActive } = useAudioSignalStatus();
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => () => stopActiveTts(), []);

  const phrases = getQuickPhrasesForPair(sourceLang, targetLang, 3);
  const micMonitorRunning = isTestingMic && signalActive;

  const handlePlay = async (id: string, text: string, langCode: string) => {
    if (playingId === id) {
      stopActiveTts();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    try {
      await playTravelTts({
        text,
        bcp47: getLanguageByCode(langCode).bcp47,
        voice: voicePreset,
        preferOffline: true,
        playbackRate,
      });
    } catch {
      // Ignore playback interruption
    } finally {
      setPlayingId((current) => (current === id ? null : current));
    }
  };

  return (
    <div
      data-testid="signed-out-try-bar"
      className="w-full max-w-3xl mt-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6]/55 dark:bg-[#111110] overflow-hidden text-start"
    >
      {/* Studio Hardware Test Strip */}
      <div className="px-4 py-3 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex flex-wrap items-center justify-between gap-2.5 bg-[#E5E2DB]/45 dark:bg-[#161614]">
        <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A]">
          {t.signedOutTry.eyebrow}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="signed-out-mic-test-btn"
            aria-pressed={micMonitorRunning}
            onClick={() => void toggleLocalMicMonitor()}
            className={`min-h-[36px] px-3 py-1.5 rounded-[2px] border text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              micMonitorRunning
                ? 'bg-[#D9381E] dark:bg-[#F04E32] border-[#D9381E] dark:border-[#F04E32] text-white'
                : 'bg-[#FAFAF7] dark:bg-[#191917] border-[#D1CEC6] dark:border-[#2A2A27] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{micMonitorRunning ? t.signedOutTry.stopMicTest : t.signedOutTry.testMic}</span>
          </button>

          <button
            type="button"
            data-testid="signed-out-test-bus-btn"
            onClick={toggleSignalCalibration}
            className="min-h-[36px] px-3 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] text-[#111110] dark:text-[#F3F2EE] text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
            <span>{t.signedOutTry.testBus}</span>
          </button>
        </div>
      </div>

      {/* Instant Offline Phrase Sampler */}
      <div className="divide-y md:divide-y-0 md:divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] grid grid-cols-1 md:grid-cols-3">
        {phrases.map((phrase, idx) => {
          const isPlaying = playingId === phrase.id;
          return (
            <div
              key={phrase.id}
              className="p-3.5 flex flex-col justify-between gap-2.5 bg-[#FAFAF7]/75 dark:bg-[#141413]"
            >
              <div className="space-y-1 min-w-0">
                <p
                  {...textAttributes(phrase.targetLang)}
                  className="font-display text-sm font-semibold text-[#111110] dark:text-[#F3F2EE] leading-snug line-clamp-2"
                >
                  <span className="font-mono text-[10px] text-[#595751] dark:text-[#A3A19A] me-1.5 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {phrase.translatedText}
                </p>
                <p
                  {...textAttributes(phrase.sourceLang)}
                  className="text-xs text-[#595751] dark:text-[#A3A19A] leading-snug line-clamp-2"
                >
                  {phrase.sourceText}
                </p>
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  data-testid={`signed-out-phrase-play-${idx}`}
                  onClick={() => void handlePlay(phrase.id, phrase.translatedText, phrase.targetLang)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-[2px] border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isPlaying
                      ? 'bg-[#D9381E] dark:bg-[#F04E32] border-[#D9381E] dark:border-[#F04E32] text-white'
                      : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                  }`}
                >
                  {isPlaying ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isPlaying ? t.speak.stop : t.interpret.listen}</span>
                </button>

                <button
                  type="button"
                  data-testid={`signed-out-phrase-card-${idx}`}
                  onClick={() =>
                    onShowCard({
                      sourceLang: phrase.sourceLang,
                      targetLang: phrase.targetLang,
                      sourceText: phrase.sourceText,
                      translatedText: phrase.translatedText,
                      pronunciation: phrase.pronunciation,
                      culturalNote: phrase.culturalNote,
                    })
                  }
                  className="min-h-[34px] px-2.5 py-1 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] text-[#111110] dark:text-[#F3F2EE] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Maximize2 className="w-3 h-3 text-[#D9381E] dark:text-[#F04E32]" />
                  <span>{t.showCard.openCard}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Jump */}
      <div className="px-4 py-2 border-t border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/30 dark:bg-[#111110] flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono uppercase tracking-[0.08em] text-[#595751] dark:text-[#A3A19A]">
          {t.signedOutTry.tryPhrasesHeading}
        </span>
        <button
          type="button"
          onClick={onOpenOfflinePacks}
          className="font-semibold text-[#111110] dark:text-[#F3F2EE] hover:text-[#D9381E] dark:hover:text-[#F04E32] inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>{t.signedOutTry.browseOffline}</span>
          <ArrowRight className="w-3 h-3 rtl:rotate-180" />
        </button>
      </div>
    </div>
  );
}
