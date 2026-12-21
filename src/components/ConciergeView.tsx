import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Mic, MicOff, Send, Volume2 } from 'lucide-react';
import { LiveAudioBridge, playTravelTts } from '../lib/audioBridge';
import type { CulturalAnalysis } from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';

interface ConciergeViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  onSaveRecommendedPhrase: (params: {
    sourceText: string;
    translatedText: string;
    culturalNote: string;
  }) => Promise<void>;
}

interface ConciergeMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_SCENARIOS = [
  'How do I politely decline an offer or extra course without offending my host?',
  'Help me explain a severe shellfish allergy and ask if stock or sauce contains it.',
  'What is the local tipping, cash, and receipt etiquette at restaurants and taxis?',
  'How should I ask a pharmacist for non-drowsy cold medicine and dosage instructions?',
];

export function ConciergeView({
  sourceLang,
  targetLang,
  voicePreset,
  onSaveRecommendedPhrase,
}: ConciergeViewProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);

  // Live Voice Concierge (gemini-4-live)
  const [liveActive, setLiveActive] = useState(false);
  const [liveConnecting, setLiveConnecting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [voiceLog, setVoiceLog] = useState<ConciergeMessage[]>([
    {
      id: 'welcome_concierge',
      role: 'assistant',
      text: `Ready for live voice guidance between ${langA.name} and ${langB.name}. Start a voice conversation to rehearse phrases, ask about transit or etiquette, or clarify what you just heard.`,
    },
  ]);

  // Deep Cultural & Complex Travel Advisor (high-thinking)
  const [advisorQuery, setAdvisorQuery] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorResult, setAdvisorResult] = useState<CulturalAnalysis | null>(null);
  const [playingPhrase, setPlayingPhrase] = useState(false);
  const [savedPhraseDone, setSavedPhraseDone] = useState(false);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);

  useEffect(() => {
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
    };
  }, []);

  const stopVoiceSession = () => {
    bridgeRef.current?.stop();
    bridgeRef.current = null;
    setLiveActive(false);
    setLiveConnecting(false);
    setMicLevel(0);
  };

  const toggleVoiceSession = async () => {
    setLiveError(null);
    if (liveActive || liveConnecting) {
      stopVoiceSession();
      return;
    }

    setLiveConnecting(true);
    const bridge = new LiveAudioBridge();
    bridgeRef.current = bridge;

    const qs = new URLSearchParams({
      sourceLangName: langA.name,
      targetLangName: langB.name,
      voice: voicePreset === 'mirror' ? 'Zephyr' : voicePreset,
    });

    try {
      await bridge.start(`/ws/voice?${qs.toString()}`, {
        onReady: () => {
          setLiveConnecting(false);
          setLiveActive(true);
        },
        onInputTranscript: (delta) => {
          setVoiceLog((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'user') {
              return [...prev.slice(0, -1), { ...last, text: `${last.text}${delta}` }];
            }
            return [...prev, { id: `u_${Date.now()}`, role: 'user', text: delta }];
          });
        },
        onOutputTranscript: (delta) => {
          setVoiceLog((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant' && last.id !== 'welcome_concierge') {
              return [...prev.slice(0, -1), { ...last, text: `${last.text}${delta}` }];
            }
            return [...prev, { id: `a_${Date.now()}`, role: 'assistant', text: delta }];
          });
        },
        onMicLevel: (level) => setMicLevel(level),
        onError: (msg) => {
          setLiveError(msg);
          setLiveConnecting(false);
          setLiveActive(false);
          setMicLevel(0);
        },
        onClose: () => {
          setLiveConnecting(false);
          setLiveActive(false);
          setMicLevel(0);
        },
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to start voice concierge.');
      setLiveConnecting(false);
      setLiveActive(false);
    }
  };

  const runDeepAdvisor = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAdvisorQuery(clean);
    setAdvisorLoading(true);
    setAdvisorError(null);
    setSavedPhraseDone(false);

    try {
      const res = await fetch('/api/advisor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          sourceLangName: langA.name,
          targetLangName: langB.name,
        }),
      });
      const data = (await res.json()) as CulturalAnalysis & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Advisor request failed.');
      }
      setAdvisorResult(data);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Could not analyze query.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handlePlayRecommended = async () => {
    if (!advisorResult?.recommendedPhrase) return;
    setPlayingPhrase(true);
    setAdvisorError(null);
    try {
      await playTravelTts({
        text: advisorResult.recommendedPhrase,
        bcp47: langB.bcp47,
        voice: voicePreset,
      });
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Could not play phrase audio.');
    } finally {
      setPlayingPhrase(false);
    }
  };

  const handleSaveRecommended = async () => {
    if (!advisorResult?.recommendedPhrase) return;
    try {
      await onSaveRecommendedPhrase({
        sourceText: advisorQuery.trim() || advisorResult.summary,
        translatedText: advisorResult.recommendedPhrase,
        culturalNote: advisorResult.pronunciationGuide || advisorResult.summary,
      });
      setSavedPhraseDone(true);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Could not save phrase.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Live Voice Conversation Concierge (5 cols) */}
      <section
        aria-label="Live voice travel concierge"
        className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col space-y-5"
      >
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Live Voice Concierge
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Hands-free spoken guidance for navigating {langB.name}-speaking destinations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleVoiceSession()}
          aria-pressed={liveActive}
          className={`w-full min-h-[64px] px-5 py-4 rounded-xl font-medium flex items-center justify-between gap-4 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            liveActive
              ? 'bg-slate-900 text-white ring-2 ring-blue-600'
              : 'bg-blue-700 hover:bg-blue-800 text-white'
          }`}
        >
          <div className="text-left">
            <div className="font-display text-base font-semibold">
              {liveActive
                ? 'End Voice Conversation'
                : liveConnecting
                  ? 'Connecting...'
                  : 'Start Voice Conversation'}
            </div>
            <div className="text-xs opacity-85 mt-0.5">
              {liveActive
                ? 'Listening hands-free · Interrupt anytime'
                : `${langA.name} concierge · ${langB.name} phrases`}
            </div>
          </div>
          {liveActive ? (
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-end gap-0.5 h-5" aria-hidden="true">
                {[0.5, 0.9, 1, 0.6].map((m, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-blue-300"
                    style={{
                      height: `${Math.max(25, Math.min(100, Math.round((micLevel * m + 0.25) * 100)))}%`,
                    }}
                  />
                ))}
              </div>
              <MicOff className="w-5 h-5" />
            </div>
          ) : (
            <Mic className="w-5 h-5 shrink-0" />
          )}
        </button>

        {liveError && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {liveError}
          </p>
        )}

        <div className="border-t border-slate-100 pt-4 space-y-3 max-h-[360px] overflow-y-auto">
          {voiceLog.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-blue-50 text-slate-900 ml-6'
                  : 'bg-slate-50 text-slate-800 mr-4'
              }`}
            >
              <p className="text-xs font-medium text-slate-500 mb-1">
                {msg.role === 'user' ? 'You' : 'Verba Concierge'}
              </p>
              <p>{msg.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Deep Cultural & Complex Travel Advisor (7 cols) */}
      <section
        aria-label="Deep cultural and etiquette advisor"
        className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Deep Cultural & Situation Advisor
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Ask complex etiquette, dietary, medical, or negotiation questions for {langB.name}{' '}
            ({langB.regionHint}).
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runDeepAdvisor(advisorQuery);
          }}
          className="space-y-3"
        >
          <label htmlFor="advisor-query-input" className="sr-only">
            Describe your travel situation
          </label>
          <textarea
            id="advisor-query-input"
            rows={3}
            value={advisorQuery}
            onChange={(e) => setAdvisorQuery(e.target.value)}
            placeholder={`Example: How do I politely ask to split a bill or confirm gluten-free ingredients in ${langB.name}?`}
            className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              High-reasoning etiquette analysis · {langA.name} → {langB.name}
            </span>
            <button
              type="submit"
              disabled={advisorLoading || !advisorQuery.trim()}
              className="min-h-[44px] px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl inline-flex items-center gap-2 transition-colors disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
              <span>{advisorLoading ? 'Reasoning deeply...' : 'Get Cultural Guidance'}</span>
            </button>
          </div>
        </form>

        {/* Quick Scenario Triggers */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">Common travel situations</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STARTER_SCENARIOS.map((scenario, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void runDeepAdvisor(scenario)}
                className="p-3 text-left text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition-colors leading-snug"
              >
                {scenario}
              </button>
            ))}
          </div>
        </div>

        {advisorError && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {advisorError}
          </p>
        )}

        {advisorResult && (
          <div
            data-testid="advisor-result"
            className="pt-5 border-t border-slate-200 space-y-5"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">Summary</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{advisorResult.summary}</p>
            </div>

            {advisorResult.recommendedPhrase && (
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-2">
                <p className="text-xs font-medium text-blue-900">
                  Recommended {langB.name} phrasing
                </p>
                <p className="font-display text-xl font-semibold text-slate-900 leading-snug">
                  {advisorResult.recommendedPhrase}
                </p>
                {advisorResult.pronunciationGuide && (
                  <p className="text-sm text-slate-600">{advisorResult.pronunciationGuide}</p>
                )}
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePlayRecommended()}
                    disabled={playingPhrase}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{playingPhrase ? 'Speaking...' : 'Play aloud'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveRecommended()}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
                  >
                    {savedPhraseDone ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-700">Saved to Phrasebook</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save to Phrasebook</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {advisorResult.etiquetteTips.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">Etiquette steps</h4>
                  <ul className="space-y-2 text-sm text-slate-700 list-disc pl-4">
                    {advisorResult.etiquetteTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {advisorResult.watchOuts.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">What to avoid</h4>
                  <ul className="space-y-2 text-sm text-slate-700 list-disc pl-4">
                    {advisorResult.watchOuts.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
