import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPronunciationGuide } from '../lib/apiClient';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import type { HapticCue } from '../utils/haptics';
import {
  finalizeLiveDraftTurns,
  upsertLiveDraftTurn,
  type ConversationTurn,
  type SpeakerSide,
} from '../utils/interpreterState';
import {
  getLanguageByCode,
  usesNonLatinScript,
  type ConversationTone,
  type VoicePreset,
} from '../utils/languages';
import type { TranslationDelayPreset } from '../utils/speechTurnGate';
import { currentTimeLabel } from '../utils/turns';
import { useLiveSession, type LiveSpeakerMode } from './useLiveSession';
import { useOfflineSpeech } from './useOfflineSpeech';

export function useInterpreterLive(options: {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  tone?: ConversationTone;
  effectiveOffline: boolean;
  downloadedCodes: string[];
  isAuthenticated: boolean;
  onSignIn: () => void;
  onStopPlayback: () => void;
  onHaptic: (cue: HapticCue) => void;
  onUpdateTurns: (updater: (prev: ConversationTurn[]) => ConversationTurn[]) => void;
}) {
  const {
    sourceLang,
    targetLang,
    voicePreset,
    delayPreset,
    tone = 'polite',
    effectiveOffline,
    downloadedCodes,
    isAuthenticated,
    onSignIn,
    onStopPlayback,
    onHaptic,
    onUpdateTurns,
  } = options;

  const [detectedLiveSide, setDetectedLiveSide] = useState<SpeakerSide>('a');
  const [missingOfflinePackPrompt, setMissingOfflinePackPrompt] = useState(false);

  const autoDetectedSideRef = useRef<SpeakerSide>('a');
  const autoInputBufferRef = useRef('');
  const langRef = useRef({ sourceLang, targetLang });
  const requestedPronunciationIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    langRef.current = { sourceLang, targetLang };
  }, [sourceLang, targetLang]);

  const live = useLiveSession({ delayPreset, isAuthenticated, onHaptic });

  const reportError = useCallback(
    (msg: string, missingPack = false) => {
      setMissingOfflinePackPrompt(missingPack);
      live.setErrorMessage(msg);
    },
    [live],
  );

  const clearAllErrors = useCallback(() => {
    live.clearError();
    setMissingOfflinePackPrompt(false);
  }, [live]);

  const appendTurn = useCallback(
    (turn: ConversationTurn) => onUpdateTurns((prev) => [...prev, turn]),
    [onUpdateTurns],
  );

  const finalizeAndEnrichDrafts = useCallback(() => {
    const candidates: { id: string; text: string; targetLang: string }[] = [];
    onUpdateTurns((prev) => {
      for (const turn of prev) {
        if (
          turn.isLiveDraft &&
          !turn.pronunciation &&
          !requestedPronunciationIdsRef.current.has(turn.id) &&
          turn.translatedText.trim().length > 0 &&
          usesNonLatinScript(turn.targetLang, turn.translatedText)
        ) {
          requestedPronunciationIdsRef.current.add(turn.id);
          candidates.push({
            id: turn.id,
            text: turn.translatedText.trim(),
            targetLang: turn.targetLang,
          });
        }
      }
      return finalizeLiveDraftTurns(prev);
    });

    if (!effectiveOffline && isAuthenticated && candidates.length > 0) {
      for (const candidate of candidates) {
        const langName = getLanguageByCode(candidate.targetLang).name;
        void fetchPronunciationGuide({ text: candidate.text, langName }).then((pronunciation) => {
          if (!pronunciation) return;
          onUpdateTurns((prev) =>
            prev.map((turn) =>
              turn.id === candidate.id && !turn.pronunciation
                ? { ...turn, pronunciation }
                : turn,
            ),
          );
        });
      }
    }
  }, [effectiveOffline, isAuthenticated, onUpdateTurns]);

  const offlineSpeech = useOfflineSpeech({
    sourceLang,
    targetLang,
    voicePreset,
    downloadedCodes,
    onAppendTurn: appendTurn,
    onDetectedSide: setDetectedLiveSide,
    onError: reportError,
    onHaptic,
  });

  const activeSpeaker = live.activeMode ?? offlineSpeech.activeMode;

  const stopAllLive = useCallback(
    (announceHaptic = false) => {
      offlineSpeech.stop();
      live.stop({ announceHaptic });
      autoInputBufferRef.current = '';
      finalizeAndEnrichDrafts();
    },
    [finalizeAndEnrichDrafts, live, offlineSpeech],
  );

  const toggleLiveSpeaker = useCallback(
    async (mode: LiveSpeakerMode) => {
      clearAllErrors();
      if (activeSpeaker === mode || live.connectingMode === mode) {
        stopAllLive(true);
        return;
      }
      stopAllLive(false);
      onStopPlayback();

      if (effectiveOffline) {
        offlineSpeech.start(mode);
        return;
      }
      if (!isAuthenticated) {
        onHaptic('buttonTap');
        onSignIn();
        return;
      }

      const isAuto = mode === 'auto';
      const sessionSource = mode === 'b' ? targetLang : sourceLang;
      const sessionTarget = mode === 'b' ? sourceLang : targetLang;
      autoDetectedSideRef.current = 'a';
      autoInputBufferRef.current = '';
      setDetectedLiveSide(mode === 'b' ? 'b' : 'a');

      const resolvePair = (side: SpeakerSide) =>
        isAuto
          ? {
              from: side === 'a' ? langRef.current.sourceLang : langRef.current.targetLang,
              to: side === 'a' ? langRef.current.targetLang : langRef.current.sourceLang,
            }
          : { from: sessionSource, to: sessionTarget };

      await live.start({
        mode,
        sourceLang: sessionSource,
        targetLang: sessionTarget,
        voicePreset,
        tone,
        autoDetect: isAuto,
        onInputTranscript: (text) => {
          let side: SpeakerSide = mode === 'b' ? 'b' : 'a';
          if (isAuto) {
            autoInputBufferRef.current = `${autoInputBufferRef.current} ${text}`.trim();
            side = detectSpeakerSideFromTranscript(
              autoInputBufferRef.current,
              langRef.current.sourceLang,
              langRef.current.targetLang,
              autoDetectedSideRef.current,
            );
            autoDetectedSideRef.current = side;
            setDetectedLiveSide(side);
          }
          const pair = resolvePair(side);
          onUpdateTurns((prev) =>
            upsertLiveDraftTurn(prev, {
              speaker: side,
              sourceLang: pair.from,
              targetLang: pair.to,
              inputDelta: text,
              timestamp: currentTimeLabel(),
              tone,
            }),
          );
        },
        onOutputTranscript: (text) => {
          const side: SpeakerSide = isAuto ? autoDetectedSideRef.current : mode === 'b' ? 'b' : 'a';
          const pair = resolvePair(side);
          onUpdateTurns((prev) =>
            upsertLiveDraftTurn(prev, {
              speaker: side,
              sourceLang: pair.from,
              targetLang: pair.to,
              outputDelta: text,
              timestamp: currentTimeLabel(),
              tone,
            }),
          );
        },
        onTurnComplete: () => {
          autoInputBufferRef.current = '';
          finalizeAndEnrichDrafts();
        },
        onEnded: () => {
          autoInputBufferRef.current = '';
          finalizeAndEnrichDrafts();
        },
        onIdleTimeout: () => {
          live.setErrorMessage(
            'The microphone turned off after 90 seconds of silence. Start again when you are ready.',
          );
        },
      });
    },
    [
      activeSpeaker,
      clearAllErrors,
      effectiveOffline,
      finalizeAndEnrichDrafts,
      isAuthenticated,
      live,
      offlineSpeech,
      onHaptic,
      onSignIn,
      onStopPlayback,
      onUpdateTurns,
      sourceLang,
      stopAllLive,
      targetLang,
      tone,
      voicePreset,
    ],
  );

  return {
    live,
    offlineSpeaking: offlineSpeech.speaking,
    activeSpeaker,
    detectedLiveSide,
    missingOfflinePackPrompt,
    reportError,
    clearAllErrors,
    appendTurn,
    stopAllLive,
    toggleLiveSpeaker,
  };
}
