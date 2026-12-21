import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

const USER_AGENT_HEADERS = {
  headers: {
    'User-Agent': 'aistudio-build',
  },
};

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return key;
}

// Shared default Interactions API client
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: USER_AGENT_HEADERS,
});

// Dedicated v1beta client required for Live API (BidiGenerateContent)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: USER_AGENT_HEADERS,
});

// Dedicated v1beta client required for gemini-3.5-transcribe & gemini-3.8-flash-lite-tts
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: USER_AGENT_HEADERS,
});

const PRESET_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);

export function resolvePresetVoice(voice?: string): string | undefined {
  if (!voice || voice === 'mirror') return undefined;
  return PRESET_VOICES.has(voice) ? voice : undefined;
}

export async function quickTranslateText(params: {
  text: string;
  sourceLangName: string;
  targetLangName: string;
}): Promise<{ translatedText: string; pronunciation: string; briefNote: string }> {
  getApiKey();
  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    system_instruction:
      'You are an ultra-fast, natural travel interpreter. Translate accurately for spoken real-world travel conversation, preserving politeness and clarity. Keep briefNote to one concise sentence (or empty string if no nuance is needed).',
    input: `Translate from ${params.sourceLangName} to ${params.targetLangName}:\n"${params.text}"`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          translatedText: {
            type: 'string',
            description: 'The natural spoken translation in the target language.',
          },
          pronunciation: {
            type: 'string',
            description:
              'Easy phonetic pronunciation guide in Latin script if the target uses a non-Latin script, otherwise empty string.',
          },
          briefNote: {
            type: 'string',
            description: 'Optional concise 1-sentence politeness or usage tip for a traveler.',
          },
        },
        required: ['translatedText', 'pronunciation', 'briefNote'],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() ?? '{}';
  const parsed = JSON.parse(raw) as {
    translatedText?: string;
    pronunciation?: string;
    briefNote?: string;
  };
  return {
    translatedText: parsed.translatedText?.trim() || '',
    pronunciation: parsed.pronunciation?.trim() || '',
    briefNote: parsed.briefNote?.trim() || '',
  };
}

export async function analyzeCulturalTravelQuery(params: {
  query: string;
  sourceLangName: string;
  targetLangName: string;
  contextTurn?: string;
}): Promise<{
  summary: string;
  etiquetteTips: string[];
  recommendedPhrase: string;
  pronunciationGuide: string;
  watchOuts: string[];
}> {
  getApiKey();
  const contextBlock = params.contextTurn
    ? `\nRecent conversation caption for context: "${params.contextTurn}"`
    : '';

  // Uses high-level thinking without max_output_tokens for deep cultural, medical, legal, or diplomatic travel guidance.
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are a senior intercultural travel advisor and diplomatic interpreter. Provide clear, practical, deeply reasoned cultural etiquette, phrasing strategy, and local pitfalls for travelers navigating sensitive or complex situations.',
    input: `Traveler language: ${params.sourceLangName}. Local language: ${params.targetLangName}.${contextBlock}\nQuestion or situation: ${params.query}`,
    generation_config: {
      thinking_level: 'high',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: {
            type: 'string',
            description: 'Concise 2-sentence practical guidance addressing the core situation.',
          },
          etiquetteTips: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 4 actionable local etiquette steps.',
          },
          recommendedPhrase: {
            type: 'string',
            description: 'Best polite phrasing in the local target language.',
          },
          pronunciationGuide: {
            type: 'string',
            description: 'Readable phonetic pronunciation guide for speaking the phrase aloud.',
          },
          watchOuts: {
            type: 'array',
            items: { type: 'string' },
            description: '1 to 3 common misunderstandings or faux pas to avoid.',
          },
        },
        required: [
          'summary',
          'etiquetteTips',
          'recommendedPhrase',
          'pronunciationGuide',
          'watchOuts',
        ],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() ?? '{}';
  const parsed = JSON.parse(raw) as {
    summary?: string;
    etiquetteTips?: string[];
    recommendedPhrase?: string;
    pronunciationGuide?: string;
    watchOuts?: string[];
  };

  return {
    summary: parsed.summary?.trim() || '',
    etiquetteTips: Array.isArray(parsed.etiquetteTips) ? parsed.etiquetteTips.slice(0, 5) : [],
    recommendedPhrase: parsed.recommendedPhrase?.trim() || '',
    pronunciationGuide: parsed.pronunciationGuide?.trim() || '',
    watchOuts: Array.isArray(parsed.watchOuts) ? parsed.watchOuts.slice(0, 4) : [],
  };
}

export async function transcribeUploadedAudio(params: {
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  getApiKey();
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: params.base64Audio,
        mime_type: params.mimeType,
      },
      {
        type: 'text',
        text: 'Transcribe this audio accurately in its original spoken language. Return only the clean transcript text.',
      },
    ],
    store: false,
  });

  return interaction.output_text?.trim() || '';
}

export async function synthesizeTravelSpeech(params: {
  text: string;
  bcp47: string;
  voice?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  getApiKey();
  const voice = resolvePresetVoice(params.voice) ?? 'Kore';
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: params.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Clear, polite, naturally paced travel interpreter',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: params.bcp47,
          voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis returned no audio data.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export { Modality, type LiveServerMessage };
