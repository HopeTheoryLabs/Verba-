import { useCallback, useEffect, useState } from 'react';
import { playTravelTts, stopActiveTts } from '../lib/tts';
import type { HapticCue } from '../utils/haptics';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';

export function useTurnActions(options: {
  voicePreset: VoicePreset;
  preferOffline: boolean;
  onError: (message: string) => void;
  onClearError: () => void;
  onHaptic: (cue: HapticCue) => void;
}) {
  const { voicePreset, preferOffline, onError, onClearError, onHaptic } = options;
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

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

  return { playingTurnId, copiedTurnId, playTurn, copyTurn, stopPlayback };
}
