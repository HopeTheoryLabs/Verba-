import { useState, type FormEvent } from 'react';
import type { TypedSpeakerMode } from '../components/ConversationFeed';
import { authPostJson } from '../lib/apiClient';
import {
  detectSpeakerSideFromTranscript,
  translateOfflineAutoDetect,
} from '../utils/bilingualAutoDetect';
import type { HapticCue } from '../utils/haptics';
import type { ConversationTurn, SpeakerSide } from '../utils/interpreterState';
import type { ConversationTone } from '../utils/languages';
import { translateOffline } from '../utils/offlinePacks';
import { createOfflineTurn, createTurn } from '../utils/turns';

export function useTypedTranslate(options: {
  sourceLang: string;
  targetLang: string;
  tone?: ConversationTone;
  effectiveOffline: boolean;
  downloadedCodes: string[];
  isAuthenticated: boolean;
  onSignIn: () => void;
  onAppendTurn: (turn: ConversationTurn) => void;
  onError: (message: string, missingPack?: boolean) => void;
  onClearError: () => void;
  onHaptic: (cue: HapticCue) => void;
}) {
  const {
    sourceLang,
    targetLang,
    tone = 'polite',
    effectiveOffline,
    downloadedCodes,
    isAuthenticated,
    onSignIn,
    onAppendTurn,
    onError,
    onClearError,
    onHaptic,
  } = options;

  const [typedText, setTypedText] = useState('');
  const [typedSpeaker, setTypedSpeaker] = useState<TypedSpeakerMode>('auto');
  const [isTranslating, setIsTranslating] = useState(false);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleaned = typedText.trim();
    if (!cleaned || isTranslating) return;

    setIsTranslating(true);
    onClearError();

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
        onAppendTurn(
          createOfflineTurn(cleaned, match, {
            speaker: resolvedSide,
            sourceLang: resolvedFrom,
            targetLang: resolvedTo,
          }),
        );
        setTypedText('');
        onHaptic('turnCommitted');
      } else {
        const missingPack =
          (sourceLang !== 'en' && !downloadedCodes.includes(sourceLang)) ||
          (targetLang !== 'en' && !downloadedCodes.includes(targetLang));
        onHaptic('error');
        onError(
          missingPack
            ? 'Add the offline pack for this language to use saved phrases, or go online.'
            : 'No saved phrase means exactly that. Try a keyword such as “doctor” or “ticket”, or go online.',
          missingPack,
        );
      }
      setIsTranslating(false);
      return;
    }

    if (!isAuthenticated) {
      setIsTranslating(false);
      onHaptic('buttonTap');
      onSignIn();
      return;
    }

    const guessedSide: SpeakerSide =
      typedSpeaker === 'auto'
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
        tone,
      });

      onAppendTurn(
        createTurn({
          speaker: guessedSide,
          sourceLang: fromCode,
          targetLang: toCode,
          sourceText: cleaned,
          translatedText: data.translatedText,
          pronunciation: data.pronunciation?.trim() || undefined,
          culturalNote: data.briefNote?.trim() || undefined,
          tone,
        }),
      );
      setTypedText('');
      onHaptic('turnCommitted');
    } catch (err) {
      onHaptic('error');
      onError(err instanceof Error ? err.message : 'Unable to translate message.');
    } finally {
      setIsTranslating(false);
    }
  };

  return { typedText, setTypedText, typedSpeaker, setTypedSpeaker, isTranslating, submit };
}
