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

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: USER_AGENT_HEADERS,
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: USER_AGENT_HEADERS,
});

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

export interface LiveTranslateSpec {
  sourceLang: string;
  targetLang: string;
  sourceLangName?: string;
  targetLangName?: string;
  autoDetect?: boolean;
  voicePreset?: string;
  resumptionHandle?: string;
  silenceDurationMs?: number;
}

export function buildLiveTranslateConfig(spec: LiveTranslateSpec): {
  model: string;
  config: Record<string, unknown>;
} {
  const presetVoice = resolvePresetVoice(spec.voicePreset);
  const silenceMs =
    typeof spec.silenceDurationMs === 'number' && Number.isFinite(spec.silenceDurationMs)
      ? Math.max(400, Math.min(3000, Math.round(spec.silenceDurationMs)))
      : 1000;

  if (spec.autoDetect) {
    const langAName = (spec.sourceLangName || spec.sourceLang || 'English').slice(0, 40);
    const langBName = (spec.targetLangName || spec.targetLang || 'Japanese').slice(0, 40);
    const autoVoice = presetVoice ?? 'Kore';

    return {
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: autoVoice } },
        },
        realtimeInputConfig: {
          automaticActivityDetection: {
            silenceDurationMs: silenceMs,
          },
        },
        sessionResumption: spec.resumptionHandle ? { handle: spec.resumptionHandle } : {},
        contextWindowCompression: { slidingWindow: {} },
        systemInstruction: `You are Verba, a hands-free bilingual interpreter between ${langAName} and ${langBName}. Wait until the speaker completes their sentence or thought before responding. Automatically detect which language the speaker used. If they spoke ${langAName}, speak ONLY the natural ${langBName} translation. If they spoke ${langBName}, speak ONLY the natural ${langAName} translation. If another language is spoken, translate it into ${langAName}. Never answer questions, never converse, never explain, and never repeat the original language—output strictly the spoken translation.`,
      },
    };
  }

  const config: Record<string, unknown> = {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    translationConfig: {
      targetLanguageCode: spec.targetLang.slice(0, 10),
      echoTargetLanguage: false,
    },
    sessionResumption: spec.resumptionHandle ? { handle: spec.resumptionHandle } : {},
    contextWindowCompression: { slidingWindow: {} },
  };

  if (presetVoice) {
    config.speechConfig = {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
    };
  }

  return {
    model: 'gemini-4-live-translate',
    config,
  };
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
      'You are an ultra-fast, natural real-time interpreter. Translate accurately for spoken real-world conversation, preserving politeness and clarity. Keep briefNote to one concise sentence (or empty string if no nuance is needed).',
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
            description: 'Optional concise 1-sentence politeness or usage tip.',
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
            style: 'Clear, polite, naturally paced interpreter',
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
