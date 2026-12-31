import { WebSocket } from 'ws';
import type { LiveConnect, LiveServerMessage, LiveSession } from './gemini.ts';
import { describeError, log } from './logger.ts';
import type { LiveSessionRequest } from './validation.ts';

/** Audio that arrives while the upstream session is still connecting (about 8 s of speech). */
const MAX_PENDING_FRAMES = 64;
const DEFAULT_IDLE_TIMEOUT_MS = 90_000;
const DEFAULT_MAX_SESSION_MS = 15 * 60_000;
const DEFAULT_USAGE_TICK_MS = 60_000;

export const LIVE_ERROR_MESSAGE = 'Live translation is unavailable right now. Please try again.';

export interface UsageTickResult {
  exceeded: boolean;
  remainingMinutes?: number;
  message?: string;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function forwardServerMessage(ws: WebSocket, message: LiveServerMessage): boolean {
  let hadActivity = false;
  if (message.goAway) {
    sendJson(ws, { type: 'goAway', timeLeft: message.goAway.timeLeft || '30s' });
  }
  if (message.sessionResumptionUpdate?.newHandle) {
    sendJson(ws, { type: 'sessionResumption', handle: message.sessionResumptionUpdate.newHandle });
  }
  const content = message.serverContent;
  if (!content) return hadActivity;
  if (content.inputTranscription?.text) {
    hadActivity = true;
    sendJson(ws, { type: 'inputTranscript', text: content.inputTranscription.text });
  }
  if (content.outputTranscription?.text) {
    hadActivity = true;
    sendJson(ws, { type: 'outputTranscript', text: content.outputTranscription.text });
  }
  for (const part of content.modelTurn?.parts ?? []) {
    if (part.inlineData?.data) {
      hadActivity = true;
      sendJson(ws, { type: 'audio', data: part.inlineData.data });
    }
  }
  if (content.interrupted) sendJson(ws, { type: 'interrupted' });
  if (content.turnComplete) {
    hadActivity = true;
    sendJson(ws, { type: 'turnComplete' });
  }
  return hadActivity;
}

/**
 * Bridges one browser WebSocket to one upstream live session.
 *
 * Enforces server-side idle timeout, maximum session duration, and periodic daily-quota billing
 * so a stuck or modified client cannot hold a Gemini Live session open indefinitely.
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
  idleTimeoutMs?: number;
  maxSessionMs?: number;
  usageTickMs?: number;
  initialRemainingMinutes?: number;
  onUsageTick?: (elapsedSeconds: number) => Promise<UsageTickResult>;
}): Promise<void> {
  const {
    clientWs,
    request,
    connect,
    onReleased,
    idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
    maxSessionMs = DEFAULT_MAX_SESSION_MS,
    usageTickMs = DEFAULT_USAGE_TICK_MS,
    initialRemainingMinutes,
    onUsageTick,
  } = options;

  let session: LiveSession | null = null;
  let ended = false;
  let pendingFrames: string[] = [];
  const startedAt = Date.now();
  let lastUsageFlushAt = startedAt;
  let lastEndOfTurnAt: number | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let usageTimer: ReturnType<typeof setInterval> | null = null;

  const clearTimers = () => {
    if (idleTimer !== null) clearTimeout(idleTimer);
    if (maxTimer !== null) clearTimeout(maxTimer);
    if (usageTimer !== null) clearInterval(usageTimer);
    idleTimer = null;
    maxTimer = null;
    usageTimer = null;
  };

  const closeUpstream = () => {
    const current = session;
    session = null;
    try {
      current?.close();
    } catch {
      // Already closed.
    }
  };

  const flushUsage = async (isFinal: boolean): Promise<void> => {
    if (!onUsageTick) return;
    const now = Date.now();
    const deltaMs = now - lastUsageFlushAt;
    const deltaSeconds = isFinal ? Math.round(deltaMs / 1000) : Math.max(1, Math.round(deltaMs / 1000));
    if (deltaSeconds <= 0) return;
    lastUsageFlushAt = now;
    try {
      const result = await onUsageTick(deltaSeconds);
      if (isFinal || ended) return;
      if (result.remainingMinutes !== undefined) {
        sendJson(clientWs, { type: 'quota', remainingMinutes: result.remainingMinutes });
      }
      if (result.exceeded) {
        sendJson(clientWs, {
          type: 'error',
          message:
            result.message ||
            'You have reached today’s live voice limit. Typed translation and offline packs remain available.',
          fatal: true,
        });
        end(4003, 'Daily limit reached', 'daily_limit');
      }
    } catch (err) {
      log.warn('live.usage_flush_failed', { error: describeError(err) });
    }
  };

  const end = (closeCode?: number, closeReason?: string, logReason = 'client_closed') => {
    if (ended) return;
    ended = true;
    clearTimers();
    pendingFrames = [];
    closeUpstream();
    if (closeCode !== undefined && clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(closeCode, closeReason);
    }
    const durationSec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    log.info('live.session_ended', { durationSec, reason: logReason });
    void flushUsage(true);
    onReleased();
  };

  const idleSeconds = Math.max(1, Math.round(idleTimeoutMs / 1000));
  const resetIdleTimer = () => {
    if (ended || idleTimeoutMs <= 0) return;
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (ended) return;
      sendJson(clientWs, {
        type: 'idleTimeout',
        message: `Paused automatically after ${idleSeconds} seconds of silence.`,
      });
      end(1000, 'Idle timeout', 'idle_timeout');
    }, idleTimeoutMs);
    idleTimer.unref?.();
  };

  const startSessionTimers = () => {
    resetIdleTimer();
    if (maxSessionMs > 0) {
      maxTimer = setTimeout(() => {
        if (ended) return;
        sendJson(clientWs, {
          type: 'error',
          message:
            'This live session reached the maximum length. Tap Start to begin a new session.',
          fatal: true,
        });
        end(4002, 'Max session duration', 'max_duration');
      }, maxSessionMs);
      maxTimer.unref?.();
    }
    if (onUsageTick && usageTickMs > 0) {
      usageTimer = setInterval(() => {
        if (!ended) void flushUsage(false);
      }, usageTickMs);
      usageTimer.unref?.();
    }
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
        resetIdleTimer();
        session.sendRealtimeInput({
          audio: { data: frame.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      if (frame.type === 'endOfTurn') {
        lastEndOfTurnAt = Date.now();
        resetIdleTimer();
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
  clientWs.on('close', () => end(undefined, undefined, 'client_closed'));
  clientWs.on('error', (err) => {
    log.warn('live.client_error', { error: describeError(err) });
    end(undefined, undefined, 'client_error');
  });

  try {
    const connected = await connect(request, {
      onmessage: (message) => {
        if (ended) return;
        if (
          lastEndOfTurnAt !== null &&
          message.serverContent?.modelTurn?.parts?.some((p) => Boolean(p.inlineData?.data))
        ) {
          const firstAudioMs = Math.max(0, Date.now() - lastEndOfTurnAt);
          lastEndOfTurnAt = null;
          log.info('live.turn_latency', { firstAudioMs });
        } else if (message.serverContent?.turnComplete || message.serverContent?.interrupted) {
          lastEndOfTurnAt = null;
        }
        const hadActivity = forwardServerMessage(clientWs, message);
        if (hadActivity) resetIdleTimer();
      },
      onerror: (err) => {
        log.error('live.upstream_error', { error: describeError(err) });
        sendJson(clientWs, { type: 'error', message: LIVE_ERROR_MESSAGE });
      },
      onclose: () => {
        if (ended) return;
        sendJson(clientWs, { type: 'closed' });
        end(1000, 'Upstream closed', 'upstream_closed');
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
    startSessionTimers();
    sendJson(clientWs, {
      type: 'ready',
      targetLang: request.targetLang,
      ...(initialRemainingMinutes !== undefined
        ? { remainingMinutes: initialRemainingMinutes }
        : {}),
    });
    const queued = pendingFrames;
    pendingFrames = [];
    for (const frame of queued) forwardFrame(frame);
  } catch (err) {
    log.error('live.connect_failed', { error: describeError(err) });
    sendJson(clientWs, { type: 'error', message: LIVE_ERROR_MESSAGE });
    end(1011, 'Upstream connect failed', 'connect_failed');
  }
}
