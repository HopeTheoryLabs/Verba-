import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  LiveAudioBridge,
  playTravelTts,
  stopActiveTts,
  unlockSharedAudioContext,
} from '../lib/audioBridge';
import { fetchWithSession } from '../lib/sessionClient';
import {
  detectSpeakerSideFromTranscript,
  translateOfflineAutoDetect,
} from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import {
  finalizeLiveDraftTurns,
  upsertLiveDraftTurn,
  type ConversationTurn,
  type OneTapPhraseItem,
  type SpeakerSide,
} from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';
import {
  translateOfflineWithPacks,
  type OfflineLanguagePack,
} from '../utils/offlinePacks';
import {
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';

export type LiveSpeakerMode = SpeakerSide | 'auto';
export type TypedSpeakerMode = SpeakerSide | 'auto';

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

const DEFAULT_GATE_SNAPSHOT: SpeechGateSnapshot = {
  phase: 'listening',
  pauseRemainingMs: 1200,
  pauseTotalMs: 1200,
  pauseProgress: 0,
  bufferedChunks: 0,
  canCommitNow: false,
  noiseFloor: 0.01,
};

export interface UseLiveInterpreterParams {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
  effectiveOffline: boolean;
  installedPacks: Record<string, OfflineLanguagePack>;
  onUpdateTurns: Dispatch<SetStateAction<ConversationTurn[]>>;
  onToggleFaceToFace: () => void;
}

export function useLiveInterpreter({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  hapticsEnabled,
  effectiveOffline,
  installedPacks,
  onUpdateTurns,
  onToggleFaceToFace,
}: UseLiveInterpreterParams) {
  const [activeSpeaker, setActiveSpeaker] = useState<LiveSpeakerMode | null>(null);
  const [connectingSpeaker, setConnectingSpeaker] = useState<LiveSpeakerMode | null>(null);
  const [detectedLiveSide, setDetectedLiveSide] = useState<SpeakerSide>('a');
  const [muted, setMuted] = useState(false);
  const [reconnectingMsg, setReconnectingMsg] = useState<string | null>(null);
  const [outputPlaying, setOutputPlaying] = useState(false);
  const [gateSnapshot, setGateSnapshot] = useState<SpeechGateSnapshot>(DEFAULT_GATE_SNAPSHOT);
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [missingOfflinePackPrompt, setMissingOfflinePackPrompt] = useState(false);
  const [srAnnouncement, setSrAnnouncement] = useState('');

  const [typedText, setTypedText] = useState('');
  const [typedSpeaker, setTypedSpeaker] = useState<TypedSpeakerMode>('auto');
  const [isTranslatingText, setIsTranslatingText] = useState(false);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

  // Mutable refs for 60fps audio level visualization (zero React re-renders on audio frames!)
  const liveWaveLevelRef = useRef<number>(0);
  const micLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const activeSpeakerRef = useRef<LiveSpeakerMode | null>(null);
  const autoDetectedSideRef = useRef<SpeakerSide>('a');
  const autoInputBufferRef = useRef<string>('');
  const sourceLangRef = useRef(sourceLang);
  const targetLangRef = useRef(targetLang);
  const hapticsEnabledRef = useRef(hapticsEnabled);
  const wasOutputPlayingRef = useRef(false);
  const lastPhaseRef = useRef<string>('idle');

  useEffect(() => {
    sourceLangRef.current = sourceLang;
    targetLangRef.current = targetLang;
    hapticsEnabledRef.current = hapticsEnabled;
  }, [sourceLang, targetLang, hapticsEnabled]);

  const fireHaptic = useCallback((cue: HapticCue) => {
    triggerHapticCue(cue, {
      enabled: hapticsEnabledRef.current,
      onVisualPulse: () => {
        setHapticPulseKey((prev) => prev + 1);
      },
    });
  }, []);

  const announce = useCallback((message: string) => {
    setSrAnnouncement('');
    window.setTimeout(() => setSrAnnouncement(message), 30);
  }, []);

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

  const syncWaveLevelRef = useCallback((isPlaying: boolean, isMuted: boolean, hasSpeaker: boolean) => {
    if (isPlaying) {
      liveWaveLevelRef.current = Math.max(0.55, outputLevelRef.current);
    } else if (hasSpeaker && !isMuted) {
      liveWaveLevelRef.current = micLevelRef.current;
    } else {
      liveWaveLevelRef.current = 0;
    }
  }, []);

  const stopLiveSession = useCallback(
    (triggerFeedback = false) => {
      const hadSession = Boolean(activeSpeakerRef.current || bridgeRef.current);
      bridgeRef.current?.stop();
      bridgeRef.current = null;
      activeSpeakerRef.current = null;
      autoInputBufferRef.current = '';
      wasOutputPlayingRef.current = false;
      micLevelRef.current = 0;
      outputLevelRef.current = 0;
      liveWaveLevelRef.current = 0;
      setActiveSpeaker(null);
      setConnectingSpeaker(null);
      setMuted(false);
      setReconnectingMsg(null);
      setOutputPlaying(false);
      setGateSnapshot(DEFAULT_GATE_SNAPSHOT);
      if (triggerFeedback && hadSession) {
        fireHaptic('recordingStop');
        announce('Live interpreter stopped.');
      }
      onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
    },
    [announce, fireHaptic, onUpdateTurns],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      bridgeRef.current?.setMuted(next);
      if (next) {
        micLevelRef.current = 0;
        liveWaveLevelRef.current = 0;
      }
      fireHaptic('buttonTap');
      announce(next ? 'Microphone muted.' : 'Microphone unmuted.');
      return next;
    });
  }, [announce, fireHaptic]);

  const handleInterruptSpeech = useCallback(() => {
    bridgeRef.current?.interruptPlayback();
    stopActiveTts();
    outputLevelRef.current = 0;
    liveWaveLevelRef.current = 0;
    setOutputPlaying(false);
    setPlayingTurnId(null);
    fireHaptic('buttonTap');
    announce('Voice playback stopped.');
  }, [announce, fireHaptic]);

  const handleCommitNow = useCallback(() => {
    const committed = bridgeRef.current?.commitCurrentTurn();
    if (committed) {
      fireHaptic('turnCommitted');
      announce('Translating phrase.');
    }
  }, [announce, fireHaptic]);

  const toggleLiveSpeaker = useCallback(
    async (mode: LiveSpeakerMode) => {
      // Unlock shared AudioContext synchronously inside click handler for iOS Safari
      unlockSharedAudioContext();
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
        fireHaptic('error');
        const hasAnyPack = Boolean(installedPacks[sourceLang] || installedPacks[targetLang]);
        setMissingOfflinePackPrompt(!hasAnyPack);
        setLiveError(
          hasAnyPack
            ? 'Live streaming voice requires internet. Type a phrase below or tap an Offline Pack phrase for instant translation & voice playback.'
            : 'You are offline. Download a language pack in Offline Packs to translate and speak phrases without internet.',
        );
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

      const bridge = new LiveAudioBridge();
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
              announce('Live interpreter ready and listening.');
            },
            onSpeechGateChange: (snapshot) => {
              setGateSnapshot(snapshot);
              if (snapshot.phase !== lastPhaseRef.current) {
                lastPhaseRef.current = snapshot.phase;
                if (snapshot.phase === 'translating') {
                  announce('Translating.');
                }
              }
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
                    timestamp: nowTimeLabel(),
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
                  timestamp: nowTimeLabel(),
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
                    timestamp: nowTimeLabel(),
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
                  timestamp: nowTimeLabel(),
                }),
              );
            },
            onTurnComplete: () => {
              autoInputBufferRef.current = '';
              onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
              announce('Translation received.');
            },
            onMicLevel: (lvl) => {
              micLevelRef.current = lvl;
              syncWaveLevelRef(wasOutputPlayingRef.current, false, true);
            },
            onOutputLevel: (lvl) => {
              outputLevelRef.current = lvl;
              syncWaveLevelRef(true, false, true);
            },
            onOutputPlayingChange: (playing) => {
              setOutputPlaying(playing);
              if (playing && !wasOutputPlayingRef.current) {
                fireHaptic('playbackStart');
              } else if (!playing && wasOutputPlayingRef.current) {
                fireHaptic('playbackEnd');
              }
              wasOutputPlayingRef.current = playing;
              syncWaveLevelRef(playing, false, true);
            },
            onReconnecting: (reason) => setReconnectingMsg(reason),
            onReconnected: () => {
              setReconnectingMsg(null);
              announce('Connection restored.');
            },
            onIdleTimeout: () => {
              setLiveError('Live mic paused after 90 seconds of silence.');
              stopLiveSession(true);
            },
            onError: (message) => {
              fireHaptic('error');
              setLiveError(message);
              setConnectingSpeaker(null);
              setActiveSpeaker(null);
              setReconnectingMsg(null);
              activeSpeakerRef.current = null;
              liveWaveLevelRef.current = 0;
            },
            onClose: () => {
              setConnectingSpeaker(null);
              setActiveSpeaker(null);
              setMuted(false);
              setReconnectingMsg(null);
              setOutputPlaying(false);
              setGateSnapshot(DEFAULT_GATE_SNAPSHOT);
              activeSpeakerRef.current = null;
              liveWaveLevelRef.current = 0;
              onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
            },
          },
        );
      } catch (err) {
        fireHaptic('error');
        setLiveError(err instanceof Error ? err.message : 'Unable to start live audio.');
        stopLiveSession(false);
      }
    },
    [
      announce,
      connectingSpeaker,
      delayPreset,
      effectiveOffline,
      fireHaptic,
      installedPacks,
      onUpdateTurns,
      sourceLang,
      stopLiveSession,
      syncWaveLevelRef,
      targetLang,
      voicePreset,
    ],
  );

  const translateTypedPhrase = useCallback(
    async (rawText: string, explicitDirection?: { fromCode: string; toCode: string; side: SpeakerSide }) => {
      const cleaned = rawText.trim();
      if (!cleaned || isTranslatingText) return;

      setIsTranslatingText(true);
      setLiveError(null);
      setMissingOfflinePackPrompt(false);

      if (effectiveOffline) {
        let resolvedSide: SpeakerSide = explicitDirection?.side ?? (typedSpeaker === 'b' ? 'b' : 'a');
        let resolvedFrom = explicitDirection?.fromCode ?? (typedSpeaker === 'b' ? targetLang : sourceLang);
        let resolvedTo = explicitDirection?.toCode ?? (typedSpeaker === 'b' ? sourceLang : targetLang);
        let match = null;

        if (!explicitDirection && typedSpeaker === 'auto') {
          const autoMatch = translateOfflineAutoDetect({
            text: cleaned,
            langA: sourceLang,
            langB: targetLang,
            packsByCode: installedPacks,
          });
          if (autoMatch) {
            resolvedSide = autoMatch.speaker;
            resolvedFrom = autoMatch.sourceLang;
            resolvedTo = autoMatch.targetLang;
            match = autoMatch.match;
          }
        } else {
          match = translateOfflineWithPacks({
            text: cleaned,
            sourceLang: resolvedFrom,
            targetLang: resolvedTo,
            packsByCode: installedPacks,
          });
        }

        if (match) {
          const newTurn: ConversationTurn = {
            id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            speaker: resolvedSide,
            sourceLang: resolvedFrom,
            targetLang: resolvedTo,
            sourceText: cleaned,
            translatedText: match.translatedText,
            timestamp: nowTimeLabel(),
            culturalNote:
              [
                match.pronunciation,
                match.note,
                typedSpeaker === 'auto' ? 'Auto-detected · Offline pack' : 'Offline pack',
              ]
                .filter(Boolean)
                .join(' · ') || 'Offline pack',
          };
          onUpdateTurns((prev) => [...prev, newTurn]);
          setTypedText('');
          fireHaptic('turnCommitted');
          announce('Offline translation ready.');
        } else {
          const missingPack =
            (sourceLang !== 'en' && !installedPacks[sourceLang]) ||
            (targetLang !== 'en' && !installedPacks[targetLang]);
          setMissingOfflinePackPrompt(missingPack);
          fireHaptic('error');
          setLiveError(
            missingPack
              ? 'Download the offline language pack for this pair in Offline Packs, or switch Online.'
              : 'No offline pack match found for that phrase. Try emergency, medical, business, or transit keywords, or switch Online.',
          );
        }
        setIsTranslatingText(false);
        return;
      }

      const isAutoTyped = !explicitDirection && typedSpeaker === 'auto';
      const guessedSide: SpeakerSide = explicitDirection
        ? explicitDirection.side
        : typedSpeaker === 'auto'
          ? detectSpeakerSideFromTranscript(cleaned, sourceLang, targetLang, 'a')
          : typedSpeaker;
      const fromCode = explicitDirection?.fromCode ?? (guessedSide === 'b' ? targetLang : sourceLang);
      const toCode = explicitDirection?.toCode ?? (guessedSide === 'b' ? sourceLang : targetLang);

      try {
        const res = await fetchWithSession('/api/translate/quick', {
          method: 'POST',
          body: JSON.stringify({
            text: cleaned,
            sourceLang: fromCode,
            targetLang: toCode,
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || 'Translation request failed.');
        }
        const data = (await res.json()) as {
          translatedText: string;
          pronunciation?: string;
          briefNote?: string;
        };

        const newTurn: ConversationTurn = {
          id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          speaker: guessedSide,
          sourceLang: fromCode,
          targetLang: toCode,
          sourceText: cleaned,
          translatedText: data.translatedText,
          timestamp: nowTimeLabel(),
          culturalNote: [
            isAutoTyped ? `Auto-detected ${getLanguageByCode(fromCode).name}` : null,
            data.pronunciation,
            data.briefNote,
          ]
            .filter(Boolean)
            .join(' · '),
        };
        onUpdateTurns((prev) => [...prev, newTurn]);
        setTypedText('');
        fireHaptic('turnCommitted');
        announce('Translation ready.');
      } catch (err) {
        fireHaptic('error');
        setLiveError(err instanceof Error ? err.message : 'Unable to translate message.');
      } finally {
        setIsTranslatingText(false);
      }
    },
    [
      announce,
      effectiveOffline,
      fireHaptic,
      installedPacks,
      isTranslatingText,
      onUpdateTurns,
      sourceLang,
      targetLang,
      typedSpeaker,
    ],
  );

  const handleTapOneTapPhrase = useCallback(
    async (phrase: OneTapPhraseItem) => {
      if (phrase.requiresLiveTranslation && !phrase.translatedText) {
        await translateTypedPhrase(phrase.sourceText, {
          fromCode: phrase.sourceLang,
          toCode: phrase.targetLang,
          side: 'a',
        });
        return;
      }
      const newTurn: ConversationTurn = {
        id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker: 'a',
        sourceLang: phrase.sourceLang,
        targetLang: phrase.targetLang,
        sourceText: phrase.sourceText,
        translatedText: phrase.translatedText,
        timestamp: nowTimeLabel(),
        culturalNote: phrase.culturalNote,
      };
      onUpdateTurns((prev) => [...prev, newTurn]);
      fireHaptic('buttonTap');
    },
    [fireHaptic, onUpdateTurns, translateTypedPhrase],
  );

  const handlePlayTurn = useCallback(
    async (turn: ConversationTurn) => {
      if (!turn.translatedText.trim()) return;
      unlockSharedAudioContext();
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
        const lang = getLanguageByCode(turn.targetLang);
        await playTravelTts({
          text: turn.translatedText,
          langCode: lang.code,
          bcp47: lang.bcp47,
          voice: voicePreset,
          preferOffline: effectiveOffline,
        });
      } catch (err) {
        fireHaptic('error');
        setLiveError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
      } finally {
        setPlayingTurnId((current) => (current === turn.id ? null : current));
        fireHaptic('playbackEnd');
      }
    },
    [effectiveOffline, fireHaptic, playingTurnId, voicePreset],
  );

  const handleCopyTurn = useCallback(
    async (turn: ConversationTurn) => {
      try {
        await navigator.clipboard.writeText(turn.translatedText);
        setCopiedTurnId(turn.id);
        fireHaptic('buttonTap');
        announce('Translation copied to clipboard.');
        window.setTimeout(() => setCopiedTurnId(null), 1500);
      } catch {
        setLiveError('Could not copy to clipboard.');
      }
    },
    [announce, fireHaptic],
  );

  // Power-user keyboard shortcuts (ignored while typing in inputs/selects)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || ev.metaKey || ev.ctrlKey || ev.altKey) {
        return;
      }
      if (ev.key === 'm' || ev.key === 'M') {
        if (activeSpeakerRef.current) {
          ev.preventDefault();
          handleToggleMute();
        }
      } else if (ev.key === 'd' || ev.key === 'D') {
        ev.preventDefault();
        onToggleFaceToFace();
        fireHaptic('buttonTap');
      } else if (ev.key === 'Enter' && activeSpeakerRef.current && gateSnapshot.canCommitNow) {
        ev.preventDefault();
        handleCommitNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireHaptic, gateSnapshot.canCommitNow, handleCommitNow, handleToggleMute, onToggleFaceToFace]);

  return {
    activeSpeaker,
    connectingSpeaker,
    detectedLiveSide,
    muted,
    reconnectingMsg,
    outputPlaying,
    gateSnapshot,
    hapticPulseKey,
    liveError,
    setLiveError,
    missingOfflinePackPrompt,
    setMissingOfflinePackPrompt,
    srAnnouncement,
    typedText,
    setTypedText,
    typedSpeaker,
    setTypedSpeaker,
    isTranslatingText,
    playingTurnId,
    copiedTurnId,
    liveWaveLevelRef,
    fireHaptic,
    stopLiveSession,
    handleToggleMute,
    handleInterruptSpeech,
    handleCommitNow,
    toggleLiveSpeaker,
    translateTypedPhrase,
    handleTapOneTapPhrase,
    handlePlayTurn,
    handleCopyTurn,
  };
}
