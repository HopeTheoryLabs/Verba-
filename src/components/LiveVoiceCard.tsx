import { Hand, Mic, MicOff, Radio, RefreshCw, Send, Square } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { LiveSpeakerMode } from '../hooks/useLiveSession';
import type { SpeakerSide } from '../utils/interpreterState';
import type { TravelLanguage } from '../utils/languages';
import type { SpeechGateSnapshot } from '../utils/speechTurnGate';
import { LanguageFlag } from './OpenSourceMedia';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

interface LiveVoiceCardProps {
  langA: TravelLanguage;
  langB: TravelLanguage;
  effectiveOffline: boolean;
  delayDescription: string;
  activeSpeaker: LiveSpeakerMode | null;
  connectingSpeaker: LiveSpeakerMode | null;
  detectedLiveSide: SpeakerSide;
  isAutoLive: boolean;
  isAnyPlaybackActive: boolean;
  muted: boolean;
  gateSnapshot: SpeechGateSnapshot;
  liveWaveMode: WaveMode;
  liveWaveLevel: number;
  liveWaveLabel: string;
  liveWaveSublabel: string;
  hapticPulseKey: number;
  onToggleSpeaker: (mode: LiveSpeakerMode) => void;
  onCommitNow: () => void;
  onToggleMute: () => void;
  onInterruptSpeech: () => void;
}

export function LiveVoiceCard({
  langA,
  langB,
  effectiveOffline,
  delayDescription,
  activeSpeaker,
  connectingSpeaker,
  detectedLiveSide,
  isAutoLive,
  isAnyPlaybackActive,
  muted,
  gateSnapshot,
  liveWaveMode,
  liveWaveLevel,
  liveWaveLabel,
  liveWaveSublabel,
  hapticPulseKey,
  onToggleSpeaker,
  onCommitNow,
  onToggleMute,
  onInterruptSpeech,
}: LiveVoiceCardProps) {
  const { t } = useUiLocale();

  return (
    <section
      aria-label="Live voice interpreter"
      className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden transition-colors"
    >
      {/* Deck Header Strip */}
      <div className="px-5 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-base sm:text-lg font-semibold tracking-[-0.02em] text-[#111110] dark:text-[#F3F2EE] flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5">
              <LanguageFlag code={langA.code} size="sm" />
              <span>{langA.name}</span>
            </span>
            <span aria-hidden="true" className="text-[#595751] dark:text-[#A3A19A] font-mono text-xs">
              ↔
            </span>
            <span className="inline-flex items-center gap-1.5">
              <LanguageFlag code={langB.code} size="sm" />
              <span>{langB.name}</span>
            </span>
            <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#595751] dark:text-[#A3A19A] ml-1">
              {t.interpret.interpreterTitle}
            </span>
          </h1>
          <p className="text-xs text-[#595751] dark:text-[#A3A19A] mt-1">
            {effectiveOffline ? t.interpret.offlineUsingPacks : delayDescription}
          </p>
        </div>

        {(activeSpeaker || isAnyPlaybackActive) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeSpeaker && gateSnapshot.canCommitNow && (
              <button
                type="button"
                onClick={onCommitNow}
                data-testid="translate-now-btn"
                className="min-h-[38px] px-3.5 py-1.5 rounded-[2px] bg-[#D9381E] hover:bg-[#B82C16] dark:bg-[#F04E32] dark:hover:bg-[#D9381E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.speak.translateNow}</span>
              </button>
            )}
            {activeSpeaker && (
              <button
                type="button"
                onClick={onToggleMute}
                className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  muted
                    ? 'bg-[#FEF2F2] dark:bg-[#251212] border-[#DC2626]/50 text-[#B91C1C] dark:text-[#FCA5A5]'
                    : 'bg-[#FAFAF7] dark:bg-[#191917] border-[#D1CEC6] dark:border-[#2A2A27] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                }`}
              >
                {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{muted ? t.interpret.unmute : t.interpret.mute}</span>
              </button>
            )}
            {isAnyPlaybackActive && (
              <button
                type="button"
                onClick={onInterruptSpeech}
                className="min-h-[38px] px-3 py-1.5 rounded-[2px] border border-[#D9381E]/50 bg-[#FAFAF7] dark:bg-[#191917] text-[#D9381E] dark:text-[#F04E32] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#FEF2F2] dark:hover:bg-[#251212]"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{t.speak.stopVoice}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Acoustic Meter + Transport Controls */}
      <div className="p-5 space-y-4">
        <SoundWaveVisualizer
          mode={liveWaveMode}
          level={liveWaveLevel}
          label={liveWaveLabel}
          sublabel={liveWaveSublabel}
          pauseProgress={gateSnapshot.pauseProgress}
          hapticPulseKey={hapticPulseKey}
        />

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onToggleSpeaker('auto')}
            data-testid="hands-free-auto-detect-btn"
            className={`w-full min-h-[52px] px-5 py-3 rounded-[2px] font-semibold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer active:translate-y-[0.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E] ${
              isAutoLive
                ? 'bg-[#D9381E] hover:bg-[#B82C16] dark:bg-[#F04E32] dark:hover:bg-[#D9381E] text-white'
                : 'bg-[#111110] dark:bg-[#F3F2EE] hover:bg-[#262624] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110]'
            }`}
          >
            {connectingSpeaker === 'auto' ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-[#F04E32] dark:text-[#D9381E]" />
                <span>{t.interpret.connecting}</span>
              </>
            ) : activeSpeaker === 'auto' ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>
                  {t.interpret.stopHandsFree} · {t.interpret.hearing}{' '}
                  {detectedLiveSide === 'a' ? langA.name : langB.name}
                </span>
              </>
            ) : (
              <>
                <Radio className="w-4 h-4 text-[#F04E32] dark:text-[#D9381E]" />
                <span>{t.interpret.startHandsFree}</span>
              </>
            )}
          </button>

          {/* Flush 2-channel push-to-speak keycaps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#D1CEC6] dark:divide-[#2A2A27]">
            {(['a', 'b'] as const).map((side) => {
              const lang = side === 'a' ? langA : langB;
              const isSideActive = activeSpeaker === side;
              const isSideConnecting = connectingSpeaker === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => onToggleSpeaker(side)}
                  className={`min-h-[46px] px-4 py-2.5 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isSideActive || isSideConnecting
                      ? 'bg-[#D9381E] dark:bg-[#F04E32] text-white font-semibold'
                      : 'bg-[#E5E2DB]/55 dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
                  }`}
                >
                  <LanguageFlag code={lang.code} size="xs" />
                  {isSideActive ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Mic
                      className={`w-4 h-4 ${
                        isSideConnecting ? 'text-white' : 'text-[#D9381E] dark:text-[#F04E32]'
                      }`}
                    />
                  )}
                  <span>
                    {isSideConnecting
                      ? t.interpret.connecting
                      : isSideActive
                        ? `${t.interpret.stopLang} ${lang.name}`
                        : `${t.interpret.speakLang} ${lang.name}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
