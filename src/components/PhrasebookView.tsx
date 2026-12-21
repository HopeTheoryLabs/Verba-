import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Archive,
  ArrowUpRight,
  Plus,
  Search,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { playTravelTts } from '../lib/audioBridge';
import {
  filterPhrases,
  type PhraseCategory,
  type SavedPhraseItem,
  type SavedSessionItem,
} from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';

interface PhrasebookViewProps {
  user: User | null;
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  phrases: SavedPhraseItem[];
  sessions: SavedSessionItem[];
  onAddPhrase: (input: {
    sourceLang: string;
    targetLang: string;
    sourceText: string;
    translatedText: string;
    category: PhraseCategory;
    culturalNote: string;
  }) => Promise<void>;
  onDeletePhrase: (phraseId: string) => Promise<void>;
  onSendPhraseToInterpreter: (phrase: SavedPhraseItem) => void;
  onArchiveSession: (sessionId: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onSignIn: () => void;
}

const CATEGORIES: { id: PhraseCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'essentials', label: 'Essentials' },
  { id: 'transit', label: 'Transit' },
  { id: 'dining', label: 'Dining' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'custom', label: 'Custom' },
];

export function PhrasebookView({
  user,
  sourceLang,
  targetLang,
  voicePreset,
  phrases,
  sessions,
  onAddPhrase,
  onDeletePhrase,
  onSendPhraseToInterpreter,
  onArchiveSession,
  onDeleteSession,
  onSignIn,
}: PhrasebookViewProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);

  const [activeCategory, setActiveCategory] = useState<PhraseCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [category, setCategory] = useState<PhraseCategory>('custom');
  const [culturalNote, setCulturalNote] = useState('');
  const [translatingDraft, setTranslatingDraft] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const filtered = filterPhrases(phrases, activeCategory, searchQuery);

  const handleAutoTranslate = async () => {
    if (!sourceText.trim()) {
      setFormError('Enter your source phrase first to auto-translate.');
      return;
    }
    setFormError(null);
    setTranslatingDraft(true);
    try {
      const res = await fetch('/api/translate/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText.trim(),
          sourceLangName: langA.name,
          targetLangName: langB.name,
        }),
      });
      const data = (await res.json()) as {
        translatedText?: string;
        briefNote?: string;
        pronunciation?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Auto-translate failed.');
      setTranslatedText(data.translatedText || '');
      const note = [data.pronunciation, data.briefNote].filter(Boolean).join(' · ');
      if (note && !culturalNote.trim()) {
        setCulturalNote(note);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to auto-translate.');
    } finally {
      setTranslatingDraft(false);
    }
  };

  const handleCreatePhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceText.trim() || !translatedText.trim()) {
      setFormError('Please provide both the original phrase and its translation.');
      return;
    }
    setFormError(null);
    setSavingDraft(true);
    try {
      await onAddPhrase({
        sourceLang,
        targetLang,
        sourceText: sourceText.trim(),
        translatedText: translatedText.trim(),
        category,
        culturalNote: culturalNote.trim(),
      });
      setSourceText('');
      setTranslatedText('');
      setCulturalNote('');
      setCategory('custom');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save phrase.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleListen = async (item: SavedPhraseItem) => {
    setPlayingId(item.id);
    setFormError(null);
    try {
      await playTravelTts({
        text: item.translatedText,
        bcp47: getLanguageByCode(item.targetLang).bcp47,
        voice: voicePreset,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Speech playback failed.');
    } finally {
      setPlayingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Phrase Library (8 cols) */}
      <section aria-label="Travel phrasebook" className="lg:col-span-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">Travel Phrasebook</h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {user
                  ? 'Synced across devices with your Google account.'
                  : 'Saved on this device. Sign in to sync your phrasebook across trips.'}
              </p>
            </div>
            {!user && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Sign in to sync
              </button>
            )}
          </div>

          {/* Search + Category Filter Tabs */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="phrase-search-input" className="sr-only">
                Search phrases
              </label>
              <input
                id="phrase-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved phrases, allergies, transit..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter phrases by category"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
          >
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Phrase Cards */}
        <div data-testid="phrase-list" className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No phrases match this filter yet. Add a custom phrase on the right.
            </div>
          ) : (
            filtered.map((item) => {
              const fromInfo = getLanguageByCode(item.sourceLang);
              const toInfo = getLanguageByCode(item.targetLang);
              return (
                <article key={item.id} className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      <span className="capitalize font-medium text-slate-700">{item.category}</span>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span>
                        {fromInfo.name} → {toInfo.name}
                      </span>
                      {item.isSeed && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span>Starter essential</span>
                        </>
                      )}
                    </span>
                  </div>

                  <p className="font-display text-lg font-semibold text-slate-900 leading-snug">
                    {item.translatedText}
                  </p>
                  <p className="text-sm text-slate-600">{item.sourceText}</p>
                  {item.culturalNote && (
                    <p className="text-xs text-slate-500 leading-relaxed">{item.culturalNote}</p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleListen(item)}
                      disabled={playingId === item.id}
                      aria-label={`Play audio for "${item.sourceText}"`}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{playingId === item.id ? 'Speaking...' : 'Listen'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSendPhraseToInterpreter(item)}
                      aria-label={`Use "${item.sourceText}" in live interpreter`}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Show in Interpreter</span>
                    </button>

                    {!item.isSeed && (
                      <button
                        type="button"
                        onClick={() => void onDeletePhrase(item.id)}
                        aria-label={`Delete phrase "${item.sourceText}"`}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Right Rail: Add Custom Phrase + Saved Conversation History (4 cols) */}
      <aside className="lg:col-span-4 space-y-5">
        <section
          aria-label="Add custom travel phrase"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Add Custom Phrase
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {langA.name} → {langB.name}
            </p>
          </div>

          <form onSubmit={(e) => void handleCreatePhrase(e)} className="space-y-3">
            <div>
              <label htmlFor="new-phrase-source" className="block text-xs font-medium text-slate-700 mb-1">
                Phrase in {langA.name}
              </label>
              <textarea
                id="new-phrase-source"
                rows={2}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Example: Could we get tap water and no ice?"
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleAutoTranslate()}
                disabled={translatingDraft || !sourceText.trim()}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{translatingDraft ? 'Translating...' : `Auto-translate to ${langB.name}`}</span>
              </button>
            </div>

            <div>
              <label htmlFor="new-phrase-target" className="block text-xs font-medium text-slate-700 mb-1">
                Translation in {langB.name}
              </label>
              <textarea
                id="new-phrase-target"
                rows={2}
                value={translatedText}
                onChange={(e) => setTranslatedText(e.target.value)}
                placeholder={`Translation in ${langB.name}`}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label htmlFor="new-phrase-category" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="new-phrase-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PhraseCategory)}
                  className="w-full min-h-[42px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                >
                  <option value="essentials">Essentials</option>
                  <option value="transit">Transit</option>
                  <option value="dining">Dining</option>
                  <option value="hotel">Hotel</option>
                  <option value="emergency">Emergency</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-phrase-note" className="block text-xs font-medium text-slate-700 mb-1">
                  Pronunciation or note (optional)
                </label>
                <input
                  id="new-phrase-note"
                  type="text"
                  value={culturalNote}
                  onChange={(e) => setCulturalNote(e.target.value)}
                  placeholder="Optional phonetic tip"
                  className="w-full min-h-[42px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-red-700">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={savingDraft}
              className="w-full min-h-[44px] px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{savingDraft ? 'Saving...' : 'Save Phrase'}</span>
            </button>
          </form>
        </section>

        {/* Saved Conversation History */}
        <section
          aria-label="Saved conversation sessions"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
        >
          <h2 className="font-display text-base font-bold text-slate-900">
            Saved Conversations
          </h2>

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Use Save in the Live Interpreter to keep transcripts of hotel check-ins, directions,
              or medical visits.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sessions.map((session) => (
                <div key={session.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{session.title}</p>
                    <span className="font-mono text-xs text-slate-500 shrink-0">
                      {session.turnCount} turns
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {getLanguageByCode(session.sourceLang).name} ↔{' '}
                    {getLanguageByCode(session.targetLang).name} ·{' '}
                    {session.status === 'archived' ? 'Archived' : 'Active'}
                  </p>
                  {session.previewText && (
                    <p className="text-xs text-slate-600 line-clamp-2">{session.previewText}</p>
                  )}
                  <div className="pt-1 flex items-center gap-2">
                    {session.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => void onArchiveSession(session.id)}
                        aria-label={`Archive session "${session.title}"`}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteSession(session.id)}
                      aria-label={`Delete session "${session.title}"`}
                      className="text-xs font-medium text-slate-600 hover:text-red-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
