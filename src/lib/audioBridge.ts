import {
  base64ToInt16,
  computeRmsLevel,
  float32ToBase64Pcm16,
  int16ToFloat32Pcm,
} from '../utils/audioPcm';
import {
  createSilencePcm16Base64,
  getDelayPresetMeta,
  SpeechTurnGate,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { authPostJson } from './apiClient';

export interface LiveSessionParams {
  sourceLang: string;
  targetLang: string;
  sourceLangName?: string;
  targetLangName?: string;
  autoDetect?: boolean;
  voicePreset?: string;
  delayPreset?: TranslationDelayPreset;
}

export interface LiveBridgeCallbacks {
  onReady?: () => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onMicLevel?: (level: number) => void;
  onOutputLevel?: (level: number) => void;
  onOutputPlayingChange?: (playing: boolean) => void;
  onSpeechGateChange?: (snapshot: SpeechGateSnapshot) => void;
  onTurnCommitted?: () => void;
  onReconnecting?: (reason: string) => void;
  onReconnected?: () => void;
  onIdleTimeout?: () => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

const PCM_WORKLET_CODE = `
class VerbaPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const channel = input[0];
      for (let i = 0; i < channel.length; i++) {
        this.buffer.push(channel[i]);
      }
      if (this.buffer.length >= 2048) {
        const chunk = new Float32Array(this.buffer.splice(0, 2048));
        this.port.postMessage(chunk, [chunk.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('verba-pcm-capture', VerbaPcmCaptureProcessor);
`;

const IDLE_TIMEOUT_MS = 90_000;
const MAX_RECONNECT_ATTEMPTS = 3;

export class LiveAudioBridge {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletUrl: string | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private stopped = false;
  private muted = false;
  private callbacks: LiveBridgeCallbacks = {};
  private sessionParams: LiveSessionParams | null = null;
  private resumptionHandle: string | null = null;
  private reconnectAttempts = 0;
  private reconnecting = false;
  private reconnectTimer: number | null = null;
  private idleTimer: number | null = null;
  private turnGate: SpeechTurnGate = new SpeechTurnGate({ preset: 'natural' });
  private silenceTailBase64: string = createSilencePcm16Base64(360);

  async start(params: LiveSessionParams, callbacks: LiveBridgeCallbacks): Promise<void> {
    this.stopped = false;
    this.muted = false;
    this.sessionParams = params;
    this.callbacks = callbacks;
    this.reconnectAttempts = 0;
    this.resumptionHandle = null;
    this.turnGate = new SpeechTurnGate({ preset: params.delayPreset ?? 'natural' });
    this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          'Microphone permission was denied. Allow microphone access in your browser address bar, or type phrases below.',
        );
      }
      if (name === 'NotFoundError') {
        throw new Error('No microphone detected on this device. Connect a mic or use text input below.');
      }
      throw new Error('Could not initialize microphone capture.');
    }
    this.mediaStream = stream;

    const inputCtx = new AudioContext({ sampleRate: 16000 });
    const outputCtx = new AudioContext({ sampleRate: 24000 });
    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;
    this.nextStartTime = outputCtx.currentTime;

    await this.setupInputCapture(inputCtx, stream);
    this.resetIdleTimer();
    await this.openSocket(false);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.callbacks.onMicLevel?.(0);
    }
  }

  setDelayPreset(preset: TranslationDelayPreset): void {
    if (this.sessionParams) {
      this.sessionParams = { ...this.sessionParams, delayPreset: preset };
    }
    this.turnGate.setPreset(preset);
    this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
  }

  commitCurrentTurn(): boolean {
    if (this.stopped || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const action = this.turnGate.flushNow();
    this.dispatchGateAction(action.chunksToSend, action.commitTurn);
    this.callbacks.onSpeechGateChange?.(action.snapshot);
    return action.commitTurn;
  }

  interruptPlayback(): void {
    this.clearPlaybackQueue();
    this.turnGate.markTurnDelivered();
    this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
  }

  private dispatchGateAction(chunksToSend: string[], commitTurn: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    for (const chunk of chunksToSend) {
      this.ws.send(JSON.stringify({ audio: chunk }));
    }
    if (commitTurn) {
      // Send a brief silence tail + explicit audioStreamEnd so Gemini Live translates cleanly
      this.ws.send(JSON.stringify({ audio: this.silenceTailBase64 }));
      this.ws.send(JSON.stringify({ type: 'endOfTurn' }));
      this.callbacks.onTurnCommitted?.();
    }
  }

  private async setupInputCapture(inputCtx: AudioContext, stream: MediaStream): Promise<void> {
    const source = inputCtx.createMediaStreamSource(stream);
    this.sourceNode = source;
    const actualRate = inputCtx.sampleRate;

    const handlePcmFrame = (samples: Float32Array) => {
      if (this.stopped || this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const isOutputPlaying = this.activeSources.size > 0;
      const rms = isOutputPlaying ? 0 : computeRmsLevel(samples);
      this.callbacks.onMicLevel?.(rms);
      if (rms > 0.018) {
        this.resetIdleTimer();
      }
      const frameDurationMs = Math.max(20, (samples.length / actualRate) * 1000);
      const base64Pcm = float32ToBase64Pcm16(samples, actualRate, 16000);

      const action = this.turnGate.pushFrame(base64Pcm, rms, frameDurationMs, isOutputPlaying);
      this.dispatchGateAction(action.chunksToSend, action.commitTurn);
      this.callbacks.onSpeechGateChange?.(action.snapshot);
    };

    if (inputCtx.audioWorklet && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      try {
        const blob = new Blob([PCM_WORKLET_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        this.workletUrl = url;
        await inputCtx.audioWorklet.addModule(url);
        const worklet = new AudioWorkletNode(inputCtx, 'verba-pcm-capture');
        worklet.port.onmessage = (evt) => {
          if (evt.data instanceof Float32Array) {
            handlePcmFrame(evt.data);
          }
        };
        this.workletNode = worklet;
        source.connect(worklet);
        return;
      } catch {
        // Fallback to ScriptProcessorNode below
      }
    }

    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    processor.onaudioprocess = (audioEvent) => {
      handlePcmFrame(audioEvent.inputBuffer.getChannelData(0));
    };
    source.connect(processor);
    processor.connect(inputCtx.destination);
  }

  private async openSocket(isReconnect: boolean): Promise<void> {
    if (this.stopped || !this.sessionParams) return;

    let ticket: string;
    try {
      const ticketRes = await authPostJson<{ ticket: string }>('/api/ws-ticket', {});
      ticket = ticketRes.ticket;
    } catch (err) {
      this.stopped = true;
      this.cleanupAudioOnly();
      const message =
        err instanceof Error ? err.message : 'Sign in with Google to start live audio translation.';
      if (isReconnect) {
        this.callbacks.onError?.(message);
        return;
      }
      throw new Error(message);
    }

    if (this.stopped || !this.sessionParams) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      ticket,
      sourceLang: this.sessionParams.sourceLang,
      targetLang: this.sessionParams.targetLang,
    });
    if (this.sessionParams.sourceLangName) qs.set('sourceLangName', this.sessionParams.sourceLangName);
    if (this.sessionParams.targetLangName) qs.set('targetLangName', this.sessionParams.targetLangName);
    if (this.sessionParams.autoDetect) qs.set('autoDetect', '1');
    if (this.sessionParams.voicePreset) qs.set('voicePreset', this.sessionParams.voicePreset);
    if (this.resumptionHandle) qs.set('resumptionHandle', this.resumptionHandle);

    const delayMeta = getDelayPresetMeta(this.sessionParams.delayPreset);
    // In instant mode, server VAD runs tightly; in buffered modes, server responds briskly once the complete buffered utterance arrives
    const serverSilenceMs = delayMeta.id === 'instant' ? 500 : 450;
    qs.set('silenceMs', String(serverSilenceMs));

    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate?${qs.toString()}`);
    this.ws = ws;

    ws.onmessage = (event) => {
      if (this.stopped) return;
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          text?: string;
          data?: string;
          message?: string;
          handle?: string;
        };

        switch (msg.type) {
          case 'ready':
            this.reconnecting = false;
            this.reconnectAttempts = 0;
            this.resetIdleTimer();
            if (isReconnect) {
              this.callbacks.onReconnected?.();
            } else {
              this.callbacks.onReady?.();
            }
            break;
          case 'inputTranscript':
            this.resetIdleTimer();
            if (msg.text) this.callbacks.onInputTranscript?.(msg.text);
            break;
          case 'outputTranscript':
            this.resetIdleTimer();
            if (msg.text) this.callbacks.onOutputTranscript?.(msg.text);
            break;
          case 'audio':
            this.resetIdleTimer();
            if (msg.data) this.enqueuePcm24k(msg.data);
            break;
          case 'interrupted':
            this.clearPlaybackQueue();
            this.turnGate.markTurnDelivered();
            this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
            break;
          case 'turnComplete':
            this.turnGate.markTurnDelivered();
            this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
            this.callbacks.onTurnComplete?.();
            break;
          case 'sessionResumption':
            if (msg.handle) this.resumptionHandle = msg.handle;
            break;
          case 'goAway':
            this.scheduleReconnect('Refreshing live connection seamlessly...');
            break;
          case 'error':
            this.callbacks.onError?.(msg.message || 'Live audio session error.');
            break;
          case 'closed':
            if (!this.reconnecting && !this.stopped) {
              this.callbacks.onClose?.();
            }
            break;
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onerror = () => {
      // Handled in onclose
    };

    ws.onclose = (closeEvent) => {
      if (this.stopped) return;
      if (!this.reconnecting && closeEvent.code !== 1000) {
        this.scheduleReconnect('Connection interrupted. Reconnecting...');
      } else if (!this.reconnecting) {
        this.cleanupAudioOnly();
        this.callbacks.onClose?.();
      }
    };
  }

  private scheduleReconnect(reason: string): void {
    if (this.stopped || this.reconnecting) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.stopped = true;
      this.cleanupAudioOnly();
      this.callbacks.onError?.('Network connection lost. Please restart when back online.');
      return;
    }

    this.reconnecting = true;
    this.reconnectAttempts += 1;
    this.callbacks.onReconnecting?.(reason);

    const oldWs = this.ws;
    this.ws = null;
    try {
      oldWs?.close(1000, 'Reconnecting');
    } catch {
      // ignore
    }

    this.reconnectTimer = window.setTimeout(() => {
      if (!this.stopped) {
        void this.openSocket(true);
      }
    }, Math.min(2500, 600 * this.reconnectAttempts));
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (this.stopped) return;
      this.stop();
      this.callbacks.onIdleTimeout?.();
    }, IDLE_TIMEOUT_MS);
  }

  private enqueuePcm24k(base64Pcm: string): void {
    if (!this.outputCtx || this.stopped) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    const int16 = base64ToInt16(base64Pcm);
    if (int16.length === 0) return;
    const float32 = int16ToFloat32Pcm(int16);
    this.callbacks.onOutputLevel?.(computeRmsLevel(float32));

    const audioBuffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = this.outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;

    const wasEmpty = this.activeSources.size === 0;
    this.activeSources.add(source);
    if (wasEmpty) this.callbacks.onOutputPlayingChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onOutputLevel?.(0);
        this.callbacks.onOutputPlayingChange?.(false);
        this.turnGate.markTurnDelivered();
        this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
      }
    };
    source.start(startAt);
  }

  private clearPlaybackQueue(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    this.callbacks.onOutputLevel?.(0);
    this.callbacks.onOutputPlayingChange?.(false);
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
  }

  private cleanupAudioOnly(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.turnGate.reset();
    this.clearPlaybackQueue();
    try {
      this.workletNode?.disconnect();
      this.processor?.disconnect();
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    this.workletNode = null;
    this.processor = null;
    this.sourceNode = null;

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) track.stop();
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close();
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close();
      this.outputCtx = null;
    }
  }

  stop(): void {
    this.stopped = true;
    this.reconnecting = false;
    this.cleanupAudioOnly();
    if (this.ws) {
      try {
        this.ws.close(1000, 'User stopped session');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeTtsCancel: (() => void) | null = null;

export function stopActiveTts(): void {
  if (activeTtsCancel) {
    const cancel = activeTtsCancel;
    activeTtsCancel = null;
    cancel();
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakOfflineBrowserTts(text: string, bcp47: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Offline speech playback is not supported in this browser.'));
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = bcp47;
    utterance.rate = 0.96;

    const startedAt = Date.now();
    let settled = false;
    let safetyTimer: number | null = null;
    let fallbackTimer: number | null = null;

    const finish = () => {
      if (!settled) {
        settled = true;
        if (safetyTimer !== null) window.clearTimeout(safetyTimer);
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
        if (activeTtsCancel === finish) activeTtsCancel = null;
        resolve();
      }
    };

    const handleEndOrError = () => {
      if (Date.now() - startedAt < 150) {
        fallbackTimer = window.setTimeout(finish, 1400);
      } else {
        finish();
      }
    };

    activeTtsCancel = finish;
    utterance.onend = handleEndOrError;
    utterance.onerror = handleEndOrError;
    window.speechSynthesis.speak(utterance);

    safetyTimer = window.setTimeout(finish, Math.max(1800, Math.min(8000, text.length * 65)));
  });
}

export async function playTravelTts(params: {
  text: string;
  bcp47: string;
  voice?: string;
  preferOffline?: boolean;
  onStart?: () => void;
}): Promise<void> {
  stopActiveTts();

  if (params.preferOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    params.onStart?.();
    await speakOfflineBrowserTts(params.text, params.bcp47);
    return;
  }

  try {
    const data = await authPostJson<{ audioBase64: string; mimeType: string }>('/api/tts', {
      text: params.text,
      bcp47: params.bcp47,
      voice: params.voice,
    });
    const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
    activeAudioEl = audio;
    params.onStart?.();

    await new Promise<void>((resolve, reject) => {
      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        resolve();
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        reject(new Error('Audio playback failed.'));
      };
      audio.play().catch((err) => {
        if (activeAudioEl === audio) activeAudioEl = null;
        reject(err);
      });
    });
  } catch (err) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      params.onStart?.();
      await speakOfflineBrowserTts(params.text, params.bcp47);
      return;
    }
    throw err;
  }
}
