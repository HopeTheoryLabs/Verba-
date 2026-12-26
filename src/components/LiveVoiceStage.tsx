import { type RefObject } from 'react';
import { Hand, Mic, MicOff, Radio, RefreshCw, Send, Square } from 'lucide-react';
import type { LiveSpeakerMode } from '../hooks/useLiveInterpreter';
import type { SpeakerSide } from '../utils/interpreterState';
import { getLanguageByCode } from '../utils/languages';
import {
  getDelayPresetMeta,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

interface LiveVoiceStageProps {
  sourceLang: string;
  targetLang: string;
  delayPreset: TranslationDelayPreset;
  effectiveOffline: boolean;
  activeSpeaker: LiveSpeakerMode | null;
  connectingSpeaker: LiveSpeakerMode | null;
  detectedLiveSide: SpeakerSide;
  muted: boolean;
  isAnyPlaybackActive: boolean;
  gateSnapshot: SpeechGateSnapshot;
  liveWaveMode: WaveMode;
  liveWaveLabel: string;
  liveWaveSublabel: string;
  liveWaveLevelRef: RefObject<number>;
  hapticPulseKey: number;
  onToggleSpeaker: (mode: LiveSpeakerMode) => void;
  onCommitNow: () => void;
  onToggleMute: () => void;
  onInterruptSpeech: () => void;
}

export function LiveVoiceStage({
  sourceLang,
  targetLang,
  delayPreset,
  effectiveOffline,
  activeSpeaker,
  connectingSpeaker,
  detectedLiveSide,
  muted,
  isAnyPlaybackActive,
  gateSnapshot,
  liveWaveMode,
  liveWaveLabel,
  liveWaveSublabel,
  liveWaveLevelRef,
  hapticPulseKey,
  onToggleSpeaker,
  onCommitNow,
  onToggleMute,
  onInterruptSpeech,
}: LiveVoiceStageProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const isAutoLive = activeSpeaker === 'auto' || connectingSpeaker === 'auto';

  return (
    <section
      aria-label="Live voice interpreter"
      className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {langA.name} ↔ {langB.name} Interpreter
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {effectiveOffline
              ? 'Offline mode active — use typed lookup, One-Tap phrases, and local speech playback.'
              : delayMeta.description}
          </p>
        </div>

        {(activeSpeaker || isAnyPlaybackActive) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeSpeaker && gateSnapshot.canCommitNow && (
              <button
                type="button"
                onClick={onCommitNow}
                data-testid="translate-now-btn"
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#c59633] hover:bg-[#b58626] text-[#0b1220] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Translate Now</span>
              </button>
            )}
            {activeSpeaker && (
              <button
                type="button"
                onClick={onToggleMute}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                  muted
                    ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    : 'bg-white dark:bg-[#141f35] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
                }`}
              >
                {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{muted ? 'Unmute' : 'Mute'}</span>
              </button>
            )}
            {isAnyPlaybackActive && (
              <button
                type="button"
                onClick={onInterruptSpeech}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Stop Voice</span>
              </button>
            )}
          </div>
        )}
      </div>

      <SoundWaveVisualizer
        mode={liveWaveMode}
        levelRef={liveWaveLevelRef}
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
          className={`w-full min-h-[54px] px-5 py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633] ${
            isAutoLive
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220]'
          }`}
        >
          {connectingSpeaker === 'auto' ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin text-[#d9ac48] dark:text-[#0b1220]" />
              <span>Connecting hands-free mic...</span>
            </>
          ) : activeSpeaker === 'auto' ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>
                Stop Hands-Free ({detectedLiveSide === 'a' ? langA.name : langB.name} detected)
              </span>
            </>
          ) : (
            <>
              <Radio className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
              <span>
                Hands-Free Auto-Detect ({langA.name} ↔ {langB.name})
              </span>
            </>
          )}
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onToggleSpeaker('a')}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
              activeSpeaker === 'a' || connectingSpeaker === 'a'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold'
                : 'bg-slate-50 dark:bg-[#141f35] border-slate-200 dark:border-slate-700/90 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1c2a42]'
            }`}
          >
            {activeSpeaker === 'a' ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-4 h-4 text-[#8f6814] dark:text-[#d9ac48]" />
            )}
            <span>
              {connectingSpeaker === 'a'
                ? 'Connecting...'
                : activeSpeaker === 'a'
                  ? `Stop ${langA.name}`
                  : `Speak ${langA.name}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSpeaker('b')}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
              activeSpeaker === 'b' || connectingSpeaker === 'b'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold'
                : 'bg-slate-50 dark:bg-[#141f35] border-slate-200 dark:border-slate-700/90 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1c2a42]'
            }`}
          >
            {activeSpeaker === 'b' ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-4 h-4 text-[#8f6814] dark:text-[#d9ac48]" />
            )}
            <span>
              {connectingSpeaker === 'b'
                ? 'Connecting...'
                : activeSpeaker === 'b'
                  ? `Stop ${langB.name}`
                  : `Speak ${langB.name}`}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
