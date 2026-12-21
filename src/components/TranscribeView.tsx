import { useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Trash2, Upload } from 'lucide-react';
import { LiveAudioBridge } from '../lib/audioBridge';
import { getLanguageByCode, TRAVEL_LANGUAGES } from '../utils/languages';

interface TranscribeViewProps {
  sourceLang: string;
  targetLang: string;
}

export function TranscribeView({ sourceLang, targetLang }: TranscribeViewProps) {
  const nativeLang = getLanguageByCode(sourceLang);
  const localLang = getLanguageByCode(targetLang);

  // Live streaming transcription (gemini-3.5-transcribe-live)
  const [listenLang, setListenLang] = useState<string>('auto');
  const [translateInto, setTranslateInto] = useState<string>(sourceLang);
  const [isListening, setIsListening] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [interimLine, setInterimLine] = useState('');
  const [finalLines, setFinalLines] = useState<string[]>([]);
  const [liveTranslation, setLiveTranslation] = useState('');
  const [isTranslatingLive, setIsTranslatingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Uploaded / pre-recorded audio transcription (gemini-3.5-transcribe)
  const [fileBusy, setFileBusy] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileTranscript, setFileTranscript] = useState('');
  const [fileTranslation, setFileTranslation] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);

  useEffect(() => {
    setTranslateInto(sourceLang);
  }, [sourceLang]);

  useEffect(() => {
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
    };
  }, []);

  const stopLiveTranscribe = () => {
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    setIsListening(false);
    setIsConnecting(false);
    setMicLevel(0);
    setInterimLine('');
  };

  const toggleLiveTranscribe = async () => {
    setLiveError(null);
    if (isListening || isConnecting) {
      stopLiveTranscribe();
      return;
    }

    setIsConnecting(true);
    const bridge = new LiveAudioBridge();
    bridgeRef.current = bridge;

    const qs = new URLSearchParams({ lang: listenLang });

    try {
      await bridge.start(`/ws/transcribe?${qs.toString()}`, {
        onReady: () => {
          setIsConnecting(false);
          setIsListening(true);
        },
        onInterimTranscript: (text) => {
          setInterimLine(text);
        },
        onFinalTranscript: (text) => {
          setInterimLine('');
          const clean = text.trim();
          if (clean) {
            setFinalLines((prev) => [...prev, clean]);
          }
        },
        onMicLevel: (level) => setMicLevel(level),
        onError: (msg) => {
          setLiveError(msg);
          setIsConnecting(false);
          setIsListening(false);
          setMicLevel(0);
        },
        onClose: () => {
          setIsConnecting(false);
          setIsListening(false);
          setMicLevel(0);
        },
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to start live transcription.');
      setIsConnecting(false);
      setIsListening(false);
    }
  };

  const handleTranslateLiveTranscript = async () => {
    const fullText = [...finalLines, interimLine].filter(Boolean).join(' ').trim();
    if (!fullText) return;
    setIsTranslatingLive(true);
    setLiveError(null);
    try {
      const targetInfo = getLanguageByCode(translateInto);
      const res = await fetch('/api/translate/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: fullText,
          sourceLangName:
            listenLang === 'auto' ? 'Auto-detected language' : getLanguageByCode(listenLang).name,
          targetLangName: targetInfo.name,
        }),
      });
      const data = (await res.json()) as { translatedText?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not translate transcript.');
      setLiveTranslation(data.translatedText || '');
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setIsTranslatingLive(false);
    }
  };

  const handleAudioFileChange = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    setFileName(file.name);
    setFileTranscript('');
    setFileTranslation('');

    if (file.size > 12 * 1024 * 1024) {
      setFileError('Audio file must be under 12 MB.');
      return;
    }

    setFileBusy(true);
    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const commaIndex = result.indexOf(',');
          resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read selected audio file.'));
        reader.readAsDataURL(file);
      });

      const targetInfo = getLanguageByCode(translateInto);
      const res = await fetch('/api/transcribe/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio,
          mimeType: file.type || 'audio/mp3',
          translateToLangName: targetInfo.name,
        }),
      });
      const data = (await res.json()) as {
        transcript?: string;
        translatedText?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Audio transcription failed.');
      }
      setFileTranscript(data.transcript || '');
      setFileTranslation(data.translatedText || '');
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Could not transcribe file.');
    } finally {
      setFileBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Live Announcement & Guide Transcription (7 cols) */}
      <section
        aria-label="Live streaming audio transcription"
        className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Live Announcement & Guide Captions
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Stream train announcements, tour guides, or front-desk instructions into live captions
            and translate on demand.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="transcribe-spoken-lang" className="block text-xs font-medium text-slate-500 mb-1">
              Spoken audio language
            </label>
            <select
              id="transcribe-spoken-lang"
              value={listenLang}
              onChange={(e) => {
                if (isListening) stopLiveTranscribe();
                setListenLang(e.target.value);
              }}
              className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900"
            >
              <option value="auto">Auto-detect spoken language</option>
              {TRAVEL_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="transcribe-translate-lang" className="block text-xs font-medium text-slate-500 mb-1">
              Translate captions into
            </label>
            <select
              id="transcribe-translate-lang"
              value={translateInto}
              onChange={(e) => setTranslateInto(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900"
            >
              {TRAVEL_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void toggleLiveTranscribe()}
            aria-pressed={isListening}
            className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2.5 transition-colors ${
              isListening
                ? 'bg-slate-900 text-white ring-2 ring-blue-600'
                : 'bg-blue-700 hover:bg-blue-800 text-white'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>
              {isListening
                ? 'Stop Listening'
                : isConnecting
                  ? 'Connecting...'
                  : 'Start Live Captions'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleTranslateLiveTranscript()}
            disabled={isTranslatingLive || (finalLines.length === 0 && !interimLine)}
            className="min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 disabled:opacity-45"
          >
            <Languages className="w-4 h-4" />
            <span>
              {isTranslatingLive
                ? 'Translating...'
                : `Translate to ${getLanguageByCode(translateInto).name}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFinalLines([]);
              setInterimLine('');
              setLiveTranslation('');
            }}
            disabled={finalLines.length === 0 && !interimLine && !liveTranslation}
            aria-label="Clear live transcript"
            className="min-h-[48px] min-w-[44px] px-3 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-red-700 hover:bg-red-50 disabled:opacity-45"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {isListening && (
          <div className="flex items-center gap-2 text-xs text-blue-700 font-medium">
            <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
              {[0.5, 1, 0.7, 0.9].map((m, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-blue-600"
                  style={{
                    height: `${Math.max(25, Math.min(100, Math.round((micLevel * m + 0.2) * 100)))}%`,
                  }}
                />
              ))}
            </div>
            <span>Listening for speech in real time</span>
          </div>
        )}

        {liveError && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {liveError}
          </p>
        )}

        <div className="min-h-[190px] p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          {finalLines.length === 0 && !interimLine ? (
            <p className="text-sm text-slate-500">
              Live speech captions will appear here as words are spoken (ideal for {localLang.name}{' '}
              announcements or guided tours).
            </p>
          ) : (
            <>
              {finalLines.map((line, idx) => (
                <p key={idx} className="text-base text-slate-900 leading-relaxed">
                  {line}
                </p>
              ))}
              {interimLine && (
                <p className="text-base text-slate-500 italic leading-relaxed">{interimLine}</p>
              )}
            </>
          )}
        </div>

        {liveTranslation && (
          <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1">
            <p className="text-xs font-medium text-blue-900">
              Translated into {getLanguageByCode(translateInto).name}
            </p>
            <p className="font-display text-lg font-semibold text-slate-900 leading-snug">
              {liveTranslation}
            </p>
          </div>
        )}
      </section>

      {/* Pre-Recorded Audio & Voice Memo Upload (5 cols) */}
      <section
        aria-label="Audio file transcription"
        className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Voice Memo & Clip Transcription
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload a recorded audio note (.mp3, .wav, .webm, .m4a) to transcribe and translate into{' '}
            {nativeLang.name}.
          </p>
        </div>

        <label
          htmlFor="audio-clip-upload"
          className="flex flex-col items-center justify-center gap-2 p-7 border border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors text-center"
        >
          <Upload className="w-6 h-6 text-slate-500" />
          <span className="text-sm font-semibold text-slate-900">
            {fileBusy ? 'Transcribing audio clip...' : 'Choose an audio file to transcribe'}
          </span>
          <span className="text-xs text-slate-500">
            {fileName ? `Selected: ${fileName}` : 'MP3, WAV, M4A, or WebM up to 12 MB'}
          </span>
          <input
            id="audio-clip-upload"
            type="file"
            accept="audio/*"
            disabled={fileBusy}
            onChange={(e) => void handleAudioFileChange(e.target.files?.[0])}
            className="sr-only"
          />
        </label>

        {fileError && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {fileError}
          </p>
        )}

        {fileTranscript && (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-medium text-slate-500">Original transcript</p>
              <p className="text-sm text-slate-900 leading-relaxed">{fileTranscript}</p>
            </div>
            {fileTranslation && (
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1">
                <p className="text-xs font-medium text-blue-900">
                  Translation ({getLanguageByCode(translateInto).name})
                </p>
                <p className="font-display text-base font-semibold text-slate-900 leading-snug">
                  {fileTranslation}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
