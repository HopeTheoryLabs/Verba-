import {
  ArrowLeftRight,
  ArrowRight,
  Loader2,
  Lock,
  Mic,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LiveAudioBridge, playTravelTts, stopActiveTts } from '../lib/audioBridge';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import type { ConversationTurn, SpeakerSide } from '../utils/interpreterState';
import {
  getLanguageByCode,
  QUICK_PAIR_SHORTCUTS,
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
  isAuthenticated: boolean;
  authReady: boolean;
  signingIn: boolean;
  recentTurns: ConversationTurn[];
  onSignIn: () => void;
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
  noiseFloor: 0.006,
  ambientQuality: 'quiet',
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
  isAuthenticated,
  authReady,
  signingIn,
  recentTurns,
  onSignIn,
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
  const [replayingTurnId, setReplayingTurnId] = useState<string | null>(null);
  const [speechGate, setSpeechGate] = useState<SpeechGateSnapshot>(DEFAULT_GATE_SNAPSHOT);
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [draftInput, setDraftInput] = useState('');
  const [draftOutput, setDraftOutput] = useState('');
  const [detectedDraftSide, setDetectedDraftSide] = useState<SpeakerSide>('a');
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
    if (!isAuthenticated && liveState !== 'idle') {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
      setLiveState('idle');
    }
  }, [isAuthenticated, liveState]);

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

  const startHandsFreeSession = async (overridePair?: {
    sourceCode: string;
    targetCode: string;
  }) => {
    if (!isAuthenticated) {
      fireHaptic('buttonTap');
      onSignIn();
      return;
    }

    if (isEffectiveOffline) {
      fireHaptic('error');
      setErrorMessage(
        'Live voice auto-detect requires an internet connection. Switch to Offline Packs or Interpret.',
      );
      return;
    }

    const activeSourceCode = overridePair?.sourceCode ?? sourceLang;
    const activeTargetCode = overridePair?.targetCode ?? targetLang;
    const activeLangA = getLanguageByCode(activeSourceCode);
    const activeLangB = getLanguageByCode(activeTargetCode);

    stopActiveTts();
    setReplayingTurnId(null);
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
          sourceLang: activeSourceCode,
          targetLang: activeTargetCode,
          sourceLangName: activeLangA.name,
          targetLangName: activeLangB.name,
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
            const { sourceLang: currentA, targetLang: currentB } = langPairRef.current;
            setDetectedDraftSide(
              detectSpeakerSideFromTranscript(draftInputRef.current, currentA, currentB, 'a'),
            );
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
                id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                speaker: side,
                sourceLang: side === 'a' ? currentA : currentB,
                targetLang: side === 'a' ? currentB : currentA,
                sourceText: spoken || '(Voice input)',
                translatedText: translated || '(Spoken translation)',
                timestamp: nowStamp(),
              };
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

  const handleReplayTurn = async (turn: ConversationTurn) => {
    if (replayingTurnId === turn.id) {
      stopActiveTts();
      setReplayingTurnId(null);
      return;
    }

    const targetInfo = getLanguageByCode(turn.targetLang);
    setReplayingTurnId(turn.id);
    setErrorMessage(null);
    fireHaptic('playbackStart');

    try {
      await playTravelTts({
        text: turn.translatedText,
        bcp47: targetInfo.bcp47,
        voice: voicePreset !== 'mirror' ? voicePreset : undefined,
        preferOffline: isEffectiveOffline || !isAuthenticated,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not replay audio.');
    } finally {
      setReplayingTurnId((current) => (current === turn.id ? null : current));
      fireHaptic('playbackEnd');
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

  const handleQuickPairShortcut = (targetCode: string) => {
    fireHaptic('buttonTap');
    const wasLive = liveState !== 'idle';
    const nextSource = targetCode === sourceLang ? targetLang : sourceLang;
    onChangeTargetLang(targetCode);

    if (wasLive) {
      void startHandsFreeSession({ sourceCode: nextSource, targetCode });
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
      ? replayingTurnId
        ? 'speaking'
        : 'idle'
      : outputPlaying
        ? 'speaking'
        : liveState === 'connecting'
          ? 'translating'
          : speechGate.phase;

  const activeLevel =
    waveMode === 'speaking'
      ? Math.max(outputLevel, replayingTurnId ? 0.55 : 0)
      : waveMode === 'recording'
        ? micLevel
        : micLevel * 0.6;

  const isActive = liveState !== 'idle';
  const liveAuraScale =
    waveMode === 'speaking'
      ? 1 + Math.min(0.45, activeLevel * 0.9)
      : waveMode === 'recording'
        ? 1 + Math.min(0.48, micLevel * 1.18)
        : isActive
          ? 1.08
          : 1;

  const pauseCountdownSec = (speechGate.pauseRemainingMs / 1000).toFixed(1);

  const primaryStatusLabel = !isAuthenticated && authReady
    ? 'Sign in to start live voice'
    : liveState === 'connecting'
      ? 'Connecting hands-free audio…'
      : waveMode === 'speaking'
        ? replayingTurnId
          ? 'Replaying translation'
          : 'Speaking translation'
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
    !isAuthenticated && authReady
      ? 'Google sign-in protects live voice usage & syncs your conversation history'
      : liveState === 'idle'
        ? `Hands-free auto-detect · ${langA.name} ↔ ${langB.name}`
        : waveMode === 'speaking'
          ? 'Tap button to stop · Microphone paused during playback'
          : speechGate.ambientQuality === 'noisy'
            ? `Noisy room detected · Adaptive noise filter active · ${delayMeta.shortLabel}`
            : waveMode === 'waiting_pause'
              ? 'Keep talking to continue, or wait for pause'
              : `Auto-detecting ${langA.name} and ${langB.name} · ${delayMeta.shortLabel}`;

  // SVG countdown ring geometry (r = 92 inside 200x200 viewBox)
  const ringCircumference = 2 * Math.PI * 92;
  const pauseStrokeOffset =
    ringCircumference * (1 - Math.min(1, Math.max(0.04, speechGate.pauseProgress)));

  const visibleCaptions = recentTurns.slice(-3);
  const hasLiveCaption = Boolean(draftInput || draftOutput || visibleCaptions.length > 0);
  const draftSourceLang = detectedDraftSide === 'a' ? langA : langB;
  const draftTargetLang = detectedDraftSide === 'a' ? langB : langA;

  return (
    <section
      aria-label="Quick hands-free voice interpreter"
      className="min-h-[calc(100vh-12.5rem)] flex flex-col items-center justify-between py-4 sm:py-6 gap-6"
    >
      {/* Minimal Language Pair Selector (Bengali default Language A) */}
      <div className="flex flex-col items-center gap-1.5 text-center">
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
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 dark:text-slate-500 hover:text-[#8f6814] dark:hover:text-[#d9ac48] hover:bg-white/70 dark:hover:bg-[#141f35]/80 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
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

      {/* Prominent Glowing Central Microphone Button + Pulse Animations + Quick Pair Shortcuts */}
      <div className="flex flex-col items-center justify-center gap-6 my-auto w-full">
        <div className="relative w-68 h-68 sm:w-76 sm:h-76 flex items-center justify-center select-none">
          {/* Ambient luminous gold radial glow */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full blur-2xl animate-mic-glow ${
              waveMode === 'speaking'
                ? 'bg-[#c59633]/45 dark:bg-[#d9ac48]/45'
                : isActive
                  ? 'bg-[#c59633]/40 dark:bg-[#d9ac48]/38'
                  : 'bg-[#c59633]/25 dark:bg-[#d9ac48]/26'
            }`}
          />

          {/* Smooth idle concentric pulse rings */}
          {!isActive && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-[#c59633]/45 dark:border-[#d9ac48]/45 animate-mic-pulse-ring"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-[#c59633]/30 dark:border-[#d9ac48]/30 animate-mic-pulse-ring-delayed"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-[#0b1220]/10 dark:border-[#d9ac48]/18 animate-mic-breathe"
              />
            </>
          )}

          {/* Active expanding sonar acoustic ripples */}
          {isActive && (
            <>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border-2 animate-mic-ripple ${
                  waveMode === 'speaking'
                    ? 'border-[#c59633]/75 dark:border-[#d9ac48]/80'
                    : waveMode === 'recording'
                      ? 'border-[#c59633]/70 dark:border-[#d9ac48]/75'
                      : 'border-[#c59633]/45 dark:border-[#d9ac48]/50'
                }`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full border animate-mic-ripple-delayed ${
                  waveMode === 'speaking'
                    ? 'border-[#c59633]/50 dark:border-[#d9ac48]/55'
                    : 'border-[#c59633]/35 dark:border-[#d9ac48]/40'
                }`}
              />
            </>
          )}

          {/* Live audio-reactive radial aura */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full transition-transform duration-100 ease-out ${
              waveMode === 'speaking'
                ? 'bg-[#c59633]/25 dark:bg-[#d9ac48]/24'
                : waveMode === 'recording'
                  ? 'bg-[#c59633]/22 dark:bg-[#d9ac48]/22'
                  : isActive
                    ? 'bg-[#c59633]/12 dark:bg-[#d9ac48]/14'
                    : 'bg-transparent'
            }`}
            style={{ transform: `scale(${liveAuraScale.toFixed(3)})` }}
          />

          {/* Circular pause countdown / connecting progress ring */}
          {(waveMode === 'waiting_pause' || liveState === 'connecting') && (
            <svg
              aria-hidden="true"
              viewBox="0 0 200 200"
              className={`pointer-events-none absolute w-52 h-52 sm:w-60 sm:h-60 -rotate-90 ${
                liveState === 'connecting' ? 'animate-spin' : ''
              }`}
            >
              <circle
                cx="100"
                cy="100"
                r="92"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                className="text-slate-200/70 dark:text-slate-800/80"
              />
              <circle
                cx="100"
                cy="100"
                r="92"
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

          {/* Main Interactive Glowing Microphone Button */}
          <button
            key={hapticPulseKey > 0 ? `mic-btn-${hapticPulseKey}` : 'mic-btn-base'}
            type="button"
            data-testid="quick-mic-btn"
            disabled={signingIn}
            aria-pressed={isActive}
            aria-label={
              !isAuthenticated
                ? 'Sign in with Google to start hands-free voice interpreter'
                : isActive
                  ? 'Stop hands-free auto-detect interpreter'
                  : `Start hands-free auto-detect interpreter (${langA.name} and ${langB.name})`
            }
            onClick={handleToggleMic}
            className={`relative z-10 w-40 h-40 sm:w-48 sm:h-48 rounded-full flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-[#c59633] ${
              hapticPulseKey > 0 ? 'animate-haptic-bump' : ''
            } ${
              waveMode === 'speaking'
                ? 'bg-gradient-to-b from-[#e4ba59] to-[#c59633] text-[#0b1220] shadow-[0_0_54px_-6px_rgba(217,172,72,0.72)] ring-4 ring-[#d9ac48]/45'
                : isActive
                  ? 'bg-gradient-to-b from-[#162440] to-[#0b1220] text-white shadow-[0_0_56px_-6px_rgba(217,172,72,0.58)] ring-2 ring-[#d9ac48]'
                  : 'bg-gradient-to-b from-[#15223b] to-[#0b1220] hover:from-[#1b2b4a] hover:to-[#0d1628] text-white shadow-[0_14px_48px_-8px_rgba(197,150,51,0.42)] dark:shadow-[0_0_50px_-8px_rgba(217,172,72,0.45)] ring-2 ring-[#c59633]/75 dark:ring-[#d9ac48]/80 hover:ring-[#d9ac48]'
            }`}
          >
            {/* Subtle luminous inner specular ring */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12"
            />

            {liveState === 'connecting' || signingIn ? (
              <Loader2
                className="w-12 h-12 sm:w-14 sm:h-14 text-[#e2b95b] animate-spin"
                strokeWidth={1.75}
              />
            ) : !isAuthenticated && authReady ? (
              <Lock
                className="w-11 h-11 sm:w-12 sm:h-12 text-[#e2b95b] drop-shadow-[0_0_12px_rgba(217,172,72,0.45)]"
                strokeWidth={1.75}
              />
            ) : waveMode === 'speaking' ? (
              <Volume2 className="w-12 h-12 sm:w-14 sm:h-14" strokeWidth={1.9} />
            ) : isActive ? (
              <Square className="w-10 h-10 sm:w-11 sm:h-11 fill-current text-[#e2b95b]" />
            ) : (
              <Mic
                className="w-12 h-12 sm:w-14 sm:h-14 text-[#e2b95b] drop-shadow-[0_0_12px_rgba(217,172,72,0.55)]"
                strokeWidth={1.75}
              />
            )}

            <span
              className={`text-[11px] font-semibold tracking-[0.16em] uppercase ${
                waveMode === 'speaking' ? 'text-[#0b1220]/85' : 'text-slate-200'
              }`}
            >
              {signingIn
                ? 'Signing in'
                : !isAuthenticated && authReady
                  ? 'Sign In'
                  : liveState === 'connecting'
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
        <div className="flex flex-col items-center gap-2.5 text-center max-w-md px-2 w-full">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0b1220] dark:text-white">
            {primaryStatusLabel}
          </h1>

          <div className="min-h-[26px] flex items-center justify-center">
            {isActive || replayingTurnId ? (
              <SoundWaveVisualizer
                compact
                mode={waveMode}
                level={activeLevel}
                barCount={16}
                label={
                  waveMode === 'speaking'
                    ? replayingTurnId
                      ? 'Replaying voice'
                      : 'Voice playback'
                    : waveMode === 'recording'
                      ? 'Voice detected'
                      : waveMode === 'waiting_pause'
                        ? 'Pause countdown'
                        : waveMode === 'translating'
                          ? 'Translating'
                          : speechGate.ambientQuality === 'noisy'
                            ? 'Noise filter active'
                            : 'Listening'
                }
                hapticPulseKey={hapticPulseKey}
              />
            ) : !isAuthenticated && authReady ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}</span>
              </button>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Speak naturally in {langA.nativeName} or {langB.nativeName} — Verba detects the
                speaker automatically.
              </p>
            )}
          </div>

          {/* One-Tap Quick Language Pair Shortcuts (English, Chinese, Arabic, Japanese) */}
          <div
            role="group"
            aria-label={`Quickly pair ${langA.name} with another language`}
            data-testid="quick-language-shortcuts"
            className="pt-2 w-full flex flex-col items-center gap-2"
          >
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
              Quick pair with {langA.name}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full max-w-md">
              {QUICK_PAIR_SHORTCUTS.map((shortcut) => {
                const isSelected = targetLang === shortcut.code;
                return (
                  <button
                    key={shortcut.code}
                    type="button"
                    data-testid={`quick-shortcut-${shortcut.code}`}
                    aria-pressed={isSelected}
                    aria-label={`Pair ${langA.name} with ${shortcut.label}`}
                    onClick={() => handleQuickPairShortcut(shortcut.code)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-center flex flex-col items-center justify-center leading-tight transition-all cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633] ${
                      isSelected
                        ? 'border-[#c59633] dark:border-[#d9ac48] bg-[#c59633]/12 dark:bg-[#d9ac48]/15 text-[#7c580f] dark:text-[#f2cc70] shadow-[0_0_20px_-6px_rgba(197,150,51,0.45)]'
                        : 'border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-[#0f172a]/80 hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 hover:bg-white dark:hover:bg-[#141f35] text-[#0b1220] dark:text-slate-200'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {shortcut.label}
                    </span>
                    <span
                      className={`text-[11px] mt-0.5 whitespace-nowrap ${
                        isSelected
                          ? 'text-[#8f6814] dark:text-[#d9ac48]'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {shortcut.nativeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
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

      {/* Live Bilingual Captions with Speaker Labels & Audio Replay */}
      <div className="w-full max-w-2xl min-h-[64px] flex flex-col items-center justify-end gap-3">
        {hasLiveCaption ? (
          <div
            data-testid="speak-bilingual-captions"
            className="w-full space-y-2.5"
          >
            {visibleCaptions.map((turn) => {
              const turnSrc = getLanguageByCode(turn.sourceLang);
              const turnTgt = getLanguageByCode(turn.targetLang);
              const isSpeakerB = turn.speaker === 'b';
              const isReplaying = replayingTurnId === turn.id;
              return (
                <article
                  key={turn.id}
                  className={`w-full rounded-2xl border px-4 sm:px-5 py-3.5 transition-colors ${
                    isSpeakerB
                      ? 'border-[#c59633]/40 dark:border-[#d9ac48]/35 bg-[#c59633]/[0.05] dark:bg-[#d9ac48]/[0.06]'
                      : 'border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0f172a]/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <span
                      className={`font-semibold tracking-wide ${
                        isSpeakerB
                          ? 'text-[#8f6814] dark:text-[#d9ac48]'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isSpeakerB ? 'Speaker B' : 'Speaker A'} · {turnSrc.name} → {turnTgt.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-slate-400 dark:text-slate-500">
                        {turn.timestamp}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleReplayTurn(turn)}
                        aria-label={
                          isReplaying
                            ? 'Stop audio replay'
                            : `Replay ${turnTgt.name} translation aloud`
                        }
                        className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isReplaying
                            ? 'bg-[#c59633] text-[#0b1220]'
                            : 'bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isReplaying ? 'Stop' : 'Replay'}</span>
                      </button>
                    </div>
                  </div>
                  <p className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug">
                    {turn.translatedText}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                    {turn.sourceText}
                  </p>
                </article>
              );
            })}

            {(draftInput || draftOutput) && (
              <div
                role="status"
                aria-live="polite"
                className="w-full rounded-2xl border border-[#c59633]/60 dark:border-[#d9ac48]/60 bg-white dark:bg-[#111c30] px-4 sm:px-5 py-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8f6814] dark:text-[#d9ac48]">
                  <span>
                    {detectedDraftSide === 'b' ? 'Speaker B' : 'Speaker A'} · {draftSourceLang.name}{' '}
                    → {draftTargetLang.name} · Live
                  </span>
                </div>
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
            )}

            <div className="flex items-center justify-between pt-1 px-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{recentTurns.length} saved turn{recentTurns.length === 1 ? '' : 's'}</span>
              <button
                type="button"
                onClick={onOpenInterpret}
                className="min-h-[40px] px-2 font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open full transcript</span>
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
