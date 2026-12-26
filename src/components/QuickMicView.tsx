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
import { createLiveBridge, type LiveAudioBridge } from '../lib/live';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import {
  mergeStreamingText,
  type ConversationTurn,
  type SpeakerSide,
} from '../utils/interpreterState';
import {
  getLanguageByCode,
  languageLabel,
  QUICK_PAIR_SHORTCUTS,
  textAttributes,
  TRAVEL_LANGUAGES,
  type VoicePreset,
} from '../utils/languages';
import {
  getDelayPresetMeta,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { createTurn } from '../utils/turns';
import { SoundWaveVisualizer, VoiceStatusAnnouncer, type WaveMode } from './SoundWaveVisualizer';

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
  const [remainingMinutes, setRemainingMinutes] = useState<number | null>(null);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const draftInputRef = useRef('');
  const draftOutputRef = useRef('');
  const prevOutputPlayingRef = useRef(false);
  const langPairRef = useRef({ sourceLang, targetLang });

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const isEffectiveOffline = offlineMode || !deviceOnline;
  // Offline phrases need no account, so do not ask for one while offline.
  const needsSignIn = authReady && !isAuthenticated && !isEffectiveOffline;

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

  /** Moves the live caption into the transcript, so stopping mid-sentence never loses words. */
  const commitDraft = () => {
    const spoken = draftInputRef.current.trim();
    const translated = draftOutputRef.current.trim();
    if (translated) {
      const { sourceLang: a, targetLang: b } = langPairRef.current;
      const side = detectSpeakerSideFromTranscript(spoken, a, b, 'a');
      onAppendTurn(
        createTurn({
          speaker: side,
          sourceLang: side === 'a' ? a : b,
          targetLang: side === 'a' ? b : a,
          sourceText: spoken || '(voice)',
          translatedText: translated,
        }),
      );
    }
    draftInputRef.current = '';
    draftOutputRef.current = '';
    setDraftInput('');
    setDraftOutput('');
  };

  const stopLiveSession = (announceHaptic = true) => {
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    commitDraft();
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
    if (isEffectiveOffline) {
      fireHaptic('error');
      setErrorMessage(
        offlineMode && deviceOnline
          ? 'Offline mode is on. Turn it off to use live voice, or use your saved phrases.'
          : 'Live voice needs the internet. You can still use your saved phrases.',
      );
      return;
    }

    if (!isAuthenticated) {
      fireHaptic('buttonTap');
      onSignIn();
      return;
    }

    const activeSourceCode = overridePair?.sourceCode ?? sourceLang;
    const activeTargetCode = overridePair?.targetCode ?? targetLang;
    langPairRef.current = { sourceLang: activeSourceCode, targetLang: activeTargetCode };

    stopActiveTts();
    setReplayingTurnId(null);
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    setErrorMessage(null);
    setStatusNotice(null);
    resetLiveBuffers();
    setLiveState('connecting');
    fireHaptic('recordingStart');

    const bridge = createLiveBridge();
    bridgeRef.current = bridge;

    try {
      await bridge.start(
        {
          sourceLang: activeSourceCode,
          targetLang: activeTargetCode,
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
            draftInputRef.current = mergeStreamingText(draftInputRef.current, text);
            setDraftInput(draftInputRef.current);
            const { sourceLang: currentA, targetLang: currentB } = langPairRef.current;
            setDetectedDraftSide(
              detectSpeakerSideFromTranscript(draftInputRef.current, currentA, currentB, 'a'),
            );
          },
          onOutputTranscript: (text) => {
            draftOutputRef.current = mergeStreamingText(draftOutputRef.current, text);
            setDraftOutput(draftOutputRef.current);
          },
          onTurnComplete: commitDraft,
          onReconnecting: (reason) => setStatusNotice(reason),
          onReconnected: () => setStatusNotice(null),
          onQuotaUpdate: (minutes) => setRemainingMinutes(minutes),
          onIdleTimeout: () => {
            bridgeRef.current = null;
            commitDraft();
            setLiveState('idle');
            resetLiveBuffers();
            setStatusNotice('Paused automatically after 90s of quiet. Tap the mic to resume.');
          },
          onError: (msg) => {
            fireHaptic('error');
            setErrorMessage(msg);
            setStatusNotice(null);
            bridgeRef.current = null;
            commitDraft();
            setLiveState('idle');
            resetLiveBuffers();
          },
          onClose: () => {
            bridgeRef.current = null;
            commitDraft();
            setLiveState('idle');
            resetLiveBuffers();
          },
        },
      );
    } catch (err) {
      if (bridgeRef.current !== bridge) return; // Stopped or restarted meanwhile.
      fireHaptic('error');
      setErrorMessage(err instanceof Error ? err.message : 'The microphone could not be started.');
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

  const primaryStatusLabel = needsSignIn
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
                : isEffectiveOffline
                  ? 'Live voice is off while offline'
                  : 'Tap to speak';

  const secondaryHint =
    liveState === 'idle'
        ? `Hands-free auto-detect · ${langA.name} ↔ ${langB.name}`
        : waveMode === 'speaking'
          ? 'Tap button to stop · Microphone paused during playback'
          : speechGate.ambientQuality === 'noisy'
            ? `Noisy place: hold the phone closer · ${delayMeta.shortLabel}`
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
      className="min-h-[calc(100dvh-12.5rem)] flex flex-col items-center justify-between py-4 sm:py-6 gap-6"
    >
      <VoiceStatusAnnouncer mode={waveMode} />

      {/* Language pair */}
      <div className="flex w-full flex-col items-center gap-2 text-center">
        <div className="grid w-full max-w-md grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-2.5">
          <label className="sr-only" htmlFor="quick-lang-a">
            Your language
          </label>
          <select
            id="quick-lang-a"
            data-testid="quick-lang-a"
            value={sourceLang}
            onChange={(e) => handleLanguageChange('a', e.target.value)}
            className="w-full min-w-0 text-ellipsis min-h-[48px] bg-white dark:bg-[#0f172a] hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
              >
                {languageLabel(lang)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            aria-label={`Swap ${langA.name} and ${langB.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#8f6814] dark:hover:text-[#d9ac48] hover:bg-white/70 dark:hover:bg-[#141f35]/80 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <label className="sr-only" htmlFor="quick-lang-b">
            Their language
          </label>
          <select
            id="quick-lang-b"
            data-testid="quick-lang-b"
            value={targetLang}
            onChange={(e) => handleLanguageChange('b', e.target.value)}
            className="w-full min-w-0 text-ellipsis min-h-[48px] bg-white dark:bg-[#0f172a] hover:border-[#c59633]/60 dark:hover:border-[#d9ac48]/55 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm sm:text-base font-display font-semibold text-[#0b1220] dark:text-white cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
          >
            {TRAVEL_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                className="bg-white dark:bg-[#0f172a] text-[#0b1220] dark:text-slate-100"
              >
                {languageLabel(lang)}
              </option>
            ))}
          </select>
        </div>

        {!needsSignIn && (
          <p className="text-xs text-slate-600 dark:text-slate-400">{secondaryHint}</p>
        )}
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
            type="button"
            data-testid="quick-mic-btn"
            disabled={signingIn}
            aria-pressed={isActive}
            aria-label={
              needsSignIn
                ? 'Sign in with Google to start live voice'
                : isActive
                  ? 'Stop live voice'
                  : `Start live voice between ${langA.name} and ${langB.name}`
            }
            onClick={handleToggleMic}
            className={`relative z-10 w-40 h-40 sm:w-48 sm:h-48 rounded-full flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-[#c59633] ${
              waveMode === 'speaking'
                ? 'bg-gradient-to-b from-[#e4ba59] to-[#c59633] text-[#0b1220] shadow-[0_0_54px_-6px_rgba(217,172,72,0.72)] ring-4 ring-[#d9ac48]/45'
                : isActive
                  ? 'bg-gradient-to-b from-[#162440] to-[#0b1220] text-white shadow-[0_0_56px_-6px_rgba(217,172,72,0.58)] ring-2 ring-[#d9ac48]'
                  : 'bg-gradient-to-b from-[#15223b] to-[#0b1220] hover:from-[#1b2b4a] hover:to-[#0d1628] text-white shadow-[0_14px_48px_-8px_rgba(197,150,51,0.42)] dark:shadow-[0_0_50px_-8px_rgba(217,172,72,0.45)] ring-2 ring-[#c59633]/75 dark:ring-[#d9ac48]/80 hover:ring-[#d9ac48]'
            }`}
          >
            {/* Keyed to replay the pulse. Re-keying the button itself would drop keyboard focus. */}
            {hapticPulseKey > 0 && (
              <span
                key={hapticPulseKey}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full animate-haptic-bump"
              />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12"
            />

            {liveState === 'connecting' || signingIn ? (
              <Loader2
                className="w-12 h-12 sm:w-14 sm:h-14 text-[#e2b95b] animate-spin"
                strokeWidth={1.75}
              />
            ) : needsSignIn ? (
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
                : needsSignIn
                  ? 'Sign in'
                  : liveState === 'connecting'
                    ? 'Starting'
                    : waveMode === 'speaking'
                      ? 'Speaking'
                      : isActive
                        ? 'Stop'
                        : 'Speak'}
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
            ) : needsSignIn ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{signingIn ? 'Opening Google sign-in…' : 'Continue with Google'}</span>
              </button>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {isEffectiveOffline
                  ? 'Your saved phrases still work.'
                  : 'Speak either language. Verba works out who is talking.'}
              </p>
            )}
          </div>

          {needsSignIn && (
            <p className="max-w-xs text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Live audio is translated by Google Gemini. Verba saves the text of your conversations to
              your account, not the audio. You can clear it at any time.
            </p>
          )}

          <div
            role="group"
            aria-label={`Quickly pair ${langA.name} with another language`}
            data-testid="quick-language-shortcuts"
            // Phones hide the shortcuts during a session to keep the live captions in view.
            className={`pt-2 w-full flex-col items-center gap-2 ${isActive ? 'hidden sm:flex' : 'flex'}`}
          >
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Pair {langA.name} with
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
                      {...textAttributes(shortcut.code)}
                      className={`text-[11px] mt-0.5 whitespace-nowrap ${
                        isSelected
                          ? 'text-[#7c580f] dark:text-[#d9ac48]'
                          : 'text-slate-600 dark:text-slate-400'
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
                  <span>Translate now</span>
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
                  Stop voice
                </button>
              )}
            </div>
          )}

          {remainingMinutes !== null && remainingMinutes > 0 && remainingMinutes < 5 && (
            <p
              role="status"
              className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-xl px-3.5 py-2"
            >
              {remainingMinutes === 1
                ? 'About 1 minute of live voice left today. Typed translation and offline packs stay available.'
                : `About ${remainingMinutes} minutes of live voice left today. Typed translation and offline packs stay available.`}
            </p>
          )}

          {statusNotice && !errorMessage && (
            <p role="status" className="text-xs text-slate-600 dark:text-slate-400">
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
                  <span>Open saved phrases</span>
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
                          ? 'text-[#7c580f] dark:text-[#d9ac48]'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {turnSrc.name} → {turnTgt.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-slate-500 dark:text-slate-400">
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
                        className={`min-h-[44px] min-w-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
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
                  <p
                    {...textAttributes(turn.targetLang)}
                    className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug"
                  >
                    {turn.translatedText}
                  </p>
                  <p
                    {...textAttributes(turn.sourceLang)}
                    className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed mt-1"
                  >
                    {turn.sourceText}
                  </p>
                  {turn.culturalNote && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {turn.culturalNote}
                    </p>
                  )}
                </article>
              );
            })}

            {(draftInput || draftOutput) && (
              <div
                className="w-full rounded-2xl border border-[#c59633]/60 dark:border-[#d9ac48]/60 bg-white dark:bg-[#111c30] px-4 sm:px-5 py-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8f6814] dark:text-[#d9ac48]">
                  <span>
                    {draftSourceLang.name} → {draftTargetLang.name} · Live
                  </span>
                </div>
                {draftInput && (
                  <p
                    {...textAttributes(draftSourceLang.code)}
                    className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed"
                  >
                    {draftInput}
                  </p>
                )}
                {draftOutput && (
                  <p
                    {...textAttributes(draftTargetLang.code)}
                    className="font-display text-base sm:text-lg font-semibold text-[#0b1220] dark:text-white leading-snug"
                  >
                    {draftOutput}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1 px-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{recentTurns.length} {recentTurns.length === 1 ? 'turn' : 'turns'} in this conversation</span>
              <button
                type="button"
                onClick={onOpenInterpret}
                className="min-h-[44px] px-2 font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open full transcript</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-5 text-xs text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={onOpenInterpret}
              className="min-h-[44px] px-2 inline-flex items-center gap-1 hover:text-[#0b1220] dark:hover:text-white transition-colors cursor-pointer"
            >
              <span>Full interpreter</span>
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
