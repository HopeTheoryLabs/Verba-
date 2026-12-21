import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  Copy,
  Download,
  FlipVertical2,
  Lightbulb,
  Mic,
  MicOff,
  Save,
  Send,
  Square,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { LiveAudioBridge, playTravelTts, stopActiveTts } from '../lib/audioBridge';
import {
  finalizeLiveDraftTurns,
  upsertLiveDraftTurn,
  type ConversationTurn,
  type CulturalAnalysis,
  type SavedPhraseItem,
  type SpeakerSide,
} from '../utils/interpreterState';
import {
  getLanguageByCode,
  TRAVEL_LANGUAGES,
  VOICE_OPTIONS,
  type VoicePreset,
} from '../utils/languages';
import { getOfflinePackByLang, translateOffline } from '../utils/offlinePacks';
import { SoundWaveVisualizer } from './SoundWaveVisualizer';

interface InterpreterViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  faceToFace: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  downloadedCodes: string[];
  turns: ConversationTurn[];
  quickPhrases: SavedPhraseItem[];
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onOpenOfflinePacks: () => void;
  onUpdateTurns: (updater: (prev: ConversationTurn[]) => ConversationTurn[]) => void;
  onSavePhraseFromTurn: (turn: ConversationTurn) => Promise<void>;
  onSaveSession: () => Promise<void>;
  sessionSaveStatus: string | null;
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

function nowTimeLabel(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function InterpreterView({
  sourceLang,
  targetLang,
  voicePreset,
  faceToFace,
  offlineMode,
  deviceOnline,
  downloadedCodes,
  turns,
  quickPhrases,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onChangeVoicePreset,
  onToggleFaceToFace,
  onToggleOfflineMode,
  onOpenOfflinePacks,
  onUpdateTurns,
  onSavePhraseFromTurn,
  onSaveSession,
  sessionSaveStatus,
}: InterpreterViewProps) {
  const [activeSpeaker, setActiveSpeaker] = useState<SpeakerSide | null>(null);
  const [connectingSpeaker, setConnectingSpeaker] = useState<SpeakerSide | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [outputPlaying, setOutputPlaying] = useState(false);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [missingOfflinePackPrompt, setMissingOfflinePackPrompt] = useState(false);

  const [typedText, setTypedText] = useState('');
  const [typedSpeaker, setTypedSpeaker] = useState<SpeakerSide>('a');
  const [isTranslatingText, setIsTranslatingText] = useState(false);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [savedTurnIds, setSavedTurnIds] = useState<Record<string, boolean>>({});

  const [culturalTargetTurn, setCulturalTargetTurn] = useState<ConversationTurn | null>(null);
  const [culturalLoading, setCulturalLoading] = useState(false);
  const [culturalError, setCulturalError] = useState<string | null>(null);
  const [culturalResult, setCulturalResult] = useState<CulturalAnalysis | null>(null);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeSpeakerRef = useRef<SpeakerSide | null>(null);
  const sourceLangRef = useRef(sourceLang);
  const targetLangRef = useRef(targetLang);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevTurnCountRef = useRef(turns.length);

  sourceLangRef.current = sourceLang;
  targetLangRef.current = targetLang;

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const effectiveOffline = offlineMode || !deviceOnline;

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

  const stopLiveSession = () => {
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore already stopped recognition
      }
      speechRecRef.current = null;
    }
    activeSpeakerRef.current = null;
    setActiveSpeaker(null);
    setConnectingSpeaker(null);
    setMicLevel(0);
    setOutputPlaying(false);
    setOutputLevel(0);
    onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
  };

  const runOfflineTranslation = (clean: string, speakerSide: SpeakerSide): boolean => {
    const fromLang = speakerSide === 'a' ? langA : langB;
    const toLang = speakerSide === 'a' ? langB : langA;

    const match = translateOffline({
      text: clean,
      sourceLang: fromLang.code,
      targetLang: toLang.code,
      downloadedCodes,
    });

    if (!match) {
      const neededCodes = [fromLang.code, toLang.code].filter((c) => c !== 'en');
      const missingPacks = neededCodes.filter(
        (c) => Boolean(getOfflinePackByLang(c)) && !downloadedCodes.includes(c),
      );
      setMissingOfflinePackPrompt(true);
      if (missingPacks.length > 0) {
        const names = missingPacks.map((c) => getLanguageByCode(c).name).join(' and ');
        setLiveError(
          `Offline Mode requires the ${names} pack. Download it in Offline Packs for medical, emergency, and transit translations.`,
        );
      } else {
        setLiveError(
          `No matching phrase in your downloaded offline packs for "${clean}". Try core medical, emergency, transit, dining, or hotel phrases, or switch to Online mode.`,
        );
      }
      return false;
    }

    setMissingOfflinePackPrompt(false);
    const noteParts = [match.pronunciation, match.note, 'Offline pack'].filter(Boolean);
    const newTurn: ConversationTurn = {
      id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      speaker: speakerSide,
      sourceLang: fromLang.code,
      targetLang: toLang.code,
      sourceText: clean,
      translatedText: match.translatedText,
      timestamp: nowTimeLabel(),
      culturalNote: noteParts.join(' · '),
    };
    onUpdateTurns((prev) => [...finalizeLiveDraftTurns(prev), newTurn]);
    setTypedText('');
    return true;
  };

  const startLiveSession = async (speaker: SpeakerSide) => {
    setLiveError(null);
    setMissingOfflinePackPrompt(false);

    if (activeSpeaker === speaker || connectingSpeaker === speaker) {
      stopLiveSession();
      return;
    }
    if (bridgeRef.current || speechRecRef.current) {
      stopLiveSession();
    }

    const fromCode = speaker === 'a' ? sourceLangRef.current : targetLangRef.current;
    const toCode = speaker === 'a' ? targetLangRef.current : sourceLangRef.current;

    // Offline speech path: use on-device Web SpeechRecognition when available
    if (effectiveOffline) {
      const SpeechRec = getBrowserSpeechRecognition();
      if (!SpeechRec) {
        setMissingOfflinePackPrompt(true);
        setLiveError(
          'Offline microphone capture is unavailable in this browser. Type a phrase below or pick a downloaded phrase in Offline Packs.',
        );
        return;
      }

      try {
        const rec = new SpeechRec();
        rec.lang = getLanguageByCode(fromCode).bcp47;
        rec.continuous = false;
        rec.interimResults = false;
        speechRecRef.current = rec;
        activeSpeakerRef.current = speaker;
        setActiveSpeaker(speaker);
        setMicLevel(0.45);

        rec.onresult = (event) => {
          const latest = event.results[event.results.length - 1];
          const transcript = latest?.[0]?.transcript?.trim();
          if (transcript) {
            runOfflineTranslation(transcript, speaker);
          }
        };
        rec.onerror = (event) => {
          setLiveError(`Offline speech recognition stopped (${event.error}). Try typing below.`);
          stopLiveSession();
        };
        rec.onend = () => {
          speechRecRef.current = null;
          activeSpeakerRef.current = null;
          setActiveSpeaker(null);
          setMicLevel(0);
        };
        rec.start();
      } catch {
        setLiveError('Could not start on-device speech recognition. Type a phrase below instead.');
        stopLiveSession();
      }
      return;
    }

    setConnectingSpeaker(speaker);
    activeSpeakerRef.current = speaker;

    const bridge = new LiveAudioBridge();
    bridgeRef.current = bridge;

    const qs = new URLSearchParams({
      targetLang: toCode,
      voice: voicePreset,
    });

    try {
      await bridge.start(`/ws/translate?${qs.toString()}`, {
        onReady: () => {
          setConnectingSpeaker(null);
          setActiveSpeaker(speaker);
        },
        onInputTranscript: (delta) => {
          const sp = activeSpeakerRef.current ?? speaker;
          onUpdateTurns((prev) =>
            upsertLiveDraftTurn(prev, {
              speaker: sp,
              sourceLang: fromCode,
              targetLang: toCode,
              inputDelta: delta,
              timestamp: nowTimeLabel(),
            }),
          );
        },
        onOutputTranscript: (delta) => {
          const sp = activeSpeakerRef.current ?? speaker;
          onUpdateTurns((prev) =>
            upsertLiveDraftTurn(prev, {
              speaker: sp,
              sourceLang: fromCode,
              targetLang: toCode,
              outputDelta: delta,
              timestamp: nowTimeLabel(),
            }),
          );
        },
        onTurnComplete: () => {
          onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
        },
        onMicLevel: (level) => {
          setMicLevel(level);
        },
        onOutputLevel: (level) => {
          setOutputLevel(level);
        },
        onOutputPlayingChange: (playing) => {
          setOutputPlaying(playing);
        },
        onError: (msg) => {
          setLiveError(msg);
          setConnectingSpeaker(null);
          setActiveSpeaker(null);
          setMicLevel(0);
          setOutputPlaying(false);
          setOutputLevel(0);
          activeSpeakerRef.current = null;
        },
        onClose: () => {
          setConnectingSpeaker(null);
          setActiveSpeaker(null);
          setMicLevel(0);
          setOutputPlaying(false);
          setOutputLevel(0);
          activeSpeakerRef.current = null;
          onUpdateTurns((prev) => finalizeLiveDraftTurns(prev));
        },
      });
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Could not access microphone. Check browser permissions or use text input below.',
      );
      setConnectingSpeaker(null);
      setActiveSpeaker(null);
      activeSpeakerRef.current = null;
    }
  };

  const handleQuickTypeTranslate = async (
    textToTranslate: string,
    speakerSide: SpeakerSide,
  ) => {
    const clean = textToTranslate.trim();
    if (!clean) return;

    setLiveError(null);
    setMissingOfflinePackPrompt(false);

    if (effectiveOffline) {
      runOfflineTranslation(clean, speakerSide);
      return;
    }

    const fromLang = speakerSide === 'a' ? langA : langB;
    const toLang = speakerSide === 'a' ? langB : langA;

    setIsTranslatingText(true);
    try {
      const res = await fetch('/api/translate/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          sourceLangName: fromLang.name,
          targetLangName: toLang.name,
        }),
      });
      const data = (await res.json()) as {
        translatedText?: string;
        pronunciation?: string;
        briefNote?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Translation request failed.');
      }

      const translated = data.translatedText || '';
      const noteParts = [data.pronunciation, data.briefNote].filter(Boolean);
      const newTurn: ConversationTurn = {
        id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker: speakerSide,
        sourceLang: fromLang.code,
        targetLang: toLang.code,
        sourceText: clean,
        translatedText: translated,
        timestamp: nowTimeLabel(),
        culturalNote: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      };
      onUpdateTurns((prev) => [...finalizeLiveDraftTurns(prev), newTurn]);
      setTypedText('');
    } catch (err) {
      // Automatic fallback to downloaded offline pack on network outage
      const fallbackWorked = runOfflineTranslation(clean, speakerSide);
      if (!fallbackWorked) {
        setLiveError(err instanceof Error ? err.message : 'Unable to translate right now.');
      }
    } finally {
      setIsTranslatingText(false);
    }
  };

  const handleSpeakTurn = async (turn: ConversationTurn) => {
    if (playingTurnId === turn.id) {
      stopActiveTts();
      setPlayingTurnId(null);
      return;
    }
    const targetInfo = getLanguageByCode(turn.targetLang);
    stopActiveTts();
    setPlayingTurnId(turn.id);
    setLiveError(null);
    try {
      await playTravelTts({
        text: turn.translatedText,
        bcp47: targetInfo.bcp47,
        voice: voicePreset,
        preferOffline: effectiveOffline,
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Could not play spoken audio.');
    } finally {
      setPlayingTurnId((current) => (current === turn.id ? null : current));
    }
  };

  const handleCopyTurn = async (turn: ConversationTurn) => {
    try {
      await navigator.clipboard.writeText(`${turn.translatedText}\n(${turn.sourceText})`);
      setCopiedTurnId(turn.id);
      window.setTimeout(() => setCopiedTurnId(null), 1800);
    } catch {
      setLiveError('Clipboard access is unavailable in this browser context.');
    }
  };

  const handleCulturalInspect = async (turn: ConversationTurn) => {
    if (effectiveOffline) {
      setLiveError(
        'Cultural etiquette analysis requires an internet connection. Offline packs still include pronunciation and etiquette notes.',
      );
      return;
    }
    setCulturalTargetTurn(turn);
    setCulturalLoading(true);
    setCulturalError(null);
    setCulturalResult(null);
    try {
      const fromInfo = getLanguageByCode(turn.sourceLang);
      const toInfo = getLanguageByCode(turn.targetLang);
      const res = await fetch('/api/advisor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `Explain the cultural politeness, tone, and local etiquette around saying: "${turn.sourceText}" (translated as "${turn.translatedText}").`,
          sourceLangName: fromInfo.name,
          targetLangName: toInfo.name,
          contextTurn: turn.translatedText,
        }),
      });
      const data = (await res.json()) as CulturalAnalysis & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not analyze cultural nuance.');
      }
      setCulturalResult(data);
    } catch (err) {
      setCulturalError(err instanceof Error ? err.message : 'Cultural analysis failed.');
    } finally {
      setCulturalLoading(false);
    }
  };

  const handleSavePhraseClick = async (turn: ConversationTurn) => {
    try {
      await onSavePhraseFromTurn(turn);
      setSavedTurnIds((prev) => ({ ...prev, [turn.id]: true }));
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Could not save phrase.');
    }
  };

  const latestTurn = turns[turns.length - 1] ?? null;
  const isSpeakingAudio = outputPlaying || playingTurnId !== null;
  const isListeningAudio = activeSpeaker !== null;
  const activeWaveMode: 'idle' | 'listening' | 'speaking' = isSpeakingAudio
    ? 'speaking'
    : isListeningAudio
      ? 'listening'
      : 'idle';
  const activeWaveLevel = isSpeakingAudio ? Math.max(0.62, outputLevel) : micLevel;

  // Dual-View captions tailored for each side of the table:
  // Top half (inverted 180 deg) faces the person across the table (Traveler B);
  // Bottom half (upright) faces the user (Traveler A).
  const partnerPanelPrimary = latestTurn
    ? latestTurn.speaker === 'a'
      ? latestTurn.translatedText || latestTurn.sourceText
      : latestTurn.sourceText
    : langB.sampleGreeting;
  const partnerPanelSecondary = latestTurn
    ? latestTurn.speaker === 'a'
      ? `${langA.name}: ${latestTurn.sourceText}`
      : `${langA.name}: ${latestTurn.translatedText}`
    : `${langB.nativeName} · Across the table`;

  const userPanelPrimary = latestTurn
    ? latestTurn.speaker === 'b'
      ? latestTurn.translatedText || latestTurn.sourceText
      : latestTurn.sourceText
    : langA.sampleGreeting;
  const userPanelSecondary = latestTurn
    ? latestTurn.speaker === 'b'
      ? `${langB.name}: ${latestTurn.sourceText}`
      : `${langB.name}: ${latestTurn.translatedText}`
    : `Tap Speak ${langA.name} below to start live translation`;

  return (
    <div className="space-y-5">
      {/* Compact Workspace Toolbar: Language Pair + Dual-View + Offline Toggle + Voice + Session Actions */}
      <section
        aria-label="Interpreter language controls"
        className={`bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 ${
          faceToFace ? 'hidden sm:block' : ''
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="speaker-a-lang"
                className="sr-only sm:not-sr-only sm:block text-xs font-medium text-slate-500 mb-1"
              >
                Traveler A
              </label>
              <select
                id="speaker-a-lang"
                value={sourceLang}
                onChange={(e) => {
                  if (activeSpeaker) stopLiveSession();
                  onChangeSourceLang(e.target.value);
                }}
                className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeSpeaker) stopLiveSession();
                onSwapLanguages();
              }}
              aria-label="Swap languages"
              className="sm:mt-5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0">
              <label
                htmlFor="speaker-b-lang"
                className="sr-only sm:not-sr-only sm:block text-xs font-medium text-slate-500 mb-1"
              >
                Traveler B
              </label>
              <select
                id="speaker-b-lang"
                value={targetLang}
                onChange={(e) => {
                  if (activeSpeaker) stopLiveSession();
                  onChangeTargetLang(e.target.value);
                }}
                className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-700"
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2 sm:gap-2.5">
            <div className="shrink-0">
              <label
                htmlFor="voice-preset-select"
                className="sr-only sm:not-sr-only sm:block text-xs font-medium text-slate-500 mb-1"
              >
                Voice output
              </label>
              <select
                id="voice-preset-select"
                value={voicePreset}
                onChange={(e) => {
                  if (activeSpeaker) stopLiveSession();
                  onChangeVoicePreset(e.target.value as VoicePreset);
                }}
                className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              data-testid="toggle-dual-view"
              onClick={onToggleFaceToFace}
              aria-pressed={faceToFace}
              className={`min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                faceToFace
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <FlipVertical2 className="w-4 h-4" />
              <span>Dual-View</span>
            </button>

            <button
              type="button"
              data-testid="toggle-offline-mode"
              onClick={() => {
                if (activeSpeaker) stopLiveSession();
                onToggleOfflineMode();
              }}
              aria-pressed={offlineMode}
              className={`min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                effectiveOffline
                  ? 'bg-amber-700 text-white border-amber-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {effectiveOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
              <span>{effectiveOffline ? 'Offline' : 'Online'}</span>
            </button>

            <button
              type="button"
              onClick={() => void onSaveSession()}
              disabled={turns.length === 0}
              className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 sm:gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Save className="w-4 h-4" />
              <span>Save</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeSpeaker) stopLiveSession();
                onUpdateTurns(() => []);
                setCulturalResult(null);
                setCulturalTargetTurn(null);
              }}
              disabled={turns.length === 0}
              aria-label="Clear conversation captions"
              className="min-h-[40px] sm:min-h-[44px] min-w-[40px] sm:min-w-[44px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-sm font-medium flex items-center justify-center border border-slate-200 bg-white text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 disabled:opacity-45"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {effectiveOffline && (
          <div
            className={`mt-3 pt-3 border-t border-slate-100 flex-wrap items-center justify-between gap-2 text-xs text-slate-600 ${
              faceToFace ? 'hidden sm:flex' : 'flex'
            }`}
          >
            <span>
              Offline Mode active ({downloadedCodes.length}{' '}
              {downloadedCodes.length === 1 ? 'pack' : 'packs'} saved on device). Translations use
              downloaded core medical, emergency, transit, dining, and hotel packs.
            </span>
            <button
              type="button"
              onClick={onOpenOfflinePacks}
              className="font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Manage packs</span>
            </button>
          </div>
        )}

        {sessionSaveStatus && (
          <p className="mt-2.5 text-xs font-medium text-emerald-700" role="status">
            {sessionSaveStatus}
          </p>
        )}
      </section>

      {liveError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex-1 min-w-[200px]">{liveError}</span>
          <div className="flex items-center gap-3 shrink-0">
            {missingOfflinePackPrompt && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="px-3 py-1.5 rounded-lg bg-red-800 text-white text-xs font-semibold hover:bg-red-900"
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
              className="text-xs font-semibold text-red-900 underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* DUAL-VIEW SPLIT MODE: Top half inverted 180 deg for person across the table (Traveler B), Bottom half upright for user (Traveler A) */}
      {faceToFace ? (
        <section
          aria-label="Dual-view split screen interpreter"
          data-testid="dual-view-stage"
          className="space-y-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
            {/* TOP HALF — INVERTED 180 DEG (Person sitting across the table / Traveler B) */}
            <div
              data-dual-panel="top"
              data-inverted="true"
              className="min-h-[185px] sm:min-h-[265px] p-4 sm:p-7 bg-slate-900 text-white rotate-180 select-text flex flex-col justify-between gap-3 sm:gap-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-medium text-slate-300">
                  <span className="font-semibold text-white">{langB.name}</span>{' '}
                  <span>({langB.nativeName})</span>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span>Across the table</span>
                  {latestTurn?.isLiveDraft && (
                    <>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span className="text-amber-300 font-medium">Translating live</span>
                    </>
                  )}
                </div>

                {(activeSpeaker === 'b' || isSpeakingAudio) && (
                  <SoundWaveVisualizer
                    mode={isSpeakingAudio ? 'speaking' : 'listening'}
                    level={activeWaveLevel}
                    accent="light"
                    label={isSpeakingAudio ? 'Speaking audio' : `Listening (${langB.name})`}
                    barCount={12}
                    compact
                  />
                )}
              </div>

              <div className="my-auto py-2">
                <p className="font-display text-2xl sm:text-3xl font-bold text-white leading-snug tracking-tight">
                  {partnerPanelPrimary}
                </p>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  {partnerPanelSecondary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void startLiveSession('b')}
                  aria-pressed={activeSpeaker === 'b'}
                  className={`min-h-[48px] px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    activeSpeaker === 'b'
                      ? 'bg-white text-slate-900 ring-2 ring-amber-400'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {activeSpeaker === 'b' ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>Stop {langB.name}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>
                        {connectingSpeaker === 'b' ? 'Connecting...' : `Speak ${langB.name}`}
                      </span>
                    </>
                  )}
                </button>

                {latestTurn && latestTurn.translatedText && (
                  <button
                    type="button"
                    onClick={() => void handleSpeakTurn(latestTurn)}
                    aria-label={`Play opposite-side audio for ${latestTurn.translatedText}`}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white inline-flex items-center gap-2 transition-colors"
                  >
                    {playingTurnId === latestTurn.id ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* CENTER TABLE DIVIDER */}
            <div className="px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-100 border-y border-slate-200 flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-slate-600">
                <span className="sm:hidden">Top half inverted 180°</span>
                <span className="hidden sm:inline">
                  Split table view · Top half rotated 180° for across-table reading
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (activeSpeaker) stopLiveSession();
                    onSwapLanguages();
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Swap</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleFaceToFace}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800"
                >
                  Exit Dual-View
                </button>
              </div>
            </div>

            {/* BOTTOM HALF — UPRIGHT (User / Traveler A) */}
            <div
              data-dual-panel="bottom"
              data-inverted="false"
              className="min-h-[185px] sm:min-h-[265px] p-4 sm:p-7 bg-white flex flex-col justify-between gap-3 sm:gap-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-medium text-slate-500">
                  <span className="font-semibold text-slate-900">{langA.name}</span>{' '}
                  <span>({langA.nativeName})</span>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span>Your side</span>
                  {latestTurn?.isLiveDraft && (
                    <>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span className="text-blue-700 font-medium">Translating live</span>
                    </>
                  )}
                </div>

                {(activeSpeaker === 'a' || isSpeakingAudio) && (
                  <SoundWaveVisualizer
                    mode={isSpeakingAudio ? 'speaking' : 'listening'}
                    level={activeWaveLevel}
                    accent="cobalt"
                    label={isSpeakingAudio ? 'Speaking audio' : `Listening (${langA.name})`}
                    barCount={12}
                    compact
                  />
                )}
              </div>

              <div className="my-auto py-2">
                <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-snug tracking-tight">
                  {userPanelPrimary}
                </p>
                <p className="mt-2 text-sm text-slate-500 leading-relaxed">{userPanelSecondary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void startLiveSession('a')}
                  aria-pressed={activeSpeaker === 'a'}
                  className={`min-h-[48px] px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 ${
                    activeSpeaker === 'a'
                      ? 'bg-slate-900 text-white ring-2 ring-blue-600'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  {activeSpeaker === 'a' ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>Stop {langA.name}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>
                        {connectingSpeaker === 'a' ? 'Connecting...' : `Speak ${langA.name}`}
                      </span>
                    </>
                  )}
                </button>

                {latestTurn && latestTurn.translatedText && (
                  <button
                    type="button"
                    onClick={() => void handleSpeakTurn(latestTurn)}
                    aria-label={`Listen to translation: ${latestTurn.translatedText}`}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-slate-800 inline-flex items-center gap-2 transition-colors"
                  >
                    {playingTurnId === latestTurn.id ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick Type-to-Translate Bar in Dual-View Mode */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleQuickTypeTranslate(typedText, typedSpeaker);
            }}
            className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row gap-2"
          >
            <div className="flex rounded-xl bg-slate-50 border border-slate-200 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setTypedSpeaker('a')}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  typedSpeaker === 'a'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {langA.name}
              </button>
              <button
                type="button"
                onClick={() => setTypedSpeaker('b')}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  typedSpeaker === 'b'
                    ? 'bg-amber-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {langB.name}
              </button>
            </div>

            <label htmlFor="dual-quick-translate-input" className="sr-only">
              Type a phrase to display on both sides
            </label>
            <input
              id="dual-quick-translate-input"
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={`Type in ${typedSpeaker === 'a' ? langA.name : langB.name} to show on both sides...`}
              className="flex-1 min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700"
            />

            <button
              type="submit"
              disabled={isTranslatingText || !typedText.trim()}
              className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
              <span>{isTranslatingText ? 'Translating...' : 'Translate'}</span>
            </button>
          </form>
        </section>
      ) : (
        /* STANDARD 2-COLUMN DESKTOP STAGE */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Primary Interpreter Stage (8 cols) */}
          <section
            aria-label="Live conversation captions"
            className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden"
          >
            {/* Caption Stream */}
            <div
              data-testid="caption-stream"
              className="p-4 sm:p-5 overflow-y-auto space-y-4 min-h-[240px] max-h-[310px] sm:min-h-[340px] sm:max-h-[540px]"
            >
              {turns.length === 0 ? (
                <div className="py-14 text-center max-w-md mx-auto space-y-2">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Ready to interpret {langA.name} and {langB.name}
                  </h2>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Tap either speaker button below for real-time voice translation with live
                    captions, or type a message for silent environments.
                  </p>
                </div>
              ) : (
                turns.map((turn) => {
                  const isSpeakerA = turn.speaker === 'a';
                  const fromInfo = getLanguageByCode(turn.sourceLang);
                  const toInfo = getLanguageByCode(turn.targetLang);
                  const isThisTurnPlaying = playingTurnId === turn.id;

                  return (
                    <article
                      key={turn.id}
                      className={`flex flex-col ${isSpeakerA ? 'items-start' : 'items-end'}`}
                    >
                      <div
                        className={`w-full max-w-[92%] sm:max-w-[85%] rounded-2xl p-4 sm:p-5 border ${
                          isSpeakerA
                            ? 'bg-blue-50/55 border-blue-200/80'
                            : 'bg-amber-50/55 border-amber-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-xs text-slate-500 mb-2">
                          <span className="font-medium text-slate-700">
                            {fromInfo.name} → {toInfo.name}
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            <span className="font-mono text-slate-500">{turn.timestamp}</span>
                            {turn.isLiveDraft && (
                              <>
                                <span aria-hidden="true" className="mx-1.5">
                                  ·
                                </span>
                                <span className="text-blue-700 font-medium">Translating live</span>
                              </>
                            )}
                          </span>
                        </div>

                        <p className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
                          {turn.translatedText || '...'}
                        </p>

                        {turn.sourceText && (
                          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                            {turn.sourceText}
                          </p>
                        )}

                        {turn.culturalNote && (
                          <p className="mt-2.5 pt-2.5 border-t border-slate-200/70 text-xs text-slate-600 leading-relaxed">
                            {turn.culturalNote}
                          </p>
                        )}

                        {!turn.isLiveDraft && turn.translatedText && (
                          <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSpeakTurn(turn)}
                              aria-label={
                                isThisTurnPlaying
                                  ? `Stop audio playback for ${turn.translatedText}`
                                  : `Play spoken audio for ${turn.translatedText}`
                              }
                              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                                isThisTurnPlaying
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'text-slate-700 hover:bg-white/80'
                              }`}
                            >
                              {isThisTurnPlaying ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" />
                                  <span>Speaking</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleSavePhraseClick(turn)}
                              aria-label={`Save phrase "${turn.sourceText}" to phrasebook`}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-white/80 inline-flex items-center gap-1.5 transition-colors"
                            >
                              {savedTurnIds[turn.id] ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  <span className="text-emerald-700">Saved</span>
                                </>
                              ) : (
                                <>
                                  <Bookmark className="w-3.5 h-3.5" />
                                  <span>Save phrase</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCulturalInspect(turn)}
                              aria-label={`Analyze cultural etiquette for "${turn.sourceText}"`}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-white/80 inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Lightbulb className="w-3.5 h-3.5" />
                              <span>Cultural tip</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCopyTurn(turn)}
                              aria-label={`Copy translation "${turn.translatedText}"`}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-white/80 inline-flex items-center gap-1.5 transition-colors"
                            >
                              {copiedTurnId === turn.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  <span className="text-emerald-700">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
              <div ref={feedEndRef} />
            </div>

            {/* Active Speech Recognition & Text-to-Speech Sound Wave Visualizer Bar */}
            {activeWaveMode !== 'idle' && (
              <div
                data-testid="active-audio-bar"
                className="px-4 sm:px-5 py-3 bg-slate-900 text-white border-t border-slate-800 flex items-center justify-between gap-4"
              >
                <SoundWaveVisualizer
                  mode={activeWaveMode}
                  level={activeWaveLevel}
                  accent="light"
                  label={
                    activeWaveMode === 'speaking'
                      ? effectiveOffline
                        ? 'Speaking via on-device voice'
                        : 'Speaking translated audio'
                      : `Listening to ${activeSpeaker === 'a' ? langA.name : langB.name}`
                  }
                  barCount={18}
                />

                <button
                  type="button"
                  onClick={() => {
                    if (playingTurnId) {
                      stopActiveTts();
                      setPlayingTurnId(null);
                    }
                    if (activeSpeaker) {
                      stopLiveSession();
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {/* Primary Voice Controls + Instant Type-to-Translate Dock */}
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void startLiveSession('a')}
                  aria-pressed={activeSpeaker === 'a'}
                  className={`min-h-[60px] px-5 py-3 rounded-xl font-medium text-left flex items-center justify-between gap-3 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    activeSpeaker === 'a'
                      ? 'bg-slate-900 text-white ring-2 ring-blue-600'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs opacity-85">
                      {activeSpeaker === 'a'
                        ? 'Listening live · Tap to stop'
                        : connectingSpeaker === 'a'
                          ? 'Connecting live audio...'
                          : `Speak ${langA.name}`}
                    </div>
                    <div className="font-display text-base font-semibold truncate">
                      {langA.nativeName} → {langB.name}
                    </div>
                  </div>
                  {activeSpeaker === 'a' ? (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <SoundWaveVisualizer
                        mode="listening"
                        level={micLevel}
                        accent="light"
                        barCount={7}
                        compact
                      />
                      <MicOff className="w-5 h-5" />
                    </div>
                  ) : (
                    <Mic className="w-5 h-5 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void startLiveSession('b')}
                  aria-pressed={activeSpeaker === 'b'}
                  className={`min-h-[60px] px-5 py-3 rounded-xl font-medium text-left flex items-center justify-between gap-3 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 ${
                    activeSpeaker === 'b'
                      ? 'bg-slate-900 text-white ring-2 ring-amber-600'
                      : 'bg-amber-700 hover:bg-amber-800 text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs opacity-85">
                      {activeSpeaker === 'b'
                        ? 'Listening live · Tap to stop'
                        : connectingSpeaker === 'b'
                          ? 'Connecting live audio...'
                          : `Speak ${langB.name}`}
                    </div>
                    <div className="font-display text-base font-semibold truncate">
                      {langB.nativeName} → {langA.name}
                    </div>
                  </div>
                  {activeSpeaker === 'b' ? (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <SoundWaveVisualizer
                        mode="listening"
                        level={micLevel}
                        accent="light"
                        barCount={7}
                        compact
                      />
                      <MicOff className="w-5 h-5" />
                    </div>
                  ) : (
                    <Mic className="w-5 h-5 shrink-0" />
                  )}
                </button>
              </div>

              {/* Quiet / Noisy Station Instant Type-to-Translate */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleQuickTypeTranslate(typedText, typedSpeaker);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <div className="flex rounded-xl bg-white border border-slate-200 p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTypedSpeaker('a')}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                      typedSpeaker === 'a'
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {langA.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypedSpeaker('b')}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                      typedSpeaker === 'b'
                        ? 'bg-amber-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {langB.name}
                  </button>
                </div>

                <label htmlFor="quick-translate-input" className="sr-only">
                  Type a phrase to translate immediately
                </label>
                <input
                  id="quick-translate-input"
                  type="text"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder={
                    effectiveOffline
                      ? `Type an offline phrase in ${typedSpeaker === 'a' ? langA.name : langB.name} (e.g. "I need a doctor")...`
                      : `Type in ${typedSpeaker === 'a' ? langA.name : langB.name} for instant captions...`
                  }
                  className="flex-1 min-h-[44px] px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />

                <button
                  type="submit"
                  disabled={isTranslatingText || !typedText.trim()}
                  className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-45"
                >
                  <Send className="w-4 h-4" />
                  <span>{isTranslatingText ? 'Translating...' : 'Translate'}</span>
                </button>
              </form>
            </div>
          </section>

          {/* Side Rail (4 cols): Instant Tap Phrases & On-Demand Cultural Nuance */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Cultural Insight Panel (shown when user inspects a turn) */}
            {(culturalTargetTurn || culturalLoading || culturalResult || culturalError) && (
              <section
                aria-label="Cultural etiquette insight"
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Cultural Context
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setCulturalTargetTurn(null);
                      setCulturalResult(null);
                      setCulturalError(null);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>

                {culturalLoading && (
                  <p className="text-sm text-slate-500">
                    Analyzing local politeness, register, and etiquette...
                  </p>
                )}

                {culturalError && <p className="text-sm text-red-700">{culturalError}</p>}

                {culturalResult && (
                  <div className="space-y-3 text-sm">
                    <p className="text-slate-700 leading-relaxed">{culturalResult.summary}</p>
                    {culturalResult.recommendedPhrase && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <p className="text-xs font-medium text-slate-500">Recommended phrasing</p>
                        <p className="font-display text-base font-semibold text-slate-900">
                          {culturalResult.recommendedPhrase}
                        </p>
                        {culturalResult.pronunciationGuide && (
                          <p className="text-xs text-slate-600">
                            {culturalResult.pronunciationGuide}
                          </p>
                        )}
                      </div>
                    )}
                    {culturalResult.etiquetteTips.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                        {culturalResult.etiquetteTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* One-Tap Quick Travel Phrases */}
            <section
              aria-label="Quick travel phrases"
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  One-Tap Travel Phrases
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tap any card to translate into {langB.name} immediately
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {quickPhrases.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Translate travel phrase: ${item.sourceText}`}
                    onClick={() => {
                      if (item.sourceLang === sourceLang && item.targetLang === targetLang) {
                        onUpdateTurns((prev) => [
                          ...finalizeLiveDraftTurns(prev),
                          {
                            id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            speaker: 'a',
                            sourceLang: item.sourceLang,
                            targetLang: item.targetLang,
                            sourceText: item.sourceText,
                            translatedText: item.translatedText,
                            timestamp: nowTimeLabel(),
                            culturalNote: item.culturalNote || undefined,
                          },
                        ]);
                      } else {
                        void handleQuickTypeTranslate(item.sourceText, 'a');
                      }
                    }}
                    className="w-full py-3 text-left hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    <p className="text-xs text-slate-500 capitalize mb-0.5">{item.category}</p>
                    <p className="text-sm font-medium text-slate-900 leading-snug">
                      {item.sourceText}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
