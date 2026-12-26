import { useCallback, useEffect, useRef, useState } from 'react';
import { playTravelTts } from '../lib/tts';
import { translateOfflineAutoDetect } from '../utils/bilingualAutoDetect';
import type { HapticCue } from '../utils/haptics';
import type { ConversationTurn, SpeakerSide } from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';
import { translateOffline } from '../utils/offlinePacks';
import { createOfflineTurn } from '../utils/turns';
import type { LiveSpeakerMode } from './useLiveSession';

interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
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

export function useOfflineSpeech(options: {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  downloadedCodes: string[];
  onAppendTurn: (turn: ConversationTurn) => void;
  onDetectedSide: (side: SpeakerSide) => void;
  onError: (message: string, missingPack?: boolean) => void;
  onHaptic: (cue: HapticCue) => void;
}) {
  const {
    sourceLang,
    targetLang,
    voicePreset,
    downloadedCodes,
    onAppendTurn,
    onDetectedSide,
    onError,
    onHaptic,
  } = options;
  const [activeMode, setActiveMode] = useState<LiveSpeakerMode | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const langRef = useRef({ sourceLang, targetLang });

  useEffect(() => {
    langRef.current = { sourceLang, targetLang };
  }, [sourceLang, targetLang]);

  const stop = useCallback(() => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recRef.current = null;
    }
    setActiveMode(null);
    setSpeaking(false);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(
    (mode: LiveSpeakerMode) => {
      const Ctor = getBrowserSpeechRecognition();
      if (!Ctor) {
        onHaptic('error');
        onError('This browser cannot recognise speech offline. Type a phrase below instead.');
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
          const result = event.results[event.results.length - 1];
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
              langA: langRef.current.sourceLang,
              langB: langRef.current.targetLang,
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
              (langRef.current.sourceLang !== 'en' &&
                !downloadedCodes.includes(langRef.current.sourceLang)) ||
              (langRef.current.targetLang !== 'en' &&
                !downloadedCodes.includes(langRef.current.targetLang));
            onHaptic('error');
            onError(
              missingPack
                ? 'Add the offline pack for this language to use saved phrases.'
                : 'No saved phrase means exactly that. Try a keyword such as “doctor” or “ticket”, or go online.',
              missingPack,
            );
            return;
          }

          onDetectedSide(resolvedSide);
          onHaptic('turnCommitted');
          onAppendTurn(
            createOfflineTurn(spokenText, match, {
              speaker: resolvedSide,
              sourceLang: resolvedFrom,
              targetLang: resolvedTo,
            }),
          );
          if (!match.isExact) return;
          setSpeaking(true);
          void playTravelTts({
            text: match.translatedText,
            bcp47: getLanguageByCode(resolvedTo).bcp47,
            voice: voicePreset,
            preferOffline: true,
            onStart: () => onHaptic('playbackStart'),
          })
            .catch(() => undefined)
            .finally(() => {
              setSpeaking(false);
              onHaptic('playbackEnd');
            });
        };
        rec.onerror = (ev) => {
          onHaptic('error');
          onError(
            ev.error === 'not-allowed'
              ? 'Microphone permission was denied. Allow mic access or type below.'
              : `Offline speech recognition stopped (${ev.error}). You can still type phrases below.`,
          );
          stop();
        };
        rec.onend = () => {
          if (recRef.current === rec) {
            recRef.current = null;
            setActiveMode(null);
          }
        };

        recRef.current = rec;
        setActiveMode(mode);
        onHaptic('recordingStart');
        rec.start();
      } catch {
        onHaptic('error');
        onError('Could not start browser speech recognition in offline mode.');
      }
    },
    [
      downloadedCodes,
      onAppendTurn,
      onDetectedSide,
      onError,
      onHaptic,
      sourceLang,
      stop,
      targetLang,
      voicePreset,
    ],
  );

  return { activeMode, speaking, start, stop };
}
