import { WebSocket } from 'ws';
import type { LiveConnect, LiveServerMessage, LiveSession } from './gemini.ts';
import { describeError, log } from './logger.ts';
import type { LiveSessionRequest } from './validation.ts';

/** Audio that arrives while the upstream session is still connecting (about 8 s of speech). */
const MAX_PENDING_FRAMES = 64;

export const LIVE_ERROR_MESSAGE = 'Live translation is unavailable right now. Please try again.';

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function forwardServerMessage(ws: WebSocket, message: LiveServerMessage): void {
  if (message.goAway) {
    sendJson(ws, { type: 'goAway', timeLeft: message.goAway.timeLeft || '30s' });
  }
  if (message.sessionResumptionUpdate?.newHandle) {
    sendJson(ws, { type: 'sessionResumption', handle: message.sessionResumptionUpdate.newHandle });
  }
  const content = message.serverContent;
  if (!content) return;
  if (content.inputTranscription?.text) {
    sendJson(ws, { type: 'inputTranscript', text: content.inputTranscription.text });
  }
  if (content.outputTranscription?.text) {
    sendJson(ws, { type: 'outputTranscript', text: content.outputTranscription.text });
  }
  for (const part of content.modelTurn?.parts ?? []) {
    if (part.inlineData?.data) sendJson(ws, { type: 'audio', data: part.inlineData.data });
  }
  if (content.interrupted) sendJson(ws, { type: 'interrupted' });
  if (content.turnComplete) sendJson(ws, { type: 'turnComplete' });
}

/**
 * Bridges one browser WebSocket to one upstream live session.
 *
 * `onReleased` runs exactly once, however the session ends. Listeners are attached before the
 * upstream connect is awaited: a client that disconnects mid-connect must still release its
 * slot and close the upstream session, and an unhandled socket 'error' would end the process.
 */
export async function runLiveSession(options: {
  clientWs: WebSocket;
  request: LiveSessionRequest;
  connect: LiveConnect;
  onReleased: () => void;
}): Promise<void> {
  const { clientWs, request, connect, onReleased } = options;
  let session: LiveSession | null = null;
  let ended = false;
  let pendingFrames: string[] = [];

  const closeUpstream = () => {
    const current = session;
    session = null;
    try {
      current?.close();
    } catch {
      // Already closed.
    }
  };

  const end = (closeCode?: number, reason?: string) => {
    if (ended) return;
    ended = true;
    pendingFrames = [];
    closeUpstream();
    if (closeCode !== undefined && clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(closeCode, reason);
    }
    onReleased();
  };

  const forwardFrame = (raw: string) => {
    let frame: { type?: unknown; audio?: unknown } | null;
    try {
      frame = JSON.parse(raw);
    } catch {
      return; // Malformed frame.
    }
    if (!session || !frame || typeof frame !== 'object') return;
    try {
      if (typeof frame.audio === 'string' && frame.audio) {
        session.sendRealtimeInput({
          audio: { data: frame.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      if (frame.type === 'endOfTurn') {
        session.sendRealtimeInput({ audioStreamEnd: true });
      }
    } catch (err) {
      log.warn('live.forward_failed', { error: describeError(err) });
    }
  };

  clientWs.on('message', (raw) => {
    if (ended) return;
    const text = raw.toString();
    if (session) forwardFrame(text);
    else if (pendingFrames.length < MAX_PENDING_FRAMES) pendingFrames.push(text);
  });
  clientWs.on('close', () => end());
  clientWs.on('error', (err) => {
    log.warn('live.client_error', { error: describeError(err) });
    end();
  });

  try {
    const connected = await connect(request, {
      onmessage: (message) => {
        if (!ended) forwardServerMessage(clientWs, message);
      },
      onerror: (err) => {
        log.error('live.upstream_error', { error: describeError(err) });
        sendJson(clientWs, { type: 'error', message: LIVE_ERROR_MESSAGE });
      },
      onclose: () => {
        if (ended) return;
        sendJson(clientWs, { type: 'closed' });
        end(1000, 'Upstream closed');
      },
    });

    if (ended) {
      // The client left while we were connecting.
      try {
        connected.close();
      } catch {
        // Already closed.
      }
      return;
    }

    session = connected;
    sendJson(clientWs, { type: 'ready', targetLang: request.targetLang });
    const queued = pendingFrames;
    pendingFrames = [];
    for (const frame of queued) forwardFrame(frame);
  } catch (err) {
    log.error('live.connect_failed', { error: describeError(err) });
    sendJson(clientWs, { type: 'error', message: LIVE_ERROR_MESSAGE });
    end(1011, 'Upstream connect failed');
  }
}
