import { getLanguageByCode } from './languages.ts';
import type { OfflineLanguagePack } from './offlinePacks.ts';

export type SpeakerSide = 'a' | 'b';

export type PhraseCategory =
  | 'essentials'
  | 'dining'
  | 'transit'
  | 'hotel'
  | 'emergency'
  | 'business';

export interface ConversationTurn {
  id: string;
  speaker: SpeakerSide;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  translatedText: string;
  timestamp: string;
  isLiveDraft?: boolean;
  culturalNote?: string;
}

export interface OneTapPhraseItem {
  id: string;
  sourceLang: string;
  targetLang: string;
  sourceText: string;
  /** Empty when pair has no local pack yet (will live-translate on tap when online). */
  translatedText: string;
  category: PhraseCategory;
  culturalNote?: string;
  requiresLiveTranslation?: boolean;
}

export function swapLanguagePair(langA: string, langB: string): [string, string] {
  return [langB, langA];
}

export function mergeStreamingText(current: string, delta: string): string {
  if (!delta) return current;
  if (!current) return delta.trimStart();
  if (delta.startsWith(current)) return delta;
  const needsSpace =
    !/\s$/.test(current) &&
    !/^[\s.,!?;:、。！？]/.test(delta) &&
    /[a-zA-Z0-9]$/.test(current) &&
    /^[a-zA-Z0-9]/.test(delta);
  return needsSpace ? `${current} ${delta}` : `${current}${delta}`;
}

export function upsertLiveDraftTurn(
  turns: ConversationTurn[],
  params: {
    speaker: SpeakerSide;
    sourceLang: string;
    targetLang: string;
    inputDelta?: string;
    outputDelta?: string;
    timestamp: string;
  },
): ConversationTurn[] {
  const last = turns[turns.length - 1];
  if (last && last.isLiveDraft && last.speaker === params.speaker) {
    const updated: ConversationTurn = {
      ...last,
      sourceText: params.inputDelta
        ? mergeStreamingText(last.sourceText, params.inputDelta)
        : last.sourceText,
      translatedText: params.outputDelta
        ? mergeStreamingText(last.translatedText, params.outputDelta)
        : last.translatedText,
    };
    return [...turns.slice(0, -1), updated];
  }
  const nextTurn: ConversationTurn = {
    id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    speaker: params.speaker,
    sourceLang: params.sourceLang,
    targetLang: params.targetLang,
    sourceText: params.inputDelta ? params.inputDelta.trimStart() : '',
    translatedText: params.outputDelta ? params.outputDelta.trimStart() : '',
    timestamp: params.timestamp,
    isLiveDraft: true,
  };
  return [...turns, nextTurn];
}

export function finalizeLiveDraftTurns(turns: ConversationTurn[]): ConversationTurn[] {
  return turns
    .map((turn) => (turn.isLiveDraft ? { ...turn, isLiveDraft: false } : turn))
    .filter((turn) => turn.sourceText.trim().length > 0 || turn.translatedText.trim().length > 0);
}

const UNIVERSAL_STARTER_PROMPTS: Array<{
  id: string;
  category: PhraseCategory;
  english: string;
}> = [
  {
    id: 'starter_agenda',
    category: 'business',
    english: 'Could we align on the next steps and action owners before we wrap up?',
  },
  {
    id: 'starter_platform',
    category: 'transit',
    english: 'Which platform does the next express train to the airport depart from?',
  },
  {
    id: 'starter_allergy',
    category: 'emergency',
    english: 'I have a severe peanut and nut allergy. Does this contain nuts?',
  },
  {
    id: 'starter_checkin',
    category: 'hotel',
    english: 'I have a reservation. Could I leave my luggage before check-in?',
  },
  {
    id: 'starter_receipt',
    category: 'dining',
    english: 'A table for two, please. Do you accept credit cards or cash only?',
  },
  {
    id: 'starter_pharmacy',
    category: 'emergency',
    english: 'Where is the nearest open pharmacy? I need fever or pain medicine.',
  },
];

/**
 * Builds dynamic One-Tap Phrases tailored to the currently selected `(sourceLang, targetLang)` pair.
 * Pulls instant pre-translated entries from downloaded packs when available; otherwise provides
 * one-tap live-translation starters for the active pair (never showing Japanese when Spanish is selected).
 */
export function buildOneTapPhrasesForPair(
  sourceLang: string,
  targetLang: string,
  packsByCode: Record<string, OfflineLanguagePack>,
): OneTapPhraseItem[] {
  const src = sourceLang.toLowerCase();
  const tgt = targetLang.toLowerCase();

  // Case 1: English -> target with downloaded pack
  if (src === 'en' && packsByCode[tgt]) {
    return packsByCode[tgt].entries.slice(0, 6).map((entry) => ({
      id: `pack_${entry.id}`,
      sourceLang: 'en',
      targetLang: tgt,
      sourceText: entry.english,
      translatedText: entry.translated,
      category: entry.category === 'medical' ? 'emergency' : entry.category,
      culturalNote: [entry.pronunciation, entry.note].filter(Boolean).join(' · ') || undefined,
    }));
  }

  // Case 2: source with downloaded pack -> English
  if (tgt === 'en' && packsByCode[src]) {
    return packsByCode[src].entries.slice(0, 6).map((entry) => ({
      id: `pack_rev_${entry.id}`,
      sourceLang: src,
      targetLang: 'en',
      sourceText: entry.translated,
      translatedText: entry.english,
      category: entry.category === 'medical' ? 'emergency' : entry.category,
      culturalNote: entry.note || undefined,
    }));
  }

  // Case 3: Pivot between two downloaded non-English packs
  if (packsByCode[src] && packsByCode[tgt]) {
    const pivoted: OneTapPhraseItem[] = [];
    for (const sEntry of packsByCode[src].entries) {
      const tEntry = packsByCode[tgt].entries.find((e) => e.english === sEntry.english);
      if (tEntry) {
        pivoted.push({
          id: `pivot_${sEntry.id}_${tEntry.id}`,
          sourceLang: src,
          targetLang: tgt,
          sourceText: sEntry.translated,
          translatedText: tEntry.translated,
          category: tEntry.category === 'medical' ? 'emergency' : tEntry.category,
          culturalNote: [tEntry.pronunciation, tEntry.note].filter(Boolean).join(' · ') || undefined,
        });
      }
      if (pivoted.length >= 6) break;
    }
    if (pivoted.length > 0) return pivoted;
  }

  // Fallback: language-aware greeting + universal starters that live-translate on tap
  const srcInfo = getLanguageByCode(src);
  const tgtInfo = getLanguageByCode(tgt);
  const items: OneTapPhraseItem[] = [
    {
      id: `greeting_${src}_${tgt}`,
      sourceLang: src,
      targetLang: tgt,
      sourceText: srcInfo.sampleGreeting,
      translatedText: tgtInfo.sampleGreeting,
      category: 'essentials',
      culturalNote: `${srcInfo.name} → ${tgtInfo.name} polite opener`,
    },
  ];

  for (const starter of UNIVERSAL_STARTER_PROMPTS.slice(0, 5)) {
    items.push({
      id: `${starter.id}_${src}_${tgt}`,
      sourceLang: 'en',
      targetLang: tgt,
      sourceText: starter.english,
      translatedText: '',
      category: starter.category,
      requiresLiveTranslation: true,
    });
  }
  return items;
}

/**
 * Optional on-demand sample conversation tailored to the selected language pair
 * (never auto-injected on first visit).
 */
export function createSampleConversation(
  sourceLang: string,
  targetLang: string,
): ConversationTurn[] {
  const src = getLanguageByCode(sourceLang);
  const tgt = getLanguageByCode(targetLang);
  const time = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return [
    {
      id: `sample_1_${Date.now()}`,
      speaker: 'a',
      sourceLang: src.code,
      targetLang: tgt.code,
      sourceText: src.sampleGreeting,
      translatedText: tgt.sampleGreeting,
      timestamp: time,
      culturalNote: `Sample ${src.name} → ${tgt.name} exchange (tap Clear anytime).`,
    },
  ];
}

export function formatTranscriptExport(
  turns: ConversationTurn[],
  format: 'txt' | 'md' | 'json',
): { content: string; mimeType: string; extension: string } {
  if (format === 'json') {
    return {
      content: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          service: 'Verba by Hope Theory Labs',
          turnCount: turns.length,
          turns: turns.map(({ isLiveDraft: _ignored, ...rest }) => rest),
        },
        null,
        2,
      ),
      mimeType: 'application/json;charset=utf-8',
      extension: 'json',
    };
  }

  if (format === 'md') {
    const header = `# Verba Conversation Transcript\n\n_Exported ${new Date().toLocaleString()}_\n\n`;
    const body = turns
      .map((t) => {
        const from = getLanguageByCode(t.sourceLang).name;
        const to = getLanguageByCode(t.targetLang).name;
        const note = t.culturalNote ? `\n> ${t.culturalNote}` : '';
        return `### [${t.timestamp}] ${from} → ${to}\n\n- **Original:** ${t.sourceText}\n- **Translation:** ${t.translatedText}${note}\n`;
      })
      .join('\n');
    return {
      content: header + body,
      mimeType: 'text/markdown;charset=utf-8',
      extension: 'md',
    };
  }

  const lines = turns.map((t) => {
    const from = getLanguageByCode(t.sourceLang).name;
    const to = getLanguageByCode(t.targetLang).name;
    return `[${t.timestamp}] ${from} → ${to}\n${t.sourceText}\n${t.translatedText}\n`;
  });
  return {
    content: lines.join('\n'),
    mimeType: 'text/plain;charset=utf-8',
    extension: 'txt',
  };
}
