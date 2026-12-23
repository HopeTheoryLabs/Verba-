import {
  ArrowLeftRight,
  ArrowRight,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LiveAudioBridge, stopActiveTts } from '../lib/audioBridge';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import type { ConversationTurn } from '../utils/interpreterState';
import {
  getLanguageByCode,
  TRAVEL_LANGUAGES,
  type VoicePreset,
} from '../utils/languages';
import {
  getDelayPresetMeta,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { SoundWaveVisualizer, type WaveMode } from './SoundWaveVisualizer';

interface QuickMicViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onOpenInterpret: () => void;
  onOpenOfflinePacks: () => void;
  onAppendTurn: (turn: ConversationTurn) => void;
}

const DEFAULT_GATE_SNAPSHOT: SpeechGateSnapshot = {
  phase: 'listening',
  pauseRemainingMs: 1200,
  pauseTotalMs: 1200,
  pauseProgress: 0,
  bufferedChunks: 0,
  canCommitNow: false,
};

function nowStamp(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function QuickMicView({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  hapticsEnabled,
  offlineMode,
  deviceOnline,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onOpenInterpret,
  onOpenOfflinePacks,
  onAppendTurn,
}: QuickMicViewProps) {
  const [liveState, setLiveState] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [outputPlaying, setOutputPlaying] = useState(false);
  const [speechGate, setSpeechGate] = useState<SpeechGateSnapshot>(DEFAULT_GATE_SNAPSHOT);
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [draftInput, setDraftInput] = useState('');
  const [draftOutput, setDraftOutput] = useState('');
  const [latestTurn, setLatestTurn] = useState<ConversationTurn | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const draftInputRef = useRef('');
  const draftOutputRef = useRef('');
  const prevOutputPlayingRef = useRef(false);
  const langPairRef = useRef({ sourceLang, targetLang });

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const isEffectiveOffline = offlineMode || !deviceOnline;

  useEffect(() => {
    langPairRef.current = { sourceLang, targetLang };
  }, [sourceLang, targetLang]);

  useEffect(() => {
    bridgeRef.current?.setDelayPreset(delayPreset);
  }, [delayPreset]);

  useEffect(() => {
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
      stopActiveTts();
    };
  }, []);

  const fireHaptic = (cue: HapticCue) => {
    triggerHapticCue(cue, {
      enabled: hapticsEnabled,
      onVisualPulse: () => setHapticPulseKey((k) => k + 1),
    });
  };

  const resetLiveBuffers = () => {
    draftInputRef.current = '';
    draftOutputRef.current = '';
    setDraftInput('');
    setDraftOutput('');
    setMicLevel(0);
    setOutputLevel(0);
    setOutputPlaying(false);
    setSpeechGate(DEFAULT_GATE_SNAPSHOT);
    prevOutputPlayingRef.current = false;
  };

  const stopLiveSession = (announceHaptic = true) => {
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    setLiveState('idle');
    setStatusNotice(null);
    resetLiveBuffers();
    if (announceHaptic) {
      fireHaptic('recordingStop');
    }
  };

  const startHandsFreeSession = async () => {
    if (isEffectiveOffline) {
      fireHaptic('error');
      setErrorMessage(
        'Live voice auto-detect requires an internet connection. Switch to Offline Packs or Interpret.',
      );
      return;
    }

    stopActiveTts();
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    setErrorMessage(null);
    setStatusNotice(null);
    resetLiveBuffers();
    setLiveState('connecting');
    fireHaptic('recordingStart');

    const bridge = new LiveAudioBridge();
    bridgeRef.current = bridge;

    try {
      await bridge.start(
        {
          sourceLang,
          targetLang,
          sourceLangName: langA.name,
          targetLangName: langB.name,
          autoDetect: true,
          voicePreset,
          delayPreset,
        },
        {
          onReady: () => {
            setLiveState('live');
            setStatusNotice(null);
          },
          onMicLevel: (level) => setMicLevel(level),
          onOutputLevel: (level) => setOutputLevel(level),
          onSpeechGateChange: (snapshot) => setSpeechGate(snapshot),
          onTurnCommitted: () => fireHaptic('turnCommitted'),
          onOutputPlayingChange: (playing) => {
            setOutputPlaying(playing);
            if (playing && !prevOutputPlayingRef.current) {
              fireHaptic('playbackStart');
            } else if (!playing && prevOutputPlayingRef.current) {
              fireHaptic('playbackEnd');
            }
            prevOutputPlayingRef.current = playing;
          },
          onInputTranscript: (text) => {
            draftInputRef.current = `${draftInputRef.current} ${text}`.replace(/\s+/g, ' ').trim();
            setDraftInput(draftInputRef.current);
          },
          onOutputTranscript: (text) => {
            draftOutputRef.current = `${draftOutputRef.current} ${text}`.replace(/\s+/g, ' ').trim();
            setDraftOutput(draftOutputRef.current);
          },
          onTurnComplete: () => {
            const spoken = draftInputRef.current.trim();
            const translated = draftOutputRef.current.trim();
            if (spoken || translated) {
              const { sourceLang: currentA, targetLang: currentB } = langPairRef.current;
              const side = detectSpeakerSideFromTranscript(spoken, currentA, currentB, 'a');
              const turn: ConversationTurn = {
                id: `turn_${Date.now()}`,
                speaker: side,
                sourceLang: side === 'a' ? currentA : currentB,
                targetLang: side === 'a' ? currentB : currentA,
                sourceText: spoken || '(Voice input)',
                translatedText: translated || '(Spoken translation)',
                timestamp: nowStamp(),
              };
              setLatestTurn(turn);
              onAppendTurn(turn);
            }
            draftInputRef.current = '';
            draftOutputRef.current = '';
            setDraftInput('');
            setDraftOutput('');
          },
          onReconnecting: (reason) => setStatusNotice(reason),
          onReconnected: () => setStatusNotice(null),
          onIdleTimeout: () => {
            bridgeRef.current = null;
            setLiveState('idle');
            resetLiveBuffers();
            setStatusNotice('Paused automatically after 90s of quiet. Tap the mic to resume.');
          },
          onError: (msg) => {
            fireHaptic('error');
            setErrorMessage(msg);
            bridgeRef.current = null;
            setLiveState('idle');
            resetLiveBuffers();
          },
          onClose: () => {
            bridgeRef.current = null;
            setLiveState('idle');
            resetLiveBuffers();
          },
        },
      );
    } catch (err) {
      fireHaptic('error');
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start microphone.');
      setLiveState('idle');
      bridgeRef.current = null;
    }
  };

  const handleToggleMic = () => {
    if (liveState !== 'idle') {
      stopLiveSession(true);
    } else {
      void startHandsFreeSession();
    }
  };

  const handleLanguageChange = (which: 'a' | 'b', code: string) => {
    if (liveState !== 'idle') {
      stopLiveSession(false);
    }
    if (which === 'a') {
      onChangeSourceLang(code);
    } else {
      onChangeTargetLang(code);
    }
  };

  const handleSwap = () => {
    if (liveState !== 'idle') {
      stopLiveSession(false);
    }
    fireHaptic('buttonTap');
    onSwapLanguages();
  };

  const waveMode: WaveMode =
    liveState === 'idle'
      ? 'idle'
      : outputPlaying
        ? 'speaking'
        : liveState === 'connecting'
          ? 'translating'
          : speechGate.phase;

  const activeLevel =
    waveMode === 'speaking' ? outputLevel : waveMode === 'recording' ? micLevel : micLevel * 0.6;

  const isActive = liveState !== 'idle';
  const liveAuraScale =
    waveMode === 'speaking'
      ? 1 + Math.min(0.42, outputLevel * 0.85)
      : waveMode === 'recording'
        ? 1 + Math.min(0.46, micLevel * 1.15)
        : isActive
          ? 1.06
          : 1;

  const pauseCountdownSec = (speechGate.pauseRemainingMs / 1000).toFixed(1);

  const primaryStatusLabel =
    liveState === 'connecting'
      ? 'Connecting hands-free audio…'
      : waveMode === 'speaking'
        ? 'Speaking translation'
        : waveMode === 'recording'
          ? 'Listening closely…'
          : waveMode === 'waiting_pause'
            ? `Translating in ${pauseCountdownSec}s…`
            : waveMode === 'translating'
              ? 'Translating…'
              : liveState === 'live'
                ? `Listening · ${langA.name} ↔ ${langB.name}`
                : 'Tap to speak';

  const secondaryHint =
    liveState === 'idle'
      ? `Hands-free auto-detect · ${langA.name} ↔ ${langB.name}`
      : waveMode === 'speaking'
        ? 'Tap button to stop · Microphone paused during playback'
        : waveMode === 'waiting_pause'
          ? 'Keep talking to continue, or wait for pause'
          : `Auto-detecting ${langA.name} and ${langB.name} · ${delayMeta.shortLabel}`;

  // SVG countdown ring geometry (r = 90 inside 200x200 viewBox)
  const ringCircumference = 2 * Math.PI * 90;
  const pauseStrokeOffset =
    ringCircumference * (1 - Math.min(1, Math.max(0.04, speechGate.pauseProgress)));

  const hasLiveCaption = Boolean(draftInput || draftOutput || latestTurn);

  return (
    <section
      aria-label="Quick hands-free voice interpreter"
      className="min-h-[calc(100vh-12.5rem)] flex flex-col items-center justify-between py-4 sm:py-8 gap-8"
    >
      {/* Minimal Language Pair Selector (Language A defaults to user's local/country language) */}
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="inline-flex items-center gap-1.5 sm:gap-2.5 flex-wrap justify-center">
          <label className="sr-only" htmlFor="quick-lang-a">
            Language A (Your default language)
          </label>
          <select
            id="quick-lang-a"
            data-testid="quick-lang-a"
            value={sourceLang}
            onChange={(e) => handleLanguageChange('a', e.target.value)}
            className="min-h-[44px] bg-transparent hover:bg-white/70 dark:hover:bg-[#141f35]/80 border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
              >
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            aria-label={`Swap ${langA.name} and ${langB.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 dark:text-slate-500 hover:text-[#8f6814] dark:hover:text-[#d9ac48] hover:bg-white/70 dark:hover:bg-[#141f35]/80 inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <label className="sr-only" htmlFor="quick-lang-b">
            Language B (Partner language)
          </label>
          <select
            id="quick-lang-b"
            data-testid="quick-lang-b"
            value={targetLang}
            onChange={(e) => handleLanguageChange('b', e.target.value)}
            className="min-h-[44px] bg-transparent hover:bg-white/70 dark:hover:bg-[#141f35]/80 border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
              >
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 tracking-wide">
          {secondaryHint}
        </p>
      </div>

      {/* Single Interactive Microphone Centerpiece + Acoustic Animations */}
      <div className="flex flex-col items-center justify-center gap-6 my-auto">
        <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center select-none">
          {/* Idle subtle breathing rings */}
          {!isActive && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-48 h-48 sm:w-52 sm:h-52 rounded-full border border-[#0b1220]/15 dark:border-[#d9ac48]/25 animate-mic-breathe"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-[#c59633]/20 dark:border-[#d9ac48]/15 animate-mic-breathe-delayed"
              />
            </>
          )}

          {/* Active expanding acoustic ripples */}
          {isActive && (
            <>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute w-44 h-44 sm:w-48 sm:h-48 rounded-full border-2 animate-mic-ripple ${
                  waveMode === 'speaking'
                    ? 'border-[#c59633]/65 dark:border-[#d9ac48]/70'
                    : waveMode === 'recording'
                      ? 'border-[#c59633]/60 dark:border-[#d9ac48]/65'
                      : 'border-slate-400/45 dark:border-slate-500/50'
                }`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute w-44 h-44 sm:w-48 sm:h-48 rounded-full border animate-mic-ripple-delayed ${
                  waveMode === 'speaking'
                    ? 'border-[#c59633]/45 dark:border-[#d9ac48]/50'
                    : 'border-[#0b1220]/25 dark:border-slate-400/35'
                }`}
              />
            </>
          )}

          {/* Live audio-reactive radial aura */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute w-44 h-44 sm:w-48 sm:h-48 rounded-full transition-transform duration-100 ease-out ${
              waveMode === 'speaking'
                ? 'bg-[#c59633]/20 dark:bg-[#d9ac48]/20'
                : waveMode === 'recording'
                  ? 'bg-[#c59633]/18 dark:bg-[#d9ac48]/18'
                  : isActive
                    ? 'bg-slate-900/10 dark:bg-slate-200/10'
                    : 'bg-transparent'
            }`}
            style={{ transform: `scale(${liveAuraScale.toFixed(3)})` }}
          />

          {/* Circular pause countdown / connecting progress ring */}
          {(waveMode === 'waiting_pause' || liveState === 'connecting') && (
            <svg
              aria-hidden="true"
              viewBox="0 0 200 200"
              className={`pointer-events-none absolute w-48 h-48 sm:w-52 sm:h-52 -rotate-90 ${
                liveState === 'connecting' ? 'animate-spin' : ''
              }`}
            >
              <circle
                cx="100"
                cy="100"
                r="90"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                className="text-slate-200/70 dark:text-slate-800/80"
              />
              <circle
                cx="100"
                cy="100"
                r="90"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={
                  liveState === 'connecting' ? ringCircumference * 0.72 : pauseStrokeOffset
                }
                className="text-[#c59633] dark:text-[#d9ac48] transition-[stroke-dashoffset] duration-100"
              />
            </svg>
          )}

          {/* Main Interactive Microphone Button */}
          <button
            key={hapticPulseKey > 0 ? `mic-btn-${hapticPulseKey}` : 'mic-btn-base'}
            type="button"
            data-testid="quick-mic-btn"
            aria-pressed={isActive}
            aria-label={
              isActive
                ? 'Stop hands-free auto-detect interpreter'
                : `Start hands-free auto-detect interpreter (${langA.name} and ${langB.name})`
            }
            onClick={handleToggleMic}
            className={`relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-full flex flex-col items-center justify-center gap-2 cursor-pointer transition-all duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-[#c59633] ${
              hapticPulseKey > 0 ? 'animate-haptic-bump' : ''
            } ${
              waveMode === 'speaking'
                ? 'bg-[#c59633] dark:bg-[#d9ac48] text-[#0b1220] shadow-[0_18px_48px_-12px_rgba(197,150,51,0.55)] ring-4 ring-[#c59633]/30 dark:ring-[#d9ac48]/30'
                : isActive
                  ? 'bg-[#0b1220] dark:bg-[#111c30] text-white shadow-[0_20px_50px_-14px_rgba(11,18,32,0.55)] dark:shadow-[0_20px_54px_-12px_rgba(217,172,72,0.28)] ring-2 ring-[#c59633] dark:ring-[#d9ac48]'
                  : 'bg-[#0b1220] dark:bg-[#111c30] hover:bg-[#132038] dark:hover:bg-[#162540] text-white shadow-[0_18px_44px_-14px_rgba(11,18,32,0.45)] dark:shadow-[0_18px_48px_-14px_rgba(0,0,0,0.7)] ring-1 ring-slate-800 dark:ring-[#d9ac48]/40 hover:ring-[#c59633] dark:hover:ring-[#d9ac48]'
            }`}
          >
            {liveState === 'connecting' ? (
              <Loader2 className="w-11 h-11 sm:w-12 sm:h-12 text-[#d9ac48] animate-spin" strokeWidth={1.75} />
            ) : waveMode === 'speaking' ? (
              <Volume2 className="w-11 h-11 sm:w-12 sm:h-12" strokeWidth={1.9} />
            ) : isActive ? (
              <Square className="w-9 h-9 sm:w-10 sm:h-10 fill-current text-[#d9ac48]" />
            ) : (
              <Mic className="w-11 h-11 sm:w-12 sm:h-12 text-[#d9ac48]" strokeWidth={1.75} />
            )}

            <span
              className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${
                waveMode === 'speaking'
                  ? 'text-[#0b1220]/85'
                  : 'text-slate-300'
              }`}
            >
              {liveState === 'connecting'
                ? 'Starting'
                : waveMode === 'speaking'
                  ? 'Speaking'
                  : isActive
                    ? 'Stop'
                    : 'Auto-Detect'}
            </span>
          </button>
        </div>

        {/* Dynamic Status & Compact Animated Audio Wave */}
        <div className="flex flex-col items-center gap-3 text-center max-w-md px-2">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0b1220] dark:text-white">
            {primaryStatusLabel}
          </h1>

          <div className="min-h-[28px] flex items-center justify-center">
            {isActive ? (
              <SoundWaveVisualizer
                compact
                mode={waveMode}
                level={activeLevel}
                barCount={16}
                label={
                  waveMode === 'speaking'
                    ? 'Voice playback'
                    : waveMode === 'recording'
                      ? 'Voice detected'
                      : waveMode === 'waiting_pause'
                        ? 'Pause countdown'
                        : waveMode === 'translating'
                          ? 'Translating'
                          : 'Listening'
                }
                hapticPulseKey={hapticPulseKey}
              />
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Speak naturally in {langA.nativeName} or {langB.nativeName} — Verba detects the
                speaker automatically.
              </p>
            )}
          </div>

          {/* Contextual Controls Only While Needed */}
          {isActive && (speechGate.canCommitNow || outputPlaying) && (
            <div className="flex items-center justify-center gap-3 pt-1">
              {speechGate.canCommitNow && !outputPlaying && (
                <button
                  type="button"
                  onClick={() => {
                    fireHaptic('buttonTap');
                    bridgeRef.current?.commitCurrentTurn();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Translate Now</span>
                </button>
              )}

              {outputPlaying && (
                <button
                  type="button"
                  onClick={() => {
                    fireHaptic('buttonTap');
                    bridgeRef.current?.interruptPlayback();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Interrupt playback
                </button>
              )}
            </div>
          )}

          {statusNotice && !errorMessage && (
            <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
              {statusNotice}
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-1 text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 rounded-xl px-4 py-2.5 flex flex-col items-center gap-2"
            >
              <span>{errorMessage}</span>
              {isEffectiveOffline && (
                <button
                  type="button"
                  onClick={onOpenOfflinePacks}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#8f6814] dark:text-[#d9ac48] hover:underline"
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Open Offline Packs</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Minimal Live Caption Strip (appears only when live transcript or recent session turn exists) */}
      <div className="w-full max-w-xl min-h-[72px] flex flex-col items-center justify-end">
        {hasLiveCaption ? (
          <div className="w-full rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0f172a]/90 px-5 py-4 transition-colors">
            {draftInput || draftOutput ? (
              <div className="space-y-1.5">
                {draftInput && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {draftInput}
                  </p>
                )}
                {draftOutput && (
                  <p className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug">
                    {draftOutput}
                  </p>
                )}
              </div>
            ) : (
              latestTurn && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                    <span>
                      {getLanguageByCode(latestTurn.sourceLang).name} →{' '}
                      {getLanguageByCode(latestTurn.targetLang).name}
                    </span>
                    <span className="font-mono">{latestTurn.timestamp}</span>
                  </div>
                  <p className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug">
                    {latestTurn.translatedText}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {latestTurn.sourceText}
                  </p>
                </div>
              )
            )}

            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end">
              <button
                type="button"
                onClick={onOpenInterpret}
                className="text-xs font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open full conversation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-5 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={onOpenInterpret}
              className="min-h-[44px] px-2 inline-flex items-center gap-1 hover:text-[#0b1220] dark:hover:text-white transition-colors cursor-pointer"
            >
              <span>Full Interpreter</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <button
              type="button"
              onClick={onOpenOfflinePacks}
              className="min-h-[44px] px-2 inline-flex items-center gap-1 hover:text-[#0b1220] dark:hover:text-white transition-colors cursor-pointer"
            >
              <span>Offline Packs</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
