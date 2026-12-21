import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  analyzeCulturalTravelQuery,
  liveAi,
  Modality,
  quickTranslateText,
  resolvePresetVoice,
  synthesizeTravelSpeech,
  transcribeUploadedAudio,
  type LiveServerMessage,
} from './src/server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '20mb' }));

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unexpected server error.';
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
});

// Low-latency translation via gemini-3.5-flash-lite
app.post('/api/translate/quick', async (req, res) => {
  try {
    const { text, sourceLangName, targetLangName } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Please enter text to translate.' });
      return;
    }
    if (text.length > 1500) {
      res.status(400).json({ error: 'Text exceeds maximum length of 1,500 characters.' });
      return;
    }
    const result = await quickTranslateText({
      text: text.trim(),
      sourceLangName: typeof sourceLangName === 'string' && sourceLangName.trim() ? sourceLangName : 'Auto-detect',
      targetLangName: typeof targetLangName === 'string' && targetLangName.trim() ? targetLangName : 'English',
    });
    res.json(result);
  } catch (err) {
    console.error('Quick translation failed:', err);
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

// Deep cultural, etiquette & complex situation advisor (high thinking)
app.post('/api/advisor/analyze', async (req, res) => {
  try {
    const { query, sourceLangName, targetLangName, contextTurn } = req.body ?? {};
    if (typeof query !== 'string' || !query.trim()) {
      res.status(400).json({ error: 'Please enter a travel situation or question.' });
      return;
    }
    if (query.length > 1200) {
      res.status(400).json({ error: 'Question exceeds maximum length of 1,200 characters.' });
      return;
    }
    const analysis = await analyzeCulturalTravelQuery({
      query: query.trim(),
      sourceLangName: typeof sourceLangName === 'string' && sourceLangName.trim() ? sourceLangName : 'English',
      targetLangName: typeof targetLangName === 'string' && targetLangName.trim() ? targetLangName : 'Japanese',
      contextTurn: typeof contextTurn === 'string' ? contextTurn.slice(0, 600) : undefined,
    });
    res.json(analysis);
  } catch (err) {
    console.error('Cultural advisor failed:', err);
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

// Uploaded / recorded audio transcription via gemini-3.5-transcribe + optional quick translation
app.post('/api/transcribe/file', async (req, res) => {
  try {
    const { base64Audio, mimeType, translateToLangName } = req.body ?? {};
    if (typeof base64Audio !== 'string' || !base64Audio.trim()) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }
    const allowedMime =
      typeof mimeType === 'string' && /^audio\/[a-zA-Z0-9.+-]+$/.test(mimeType)
        ? mimeType
        : 'audio/webm';

    const transcript = await transcribeUploadedAudio({
      base64Audio,
      mimeType: allowedMime,
    });

    let translatedText = '';
    if (
      transcript &&
      typeof translateToLangName === 'string' &&
      translateToLangName.trim().length > 0
    ) {
      const translated = await quickTranslateText({
        text: transcript,
        sourceLangName: 'the spoken language of the audio',
        targetLangName: translateToLangName.trim(),
      });
      translatedText = translated.translatedText;
    }

    res.json({ transcript, translatedText });
  } catch (err) {
    console.error('Audio file transcription failed:', err);
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

// Clear travel speech playback via gemini-3.8-flash-lite-tts
app.post('/api/tts', async (req, res) => {
  try {
    const { text, bcp47, voice } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }
    const result = await synthesizeTravelSpeech({
      text: text.trim().slice(0, 800),
      bcp47: typeof bcp47 === 'string' && bcp47.trim() ? bcp47 : 'en-US',
      voice: typeof voice === 'string' ? voice : undefined,
    });
    res.json(result);
  } catch (err) {
    console.error('Speech synthesis failed:', err);
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

async function handleLiveTranslateWs(clientWs: WebSocket, searchParams: URLSearchParams) {
  const targetLang = (searchParams.get('targetLang') || 'ja').trim().slice(0, 10);
  const voiceParam = searchParams.get('voice') || 'mirror';
  const presetVoice = resolvePresetVoice(voiceParam);

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode: targetLang,
          echoTargetLanguage: false,
        },
        ...(presetVoice
          ? {
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
              },
            }
          : {}),
      },
      callbacks: {
        onopen: () => {
          sendWsJson(clientWs, { type: 'ready', targetLang });
        },
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'inputTranscript',
              text: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'outputTranscript',
              text: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendWsJson(clientWs, { type: 'audio', data: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            sendWsJson(clientWs, { type: 'interrupted' });
          }
          if (content?.turnComplete) {
            sendWsJson(clientWs, { type: 'turnComplete' });
          }
        },
        onerror: (err: unknown) => {
          console.error('Live translate session error:', err);
          sendWsJson(clientWs, {
            type: 'error',
            message: getErrorMessage(err),
          });
        },
        onclose: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            sendWsJson(clientWs, { type: 'closed' });
            clientWs.close();
          }
        },
      },
    });
  } catch (err) {
    console.error('Failed to connect gemini-4-live-translate:', err);
    sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
    clientWs.close();
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session || closed) return;
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: string };
      if (msg.audio) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
    } catch (err) {
      console.error('Invalid client translate audio frame:', err);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });
}

async function handleLiveVoiceConciergeWs(clientWs: WebSocket, searchParams: URLSearchParams) {
  const sourceLangName = (searchParams.get('sourceLangName') || 'English').slice(0, 40);
  const targetLangName = (searchParams.get('targetLangName') || 'Japanese').slice(0, 40);
  const voiceParam = searchParams.get('voice') || 'Zephyr';
  const presetVoice = resolvePresetVoice(voiceParam) ?? 'Zephyr';

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
        },
        systemInstruction: `You are Verba, a calm, concise live voice travel concierge helping a ${sourceLangName} traveler communicate in a ${targetLangName}-speaking destination. Give direct spoken answers in ${sourceLangName} (with short, natural ${targetLangName} phrases they can repeat when helpful). Keep replies crisp and practical for someone on the move.`,
      },
      callbacks: {
        onopen: () => {
          sendWsJson(clientWs, { type: 'ready' });
        },
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'inputTranscript',
              text: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'outputTranscript',
              text: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendWsJson(clientWs, { type: 'audio', data: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            sendWsJson(clientWs, { type: 'interrupted' });
          }
          if (content?.turnComplete) {
            sendWsJson(clientWs, { type: 'turnComplete' });
          }
        },
        onerror: (err: unknown) => {
          console.error('Live concierge error:', err);
          sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
        },
        onclose: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            sendWsJson(clientWs, { type: 'closed' });
            clientWs.close();
          }
        },
      },
    });
  } catch (err) {
    console.error('Failed to connect gemini-4-live:', err);
    sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
    clientWs.close();
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session || closed) return;
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
      if (msg.audio) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.text) {
        session.sendRealtimeInput({ text: msg.text });
      }
    } catch (err) {
      console.error('Invalid client concierge frame:', err);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });
}

async function handleLiveTranscribeWs(clientWs: WebSocket, searchParams: URLSearchParams) {
  const langParam = searchParams.get('lang') || '';
  const languageCodes = langParam && langParam !== 'auto' ? [langParam.slice(0, 10)] : [];

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  try {
    session = await liveAi.live.connect({
      model: 'gemini-3.5-transcribe-live',
      config: {
        responseModalities: [Modality.TEXT],
        inputAudioTranscription: {
          languageCodes,
        },
      },
      callbacks: {
        onopen: () => {
          sendWsJson(clientWs, { type: 'ready' });
        },
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.interimInputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'interimTranscript',
              text: content.interimInputTranscription.text,
            });
          }
          if (content?.inputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'transcript',
              text: content.inputTranscription.text,
            });
          }
        },
        onerror: (err: unknown) => {
          console.error('Live transcribe error:', err);
          sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
        },
        onclose: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            sendWsJson(clientWs, { type: 'closed' });
            clientWs.close();
          }
        },
      },
    });
  } catch (err) {
    console.error('Failed to connect gemini-3.5-transcribe-live:', err);
    sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
    clientWs.close();
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session || closed) return;
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: string };
      if (msg.audio) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
    } catch (err) {
      console.error('Invalid client transcribe frame:', err);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  });
}

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (
      url.pathname === '/ws/translate' ||
      url.pathname === '/ws/voice' ||
      url.pathname === '/ws/transcribe'
    ) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        if (url.pathname === '/ws/translate') {
          void handleLiveTranslateWs(ws, url.searchParams);
        } else if (url.pathname === '/ws/voice') {
          void handleLiveVoiceConciergeWs(ws, url.searchParams);
        } else if (url.pathname === '/ws/transcribe') {
          void handleLiveTranscribeWs(ws, url.searchParams);
        }
      });
    } else {
      socket.destroy();
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Verba server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
