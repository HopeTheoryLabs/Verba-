import { useCallback, useEffect, useState } from 'react';
import { authPostJson } from '../lib/apiClient';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import type { HapticCue } from '../utils/haptics';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';
import { translateOffline } from '../utils/offlinePacks';

export function useTurnActions(options: {
  voicePreset: VoicePreset;
  preferOffline: boolean;
  effectiveOffline?: boolean;
  downloadedCodes?: string[];
  isAuthenticated?: boolean;
  onUpdateTurn?: (turnId: string, updater: (turn: ConversationTurn) => ConversationTurn) => void;
  onError: (message: string) => void;
  onClearError: () => void;
  onHaptic: (cue: HapticCue) => void;
}) {
  const {
    voicePreset,
    preferOffline,
    effectiveOffline = false,
    downloadedCodes = [],
    isAuthenticated = false,
    onUpdateTurn,
    onError,
    onClearError,
    onHaptic,
  } = options;
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [flippingTurnId, setFlippingTurnId] = useState<string | null>(null);

  useEffect(() => () => stopActiveTts(), []);

  const stopPlayback = useCallback(() => {
    stopActiveTts();
    setPlayingTurnId(null);
  }, []);

  const playTurn = useCallback(
    async (turn: ConversationTurn) => {
      if (!turn.translatedText.trim()) return;
      if (playingTurnId === turn.id) {
        stopActiveTts();
        setPlayingTurnId(null);
        onHaptic('playbackEnd');
        return;
      }
      setPlayingTurnId(turn.id);
      onClearError();
      onHaptic('playbackStart');
      try {
        await playTravelTts({
          text: turn.translatedText,
          bcp47: getLanguageByCode(turn.targetLang).bcp47,
          voice: voicePreset,
          preferOffline,
        });
      } catch (err) {
        onHaptic('error');
        onError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
      } finally {
        setPlayingTurnId((current) => (current === turn.id ? null : current));
        onHaptic('playbackEnd');
      }
    },
    [onClearError, onError, onHaptic, playingTurnId, preferOffline, voicePreset],
  );

  const copyTurn = useCallback(
    async (turn: ConversationTurn) => {
      try {
        await navigator.clipboard.writeText(turn.translatedText);
        setCopiedTurnId(turn.id);
        onHaptic('buttonTap');
        window.setTimeout(() => setCopiedTurnId(null), 1500);
      } catch {
        onError('Could not copy to clipboard.');
      }
    },
    [onError, onHaptic],
  );

  /** One-tap language-detection correction: re-translates sourceText in the opposite direction. */
  const flipTurnDirection = useCallback(
    async (turn: ConversationTurn) => {
      if (!onUpdateTurn || flippingTurnId === turn.id || !turn.sourceText.trim()) return;
      const nextSourceLang = turn.targetLang;
      const nextTargetLang = turn.sourceLang;
      const nextSpeaker = turn.speaker === 'a' ? 'b' : 'a';

      setFlippingTurnId(turn.id);
      onClearError();
      onHaptic('buttonTap');

      try {
        if (effectiveOffline || !isAuthenticated) {
          const match = translateOffline({
            text: turn.sourceText,
            sourceLang: nextSourceLang,
            targetLang: nextTargetLang,
            downloadedCodes,
          });
          if (!match) {
            onError('Could not re-translate in the opposite direction offline.');
            return;
          }
          onUpdateTurn(turn.id, (prev) => ({
            ...prev,
            speaker: nextSpeaker,
            sourceLang: nextSourceLang,
            targetLang: nextTargetLang,
            translatedText: match.translatedText,
          }));
          return;
        }

        const data = await authPostJson<{
          translatedText: string;
          pronunciation?: string;
          briefNote?: string;
        }>('/api/translate/quick', {
          text: turn.sourceText,
          sourceLang: nextSourceLang,
          targetLang: nextTargetLang,
        });
        onUpdateTurn(turn.id, (prev) => ({
          ...prev,
          speaker: nextSpeaker,
          sourceLang: nextSourceLang,
          targetLang: nextTargetLang,
          translatedText: data.translatedText,
          culturalNote:
            [data.pronunciation, data.briefNote].filter(Boolean).join(' · ') || prev.culturalNote,
        }));
      } catch (err) {
        onHaptic('error');
        onError(err instanceof Error ? err.message : 'Unable to flip translation direction.');
      } finally {
        setFlippingTurnId((current) => (current === turn.id ? null : current));
      }
    },
    [
      downloadedCodes,
      effectiveOffline,
      flippingTurnId,
      isAuthenticated,
      onClearError,
      onError,
      onHaptic,
      onUpdateTurn,
    ],
  );

  return {
    playingTurnId,
    copiedTurnId,
    flippingTurnId,
    playTurn,
    copyTurn,
    flipTurnDirection,
    stopPlayback,
  };
}
