import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FlipVertical2,
  Hand,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Square,
  Timer,
  Trash2,
  Vibrate,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { authPostJson } from '../lib/apiClient';
import { createLiveBridge, type LiveAudioBridge } from '../lib/live';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import {
  detectSpeakerSideFromTranscript,
  translateOfflineAutoDetect,
} from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import {
  finalizeLiveDraftTurns,
  upsertLiveDraftTurn,
  type ConversationTurn,
  type SpeakerSide,
} from '../utils/interpreterState';
import {
  getLanguageByCode,
  languageLabel,
  textAttributes,
  TRAVEL_LANGUAGES,
  VOICE_OPTIONS,
  type VoicePreset,
} from '../utils/languages';
import {
  getOfflinePackByLang,
  getQuickPhrasesForPair,
  translateOffline,
  type DynamicQuickPhrase,
} from '../utils/offlinePacks';
import {
  getDelayPresetMeta,
  TRANSLATION_DELAY_PRESETS,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { createOfflineTurn, createTurn, currentTimeLabel, isApproximateTurn } from '../utils/turns';
import { Dialog } from './Dialog';
import { SoundWaveVisualizer, VoiceStatusAnnouncer, type WaveMode } from './SoundWaveVisualizer';

type LiveSpeakerMode = SpeakerSide | 'auto';
type TypedSpeakerMode = SpeakerSide | 'auto';

interface InterpreterViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
  faceToFace: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  downloadedCodes: string[];
  turns: ConversationTurn[];
  isAuthenticated: boolean;
  authReady: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onChangeDelayPreset: (preset: TranslationDelayPreset) => void;
  onToggleHaptics: () => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onOpenOfflinePacks: () => void;
  onClearHistory: () => Promise<void>;
  onUpdateTurns: (updater: (prev: ConversationTurn[]) => ConversationTurn[]) => void;
}

interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
      };
    };
    length: number;
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getBrowserSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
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

export function InterpreterView({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  hapticsEnabled,
  faceToFace,
  offlineMode,
  deviceOnline,
  downloadedCodes,
  turns,
  isAuthenticated,
  authReady,
  signingIn,
  onSignIn,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onChangeVoicePreset,
  onChangeDelayPreset,
  onToggleHaptics,
  onToggleFaceToFace,
  onToggleOfflineMode,
  onOpenOfflinePacks,
  onClearHistory,
  onUpdateTurns,
}: InterpreterViewProps) {
  const [activeSpeaker, setActiveSpeaker] = useState<LiveSpeakerMode | null>(null);
  const [connectingSpeaker, setConnectingSpeaker] = useState<LiveSpeakerMode | null>(null);
  const [detectedLiveSide, setDetectedLiveSide] = useState<SpeakerSide>('a');
  const [muted, setMuted] = useState(false);
  const [reconnectingMsg, setReconnectingMsg] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [outputPlaying, setOutputPlaying] = useState(false);
  const [outputLevel, setOutputLevel] = useState(0);
  const [gateSnapshot, setGateSnapshot] = useState<SpeechGateSnapshot>(DEFAULT_GATE_SNAPSHOT);
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [remainingMinutes, setRemainingMinutes] = useState<number | null>(null);
  const [missingOfflinePackPrompt, setMissingOfflinePackPrompt] = useState(false);

  const [typedText, setTypedText] = useState('');
  const [typedSpeaker, setTypedSpeaker] = useState<TypedSpeakerMode>('auto');
  const [isTranslatingText, setIsTranslatingText] = useState(false);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeSpeakerRef = useRef<LiveSpeakerMode | null>(null);
  const autoDetectedSideRef = useRef<SpeakerSide>('a');
  const autoInputBufferRef = useRef<string>('');
  const sourceLangRef = useRef(sourceLang);
  const targetLangRef = useRef(targetLang);
  const hapticsEnabledRef = useRef(hapticsEnabled);
  const wasOutputPlayingRef = useRef(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevTurnCountRef = useRef(turns.length);

  useEffect(() => {
    sourceLangRef.current = sourceLang;
    targetLangRef.current = targetLang;
    hapticsEnabledRef.current = hapticsEnabled;
  }, [sourceLang, targetLang, hapticsEnabled]);

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const effectiveOffline = offlineMode || !deviceOnline;

  const fireHaptic = useCallback((cue: HapticCue) => {
    triggerHapticCue(cue, {
      enabled: hapticsEnabledRef.current,
      onVisualPulse: () => {
        setHapticPulseKey((prev) => prev + 1);
      },
    });
  }, []);

  useEffect(() => {
    bridgeRef.current?.setDelayPreset(delayPreset);
  }, [delayPreset]);

  useEffect(() => {
    if (turns.length > prevTurnCountRef.current) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    prevTurnCountRef.current = turns.length;
  }, [turns.length]);

  useEffect(() => {
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
      speechRecRef.current?.stop();
      speechRecRef.current = null;
      stopActiveTts();
    };
  }, []);

  const stopLiveSession = (triggerFeedback = false) => {
    const hadSession = Boolean(activeSpeakerRef.current || connectingSpeaker);
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }
    activeSpeakerRef.current = null;
    autoInputBufferRef.current = '';
    wasOutputPlayingRef.current = false;
    setActiveSpeaker(null);
    setConnectingSpeaker(null);
    setMuted(false);
    setReconnectingMsg(null);
    setMicLevel(0);
    setOutputLevel(0);
    setOutputPlaying(false);
    setGateSnapshot(DEFAULT_GATE_SNAPSHOT);
    if (triggerFeedback && hadSession) {
      fireHaptic('recordingStop');
    }
    onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    bridgeRef.current?.setMuted(nextMuted);
    if (nextMuted) setMicLevel(0);
    fireHaptic('buttonTap');
  };

  const handleInterruptSpeech = () => {
    bridgeRef.current?.interruptPlayback();
    stopActiveTts();
    setOutputPlaying(false);
    setOutputLevel(0);
    setPlayingTurnId(null);
    fireHaptic('buttonTap');
  };

  const handleCommitNow = () => {
    const committed = bridgeRef.current?.commitCurrentTurn();
    if (committed) {
      fireHaptic('turnCommitted');
    }
  };

  const handleExportTranscript = () => {
    const lines = turns.map((t) => {
      const from = getLanguageByCode(t.sourceLang).name;
      const to = getLanguageByCode(t.targetLang).name;
      return `[${t.timestamp}] ${from} → ${to}\n${t.sourceText}\n${t.translatedText}\n`;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `verba-${sourceLang}-${targetLang}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    fireHaptic('buttonTap');
  };

  const startOfflineVoiceRecognition = (mode: LiveSpeakerMode) => {
    const Ctor = getBrowserSpeechRecognition();
    if (!Ctor) {
      fireHaptic('error');
      setLiveError(
        'This browser cannot recognise speech offline. Type a phrase below instead.',
      );
      return;
    }

    const fromCode = mode === 'b' ? targetLang : sourceLang;
    const toCode = mode === 'b' ? sourceLang : targetLang;

    try {
      const rec = new Ctor();
      rec.lang = getLanguageByCode(fromCode).bcp47;
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const result = event.results[lastIdx];
        if (!result?.isFinal) return;
        const spokenText = result[0]?.transcript?.trim();
        if (!spokenText) return;

        let resolvedSide: SpeakerSide = mode === 'b' ? 'b' : 'a';
        let resolvedFrom = fromCode;
        let resolvedTo = toCode;
        let match = null;

        if (mode === 'auto') {
          const autoMatch = translateOfflineAutoDetect({
            text: spokenText,
            langA: sourceLangRef.current,
            langB: targetLangRef.current,
            downloadedCodes,
          });
          if (autoMatch) {
            resolvedSide = autoMatch.speaker;
            resolvedFrom = autoMatch.sourceLang;
            resolvedTo = autoMatch.targetLang;
            match = autoMatch.match;
          }
        } else {
          match = translateOffline({
            text: spokenText,
            sourceLang: fromCode,
            targetLang: toCode,
            downloadedCodes,
          });
        }

        if (!match) {
          const missingPack =
            (sourceLangRef.current !== 'en' && !downloadedCodes.includes(sourceLangRef.current)) ||
            (targetLangRef.current !== 'en' && !downloadedCodes.includes(targetLangRef.current));
          setMissingOfflinePackPrompt(missingPack);
          fireHaptic('error');
          setLiveError(
            missingPack
              ? 'Add the offline pack for this language to use saved phrases.'
              : 'No saved phrase means exactly that. Try a keyword such as “doctor” or “ticket”, or go online.',
          );
          return;
        }

        setDetectedLiveSide(resolvedSide);
        setLiveError(null);
        setMissingOfflinePackPrompt(false);
        fireHaptic('turnCommitted');
        onUpdateTurns((prev) => [
          ...prev,
          createOfflineTurn(spokenText, match, {
            speaker: resolvedSide,
            sourceLang: resolvedFrom,
            targetLang: resolvedTo,
          }),
        ]);
        // Only read out exactly what was said. An approximate match waits for the user to check it.
        if (!match.isExact) return;
        setOutputPlaying(true);
        void playTravelTts({
          text: match.translatedText,
          bcp47: getLanguageByCode(resolvedTo).bcp47,
          voice: voicePreset,
          preferOffline: true,
          onStart: () => fireHaptic('playbackStart'),
        })
          .catch(() => undefined)
          .finally(() => {
            setOutputPlaying(false);
            fireHaptic('playbackEnd');
          });
      };
      rec.onerror = (ev) => {
        fireHaptic('error');
        setLiveError(
          ev.error === 'not-allowed'
            ? 'Microphone permission was denied. Allow mic access or type below.'
            : `Offline speech recognition stopped (${ev.error}). You can still type phrases below.`,
        );
        stopLiveSession(false);
      };
      rec.onend = () => {
        if (speechRecRef.current === rec) {
          speechRecRef.current = null;
          activeSpeakerRef.current = null;
          setActiveSpeaker(null);
        }
      };

      speechRecRef.current = rec;
      activeSpeakerRef.current = mode;
      setActiveSpeaker(mode);
      setLiveError(null);
      fireHaptic('recordingStart');
      rec.start();
    } catch {
      fireHaptic('error');
      setLiveError('Could not start browser speech recognition in offline mode.');
    }
  };

  const toggleLiveSpeaker = async (mode: LiveSpeakerMode) => {
    setLiveError(null);
    setMissingOfflinePackPrompt(false);

    if (activeSpeakerRef.current === mode || connectingSpeaker === mode) {
      stopLiveSession(true);
      return;
    }

    stopLiveSession(false);
    stopActiveTts();
    setPlayingTurnId(null);

    if (effectiveOffline) {
      startOfflineVoiceRecognition(mode);
      return;
    }

    if (!isAuthenticated) {
      fireHaptic('buttonTap');
      onSignIn();
      return;
    }

    const isAuto = mode === 'auto';
    const sessionSource = mode === 'b' ? targetLang : sourceLang;
    const sessionTarget = mode === 'b' ? sourceLang : targetLang;

    activeSpeakerRef.current = mode;
    autoDetectedSideRef.current = 'a';
    autoInputBufferRef.current = '';
    setDetectedLiveSide(mode === 'b' ? 'b' : 'a');
    setConnectingSpeaker(mode);
    setReconnectingMsg(null);
    fireHaptic('recordingStart');

    const bridge = createLiveBridge();
    bridgeRef.current = bridge;

    try {
      await bridge.start(
        {
          sourceLang: sessionSource,
          targetLang: sessionTarget,
          autoDetect: isAuto,
          voicePreset,
          delayPreset,
        },
        {
          onReady: () => {
            setConnectingSpeaker(null);
            setActiveSpeaker(mode);
            setReconnectingMsg(null);
          },
          onSpeechGateChange: (snapshot) => {
            setGateSnapshot(snapshot);
          },
          onTurnCommitted: () => {
            fireHaptic('turnCommitted');
          },
          onInputTranscript: (text) => {
            if (isAuto) {
              autoInputBufferRef.current = `${autoInputBufferRef.current} ${text}`.trim();
              const detectedSide = detectSpeakerSideFromTranscript(
                autoInputBufferRef.current,
                sourceLangRef.current,
                targetLangRef.current,
                autoDetectedSideRef.current,
              );
              autoDetectedSideRef.current = detectedSide;
              setDetectedLiveSide(detectedSide);
              const fromCode =
                detectedSide === 'a' ? sourceLangRef.current : targetLangRef.current;
              const toCode =
                detectedSide === 'a' ? targetLangRef.current : sourceLangRef.current;
              onUpdateTurns((prev) =>
                upsertLiveDraftTurn(prev, {
                  speaker: detectedSide,
                  sourceLang: fromCode,
                  targetLang: toCode,
                  inputDelta: text,
                  timestamp: currentTimeLabel(),
                }),
              );
              return;
            }
            onUpdateTurns((prev) =>
              upsertLiveDraftTurn(prev, {
                speaker: mode,
                sourceLang: sessionSource,
                targetLang: sessionTarget,
                inputDelta: text,
                timestamp: currentTimeLabel(),
              }),
            );
          },
          onOutputTranscript: (text) => {
            if (isAuto) {
              const side = autoDetectedSideRef.current;
              const fromCode = side === 'a' ? sourceLangRef.current : targetLangRef.current;
              const toCode = side === 'a' ? targetLangRef.current : sourceLangRef.current;
              onUpdateTurns((prev) =>
                upsertLiveDraftTurn(prev, {
                  speaker: side,
                  sourceLang: fromCode,
                  targetLang: toCode,
                  outputDelta: text,
                  timestamp: currentTimeLabel(),
                }),
              );
              return;
            }
            onUpdateTurns((prev) =>
              upsertLiveDraftTurn(prev, {
                speaker: mode,
                sourceLang: sessionSource,
                targetLang: sessionTarget,
                outputDelta: text,
                timestamp: currentTimeLabel(),
              }),
            );
          },
          onTurnComplete: () => {
            autoInputBufferRef.current = '';
            onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
          },
          onMicLevel: setMicLevel,
          onOutputLevel: setOutputLevel,
          onOutputPlayingChange: (playing) => {
            setOutputPlaying(playing);
            if (playing && !wasOutputPlayingRef.current) {
              fireHaptic('playbackStart');
            } else if (!playing && wasOutputPlayingRef.current) {
              fireHaptic('playbackEnd');
            }
            wasOutputPlayingRef.current = playing;
          },
          onReconnecting: (reason) => setReconnectingMsg(reason),
          onReconnected: () => setReconnectingMsg(null),
          onQuotaUpdate: (minutes) => setRemainingMinutes(minutes),
          onIdleTimeout: () => {
            setLiveError('The microphone turned off after 90 seconds of silence. Start again when you are ready.');
            stopLiveSession(true);
          },
          onError: (message) => {
            fireHaptic('error');
            setLiveError(message);
            stopLiveSession(false);
          },
          onClose: () => stopLiveSession(false),
        },
      );
    } catch (err) {
      if (bridgeRef.current !== bridge) return; // Stopped or restarted meanwhile.
      fireHaptic('error');
      setLiveError(err instanceof Error ? err.message : 'Live audio could not start.');
      stopLiveSession(false);
    }
  };

  const handleQuickTranslateSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = typedText.trim();
    if (!cleaned || isTranslatingText) return;

    setIsTranslatingText(true);
    setLiveError(null);
    setMissingOfflinePackPrompt(false);

    if (effectiveOffline) {
      let resolvedSide: SpeakerSide = typedSpeaker === 'b' ? 'b' : 'a';
      let resolvedFrom = typedSpeaker === 'b' ? targetLang : sourceLang;
      let resolvedTo = typedSpeaker === 'b' ? sourceLang : targetLang;
      let match = null;

      if (typedSpeaker === 'auto') {
        const autoMatch = translateOfflineAutoDetect({
          text: cleaned,
          langA: sourceLang,
          langB: targetLang,
          downloadedCodes,
        });
        if (autoMatch) {
          resolvedSide = autoMatch.speaker;
          resolvedFrom = autoMatch.sourceLang;
          resolvedTo = autoMatch.targetLang;
          match = autoMatch.match;
        }
      } else {
        match = translateOffline({
          text: cleaned,
          sourceLang: resolvedFrom,
          targetLang: resolvedTo,
          downloadedCodes,
        });
      }

      if (match) {
        const turn = createOfflineTurn(cleaned, match, {
          speaker: resolvedSide,
          sourceLang: resolvedFrom,
          targetLang: resolvedTo,
        });
        onUpdateTurns((prev) => [...prev, turn]);
        setTypedText('');
        fireHaptic('turnCommitted');
      } else {
        const missingPack =
          (sourceLang !== 'en' && !downloadedCodes.includes(sourceLang)) ||
          (targetLang !== 'en' && !downloadedCodes.includes(targetLang));
        setMissingOfflinePackPrompt(missingPack);
        fireHaptic('error');
        setLiveError(
          missingPack
            ? 'Add the offline pack for this language to use saved phrases, or go online.'
            : 'No saved phrase means exactly that. Try a keyword such as “doctor” or “ticket”, or go online.',
        );
      }
      setIsTranslatingText(false);
      return;
    }

    if (!isAuthenticated) {
      setIsTranslatingText(false);
      fireHaptic('buttonTap');
      onSignIn();
      return;
    }

    const isAutoTyped = typedSpeaker === 'auto';
    const guessedSide: SpeakerSide = isAutoTyped
      ? detectSpeakerSideFromTranscript(cleaned, sourceLang, targetLang, 'a')
      : typedSpeaker;
    const fromCode = guessedSide === 'b' ? targetLang : sourceLang;
    const toCode = guessedSide === 'b' ? sourceLang : targetLang;

    try {
      const data = await authPostJson<{
        translatedText: string;
        pronunciation?: string;
        briefNote?: string;
      }>('/api/translate/quick', {
        text: cleaned,
        sourceLang: fromCode,
        targetLang: toCode,
      });

      const newTurn = createTurn({
        speaker: guessedSide,
        sourceLang: fromCode,
        targetLang: toCode,
        sourceText: cleaned,
        translatedText: data.translatedText,
        culturalNote: [data.pronunciation, data.briefNote].filter(Boolean).join(' · '),
      });
      onUpdateTurns((prev) => [...prev, newTurn]);
      setTypedText('');
      fireHaptic('turnCommitted');
    } catch (err) {
      fireHaptic('error');
      setLiveError(err instanceof Error ? err.message : 'Unable to translate message.');
    } finally {
      setIsTranslatingText(false);
    }
  };

  const handlePlayTurn = async (turn: ConversationTurn) => {
    if (!turn.translatedText.trim()) return;
    if (playingTurnId === turn.id) {
      stopActiveTts();
      setPlayingTurnId(null);
      fireHaptic('playbackEnd');
      return;
    }
    setPlayingTurnId(turn.id);
    setLiveError(null);
    fireHaptic('playbackStart');
    try {
      await playTravelTts({
        text: turn.translatedText,
        bcp47: getLanguageByCode(turn.targetLang).bcp47,
        voice: voicePreset,
        preferOffline: effectiveOffline || !isAuthenticated,
      });
    } catch (err) {
      fireHaptic('error');
      setLiveError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
    } finally {
      setPlayingTurnId((current) => (current === turn.id ? null : current));
      fireHaptic('playbackEnd');
    }
  };

  const handleCopyTurn = async (turn: ConversationTurn) => {
    try {
      await navigator.clipboard.writeText(turn.translatedText);
      setCopiedTurnId(turn.id);
      fireHaptic('buttonTap');
      window.setTimeout(() => setCopiedTurnId(null), 1500);
    } catch {
      setLiveError('Could not copy to clipboard.');
    }
  };

  const handleTapQuickPhrase = (phrase: DynamicQuickPhrase) => {
    const newTurn = createTurn({
      speaker: 'a',
      sourceLang: phrase.sourceLang,
      targetLang: phrase.targetLang,
      sourceText: phrase.sourceText,
      translatedText: phrase.translatedText,
      culturalNote: phrase.culturalNote,
    });
    onUpdateTurns((prev) => [...prev, newTurn]);
    fireHaptic('buttonTap');
  };

  const quickPhrases = getQuickPhrasesForPair(sourceLang, targetLang, 6);

  const latestTurn = turns[turns.length - 1] ?? null;
  const topPartnerText = latestTurn
    ? latestTurn.speaker === 'a'
      ? latestTurn.translatedText
      : latestTurn.sourceText
    : `Ready in ${langB.name}`;
  const bottomUserText = latestTurn
    ? latestTurn.speaker === 'a'
      ? latestTurn.sourceText
      : latestTurn.translatedText
    : 'Tap Start hands-free, then speak';

  const isAutoLive = activeSpeaker === 'auto' || connectingSpeaker === 'auto';
  const hasPackForPair =
    Boolean(getOfflinePackByLang(sourceLang) && downloadedCodes.includes(sourceLang)) ||
    Boolean(getOfflinePackByLang(targetLang) && downloadedCodes.includes(targetLang));

  // Derive live SoundWaveVisualizer state cleanly from playback, turn-delay gate, and mic capture
  const isAnyPlaybackActive = outputPlaying || Boolean(playingTurnId);
  const liveWaveMode: WaveMode = isAnyPlaybackActive
    ? 'speaking'
    : !activeSpeaker || muted
      ? 'idle'
      : effectiveOffline
        ? 'recording'
        : gateSnapshot.phase;

  const liveWaveLabel = isAnyPlaybackActive
    ? 'Voice playback active'
    : !activeSpeaker
      ? `Ready · ${delayMeta.label}`
      : muted
        ? 'Microphone muted'
        : gateSnapshot.phase === 'recording'
          ? delayPreset === 'manual'
            ? 'Recording. Tap Translate now when you finish'
            : 'Recording speech...'
          : gateSnapshot.phase === 'waiting_pause'
            ? `Pause detected · translating in ${(gateSnapshot.pauseRemainingMs / 1000).toFixed(1)}s`
            : gateSnapshot.phase === 'translating'
              ? 'Translating completed phrase...'
              : 'Listening for speech...';

  const liveWaveSublabel = isAnyPlaybackActive
    ? 'The microphone is paused while the voice plays'
    : !activeSpeaker
      ? delayMeta.description
      : muted
        ? 'Unmute to resume capturing speech'
        : gateSnapshot.ambientQuality === 'noisy'
          ? 'Noisy place: hold the phone closer'
          : gateSnapshot.phase === 'waiting_pause'
            ? 'Keep talking, or tap Translate now'
            : delayPreset === 'manual'
              ? 'Nothing is sent until you tap Translate now'
              : `Auto-translates after ${delayMeta.shortLabel} of silence`;

  const liveWaveLevel = isAnyPlaybackActive
    ? Math.max(0.55, outputLevel)
    : activeSpeaker && !muted
      ? micLevel
      : 0;

  const handleConfirmClear = async () => {
    setIsClearing(true);
    stopLiveSession(false);
    await onClearHistory();
    setIsClearing(false);
    setConfirmingClear(false);
  };

  return (
    <div className="space-y-5">
      <VoiceStatusAnnouncer mode={liveWaveMode} />

      {confirmingClear && (
        <Dialog
          title={isAuthenticated ? 'Delete all saved conversations?' : 'Clear this conversation?'}
          onClose={() => setConfirmingClear(false)}
        >
          <p>
            {isAuthenticated
              ? 'This removes every conversation saved to your account, on all your devices. It cannot be undone.'
              : 'This removes the conversation from this device. It cannot be undone.'}
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmingClear(false)}
              className="min-h-[44px] cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Keep it
            </button>
            <button
              type="button"
              disabled={isClearing}
              onClick={() => void handleConfirmClear()}
              className="min-h-[44px] cursor-pointer rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {isClearing ? 'Deleting…' : isAuthenticated ? 'Delete all' : 'Clear conversation'}
            </button>
          </div>
        </Dialog>
      )}

      {!isAuthenticated && authReady && !effectiveOffline && (
        <div
          role="region"
          aria-label="Sign in required for live translation"
          className="rounded-2xl border border-[#c59633]/40 dark:border-[#d9ac48]/35 bg-[#c59633]/[0.07] dark:bg-[#d9ac48]/[0.08] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#8f6814] dark:text-[#d9ac48] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold text-[#0b1220] dark:text-white">
                Sign in with Google for live voice &amp; text translation
              </p>
              <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5">
                Audio is translated by Google Gemini. Verba saves the text to your account, not the
                audio. Saved phrases work without signing in.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {/* Control Strip: Language Pair, Voice Output, Translation Timing, Dual-View, Haptics & Offline */}
      <section
        aria-label="Interpreter controls"
        className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 transition-colors"
      >
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[1fr_auto_1fr_170px_190px] lg:items-end lg:gap-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 lg:contents">
            <div className="min-w-0">
              <label
                htmlFor="source-language-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Your language
              </label>
              <select
                id="source-language-select"
                value={sourceLang}
                onChange={(e) => {
                  stopLiveSession(false);
                  onChangeSourceLang(e.target.value);
                }}
                className="w-full min-h-[44px] px-2.5 sm:px-3.5 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                stopLiveSession(false);
                onSwapLanguages();
                fireHaptic('buttonTap');
              }}
              aria-label={`Swap ${langA.name} and ${langB.name}`}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#c59633]"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <label
                htmlFor="target-language-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Their language
              </label>
              <select
                id="target-language-select"
                value={targetLang}
                onChange={(e) => {
                  stopLiveSession(false);
                  onChangeTargetLang(e.target.value);
                }}
                className="w-full min-h-[44px] px-2.5 sm:px-3.5 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:contents">
            <div className="min-w-0">
              <label
                htmlFor="voice-preset-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Voice
              </label>
              <select
                id="voice-preset-select"
                value={voicePreset}
                onChange={(e) => onChangeVoicePreset(e.target.value as VoicePreset)}
                className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="translation-delay-select"
                className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                <Timer className="w-3.5 h-3.5 text-[#8f6814] dark:text-[#d9ac48] shrink-0" />
                <span className="truncate">When to translate</span>
              </label>
              <select
                id="translation-delay-select"
                value={delayPreset}
                onChange={(e) => {
                  onChangeDelayPreset(e.target.value as TranslationDelayPreset);
                  fireHaptic('buttonTap');
                }}
                className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
              >
                {TRANSLATION_DELAY_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Mode & Session Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleFaceToFace();
                fireHaptic('buttonTap');
              }}
              aria-pressed={faceToFace}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                faceToFace
                  ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                  : 'bg-white dark:bg-[#141f35] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span>Dual-View</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopLiveSession(false);
                onToggleOfflineMode();
                fireHaptic('buttonTap');
              }}
              aria-pressed={offlineMode}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                effectiveOffline
                  ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                  : 'bg-white dark:bg-[#141f35] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
              }`}
            >
              {effectiveOffline ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : (
                <Wifi className="w-3.5 h-3.5" />
              )}
              <span>{effectiveOffline ? 'Offline Mode' : 'Online'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextEnabled = !hapticsEnabled;
                onToggleHaptics();
                if (nextEnabled) {
                  triggerHapticCue('buttonTap', {
                    enabled: true,
                    onVisualPulse: () => setHapticPulseKey((prev) => prev + 1),
                  });
                }
              }}
              aria-pressed={hapticsEnabled}
              data-testid="haptics-toggle-btn"
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                hapticsEnabled
                  ? 'bg-amber-50 dark:bg-amber-500/15 text-[#8f6814] dark:text-[#d9ac48] border-amber-200 dark:border-amber-500/35'
                  : 'bg-white dark:bg-[#141f35] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
              }`}
            >
              <Vibrate className="w-3.5 h-3.5" />
              <span>{hapticsEnabled ? 'Haptics On' : 'Haptics Off'}</span>
            </button>

            {effectiveOffline && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[#8f6814] dark:text-[#d9ac48] hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
              >
                {hasPackForPair
                  ? `${downloadedCodes.length} pack${downloadedCodes.length === 1 ? '' : 's'} ready`
                  : 'Download offline packs'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={turns.length === 0}
              onClick={handleExportTranscript}
              aria-label="Export conversation transcript as text file"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              disabled={turns.length === 0}
              onClick={() => {
                setConfirmingClear(true);
                fireHaptic('buttonTap');
              }}
              aria-label="Clear conversation history"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </section>

      {remainingMinutes !== null && remainingMinutes > 0 && remainingMinutes < 5 && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
        >
          {remainingMinutes === 1
            ? 'About 1 minute of live voice left today. Typed translation and offline packs stay available.'
            : `About ${remainingMinutes} minutes of live voice left today. Typed translation and offline packs stay available.`}
        </div>
      )}

      {reconnectingMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
        >
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>{reconnectingMsg}</span>
        </div>
      )}

      {liveError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{liveError}</span>
          <div className="flex items-center gap-3 shrink-0">
            {missingOfflinePackPrompt && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="text-xs font-semibold text-[#0b1220] dark:text-[#d9ac48] underline"
              >
                Open Offline Packs
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLiveError(null);
                setMissingOfflinePackPrompt(false);
              }}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Dual-View 180° Face-to-Face Split Mode */}
      {faceToFace ? (
        <section
          aria-label="Dual-View face-to-face split interpreter"
          data-testid="dual-view-stage"
          className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
        >
          {/* Partner Side (Rotated 180° for across-the-table reading) */}
          <div
            data-testid="dual-view-top-panel"
            className="rotate-180 bg-[#0b1220] text-white p-6 sm:p-8 min-h-[220px] flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
              <span className="font-semibold text-[#d9ac48]">
                {languageLabel(langB)}
              </span>
              <SoundWaveVisualizer
                mode={liveWaveMode}
                level={liveWaveLevel}
                accent="light"
                label={liveWaveLabel}
                barCount={12}
                compact
                hapticPulseKey={hapticPulseKey}
              />
            </div>
            <p
              {...textAttributes(latestTurn ? targetLang : 'en')}
              className="font-display text-2xl sm:text-3xl font-bold leading-snug text-white"
            >
              {topPartnerText}
            </p>
          </div>

          {/* Center Controls */}
          <div className="bg-slate-50 dark:bg-[#141f35] border-y border-slate-200 dark:border-slate-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleLiveSpeaker('auto')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                  isAutoLive
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220]'
                }`}
              >
                {isAutoLive ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    <span>Stop hands-free</span>
                  </>
                ) : (
                  <>
                    <Radio className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
                    <span>Start hands-free</span>
                  </>
                )}
              </button>

              {activeSpeaker && gateSnapshot.canCommitNow && (
                <button
                  type="button"
                  onClick={handleCommitNow}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] text-[#0b1220] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Translate now</span>
                </button>
              )}

              {activeSpeaker && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {muted ? (
                    <MicOff className="w-4 h-4 text-red-600 dark:text-red-400" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  <span>{muted ? 'Muted' : 'Mute'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  stopLiveSession(false);
                  onSwapLanguages();
                  fireHaptic('buttonTap');
                }}
                aria-label="Swap Dual-View languages"
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-[#1c2a42] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleFaceToFace();
                  fireHaptic('buttonTap');
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-[#1c2a42] text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Exit Dual-View
              </button>
            </div>
          </div>

          {/* Your Upright Side */}
          <div
            data-testid="dual-view-bottom-panel"
            className="bg-white dark:bg-[#0f172a] p-6 sm:p-8 min-h-[220px] flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {languageLabel(langA)}
              </span>
              {latestTurn && (
                <button
                  type="button"
                  onClick={() => void handlePlayTurn(latestTurn)}
                  className="inline-flex items-center gap-1.5 font-medium text-[#8f6814] dark:text-[#d9ac48] hover:underline"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{playingTurnId === latestTurn.id ? 'Stop audio' : 'Play audio'}</span>
                </button>
              )}
            </div>
            <p
              {...textAttributes(latestTurn ? sourceLang : 'en')}
              className="font-display text-2xl sm:text-3xl font-bold leading-snug text-slate-900 dark:text-white"
            >
              {bottomUserText}
            </p>
            {gateSnapshot.phase === 'waiting_pause' && (
              <div className="h-1.5 w-full rounded-full bg-amber-100 dark:bg-amber-950/70 overflow-hidden">
                <div
                  className="h-full bg-[#c59633] dark:bg-[#d9ac48] transition-all duration-100 rounded-full"
                  style={{ width: `${Math.round(gateSnapshot.pauseProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </section>
      ) : (
        /* Standard Two-Column Layout: Live Interpreter + One-Tap Phrases */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Live Voice + Conversation Stream (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Voice Controls Card */}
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
                      ? 'Offline: using the saved phrases in your language packs.'
                      : `${delayMeta.description}`}
                  </p>
                </div>

                {(activeSpeaker || isAnyPlaybackActive) && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeSpeaker && gateSnapshot.canCommitNow && (
                      <button
                        type="button"
                        onClick={handleCommitNow}
                        data-testid="translate-now-btn"
                        className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#c59633] hover:bg-[#b58626] text-[#0b1220] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Translate now</span>
                      </button>
                    )}
                    {activeSpeaker && (
                      <button
                        type="button"
                        onClick={handleToggleMute}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                          muted
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                            : 'bg-white dark:bg-[#141f35] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
                        }`}
                      >
                        {muted ? (
                          <MicOff className="w-3.5 h-3.5" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" />
                        )}
                        <span>{muted ? 'Unmute' : 'Mute'}</span>
                      </button>
                    )}
                    {isAnyPlaybackActive && (
                      <button
                        type="button"
                        onClick={handleInterruptSpeech}
                        className="min-h-[44px] px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Hand className="w-3.5 h-3.5" />
                        <span>Stop voice</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Animated Live Audio Wave Visualizer (Recording, Pause Delay Countdown & Voice Playback) */}
              <SoundWaveVisualizer
                mode={liveWaveMode}
                level={liveWaveLevel}
                label={liveWaveLabel}
                sublabel={liveWaveSublabel}
                pauseProgress={gateSnapshot.pauseProgress}
                hapticPulseKey={hapticPulseKey}
              />

              {/* Primary CTA: Hands-Free Auto-Detect */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void toggleLiveSpeaker('auto')}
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
                      <span>Connecting…</span>
                    </>
                  ) : activeSpeaker === 'auto' ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      <span>
                        Stop hands-free · hearing{' '}
                        {detectedLiveSide === 'a' ? langA.name : langB.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <Radio className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
                      <span>
                        Start hands-free
                      </span>
                    </>
                  )}
                </button>

                {/* Manual Directional Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleLiveSpeaker('a')}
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
                        ? 'Connecting…'
                        : activeSpeaker === 'a'
                          ? `Stop ${langA.name}`
                          : `Speak ${langA.name}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleLiveSpeaker('b')}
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
                        ? 'Connecting…'
                        : activeSpeaker === 'b'
                          ? `Stop ${langB.name}`
                          : `Speak ${langB.name}`}
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Conversation Transcript Feed */}
            <section
              aria-label="Conversation transcript"
              className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
            >
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Live Conversation
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {turns.length} {turns.length === 1 ? 'turn' : 'turns'}
                </span>
              </div>

              <div
                data-testid="conversation-feed"
                role="log"
                aria-label="Conversation"
                tabIndex={0}
                className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto px-5"
              >
                {turns.length === 0 ? (
                  <div className="py-12 text-center space-y-1">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Start speaking or type a phrase below
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Translations appear here in real time with one-tap voice playback.
                    </p>
                  </div>
                ) : (
                  turns.map((turn) => {
                    const fromLang = getLanguageByCode(turn.sourceLang);
                    const toLang = getLanguageByCode(turn.targetLang);
                    const isPlayingThis = playingTurnId === turn.id;
                    return (
                      <article key={turn.id} className="py-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {fromLang.name} → {toLang.name}
                          </span>
                          <span className="font-mono">{turn.timestamp}</span>
                        </div>

                        <p
                          {...textAttributes(turn.targetLang)}
                          className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug"
                        >
                          {turn.translatedText || '…'}
                        </p>
                        <p
                          {...textAttributes(turn.sourceLang)}
                          className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                        >
                          {turn.sourceText}
                        </p>

                        {turn.culturalNote && (
                          <p
                            className={
                              isApproximateTurn(turn)
                                ? 'rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
                                : 'text-xs text-slate-500 dark:text-slate-400'
                            }
                          >
                            {turn.culturalNote}
                          </p>
                        )}

                        <div className="pt-1 flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={!turn.translatedText.trim()}
                            onClick={() => void handlePlayTurn(turn)}
                            aria-label={
                              isPlayingThis
                                ? `Stop ${toLang.name} audio`
                                : `Play “${turn.sourceText}” in ${toLang.name}`
                            }
                            className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
                              isPlayingThis
                                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-[#8f6814] dark:text-[#d9ac48] font-semibold'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
                            }`}
                          >
                            {isPlayingThis ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </>
                            )}
                          </button>

                          {isPlayingThis && (
                            <SoundWaveVisualizer
                              mode="speaking"
                              level={0.68}
                              label="Speaking"
                              barCount={10}
                              compact
                              hapticPulseKey={hapticPulseKey}
                            />
                          )}

                          <button
                            type="button"
                            disabled={!turn.translatedText.trim()}
                            onClick={() => void handleCopyTurn(turn)}
                            aria-label={`Copy ${toLang.name} translation`}
                            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2a42] inline-flex items-center gap-1.5 disabled:opacity-45"
                          >
                            {copiedTurnId === turn.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
                <div ref={feedEndRef} />
              </div>

              {/* Quick Type-to-Translate Composer */}
              <form
                onSubmit={(e) => void handleQuickTranslateSubmit(e)}
                className="p-4 bg-slate-50 dark:bg-[#141f35] border-t border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Input:</span>
                  {(['auto', 'a', 'b'] as const).map((mode) => {
                    const label =
                      mode === 'auto' ? 'Auto' : mode === 'a' ? langA.name : langB.name;
                    const active = typedSpeaker === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTypedSpeaker(mode)}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220]'
                            : 'bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="quick-translate-input" className="sr-only">
                    Type a phrase to translate
                  </label>
                  <input
                    id="quick-translate-input"
                    type="text"
                    value={typedText}
                    maxLength={1500}
                    dir="auto"
                    onChange={(e) => setTypedText(e.target.value)}
                    placeholder={
                      effectiveOffline
                        ? 'Type a keyword, such as doctor…'
                        : `Type ${langA.name} or ${langB.name}…`
                    }
                    className="flex-1 min-h-[44px] px-3.5 py-2 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
                  />
                  <button
                    type="submit"
                    disabled={!typedText.trim() || isTranslatingText}
                    aria-label="Translate typed phrase"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                  >
                    <Send className="w-4 h-4 text-[#d9ac48] dark:text-[#0b1220]" />
                    <span>{isTranslatingText ? 'Translating…' : 'Translate'}</span>
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* One-Tap Essential Phrases Sidebar (4 cols) */}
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
                  onClick={() => handleTapQuickPhrase(phrase)}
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
                    className="text-sm text-slate-600 dark:text-slate-400 leading-snug"
                  >
                    {phrase.translatedText}
                  </p>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
