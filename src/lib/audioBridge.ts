import {
  base64ToInt16,
  computeRmsLevel,
  float32ToBase64Pcm16,
  int16ToFloat32Pcm,
} from '../utils/audioPcm';

export interface LiveBridgeCallbacks {
  onReady?: () => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onInterimTranscript?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onMicLevel?: (level: number) => void;
  onOutputLevel?: (level: number) => void;
  onOutputPlayingChange?: (playing: boolean) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

export class LiveAudioBridge {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private stopped = false;
  private callbacks: LiveBridgeCallbacks = {};

  async start(wsPathWithQuery: string, callbacks: LiveBridgeCallbacks): Promise<void> {
    this.stopped = false;
    this.callbacks = callbacks;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}${wsPathWithQuery}`;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.mediaStream = stream;

    const inputCtx = new AudioContext({ sampleRate: 16000 });
    const outputCtx = new AudioContext({ sampleRate: 24000 });
    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;
    this.nextStartTime = outputCtx.currentTime;

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onmessage = (event) => {
      if (this.stopped) return;
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          text?: string;
          data?: string;
          message?: string;
        };
        switch (msg.type) {
          case 'ready':
            callbacks.onReady?.();
            break;
          case 'inputTranscript':
            if (msg.text) callbacks.onInputTranscript?.(msg.text);
            break;
          case 'outputTranscript':
            if (msg.text) callbacks.onOutputTranscript?.(msg.text);
            break;
          case 'interimTranscript':
            if (msg.text) callbacks.onInterimTranscript?.(msg.text);
            break;
          case 'transcript':
            if (msg.text) callbacks.onFinalTranscript?.(msg.text);
            break;
          case 'audio':
            if (msg.data) this.enqueuePcm24k(msg.data);
            break;
          case 'interrupted':
            this.clearPlaybackQueue();
            break;
          case 'turnComplete':
            callbacks.onTurnComplete?.();
            break;
          case 'error':
            callbacks.onError?.(msg.message || 'Live audio session error.');
            break;
          case 'closed':
            callbacks.onClose?.();
            break;
        }
      } catch (err) {
        console.error('Failed to parse live bridge message:', err);
      }
    };

    ws.onerror = () => {
      if (!this.stopped) {
        callbacks.onError?.('Live audio connection interrupted. Please try again.');
      }
    };

    ws.onclose = () => {
      if (!this.stopped) {
        this.cleanupAudioOnly();
        callbacks.onClose?.();
      }
    };

    ws.onopen = () => {
      if (this.stopped || !this.inputCtx || !this.mediaStream) return;
      const source = this.inputCtx.createMediaStreamSource(this.mediaStream);
      const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
      this.sourceNode = source;
      this.processor = processor;

      const actualRate = this.inputCtx.sampleRate;
      processor.onaudioprocess = (audioEvent) => {
        if (this.stopped || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        const channel = audioEvent.inputBuffer.getChannelData(0);
        callbacks.onMicLevel?.(computeRmsLevel(channel));
        const base64Pcm = float32ToBase64Pcm16(channel, actualRate, 16000);
        this.ws.send(JSON.stringify({ audio: base64Pcm }));
      };

      source.connect(processor);
      processor.connect(this.inputCtx.destination);
    };
  }

  sendTextPrompt(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ text: text.trim() }));
    }
  }

  private enqueuePcm24k(base64Pcm: string): void {
    if (!this.outputCtx || this.stopped) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    const int16 = base64ToInt16(base64Pcm);
    if (int16.length === 0) return;
    const float32 = int16ToFloat32Pcm(int16);
    const outLevel = computeRmsLevel(float32);
    this.callbacks.onOutputLevel?.(outLevel);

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
    if (wasEmpty) {
      this.callbacks.onOutputPlayingChange?.(true);
    }
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onOutputLevel?.(0);
        this.callbacks.onOutputPlayingChange?.(false);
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
    this.clearPlaybackQueue();
    try {
      this.processor?.disconnect();
      this.sourceNode?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    this.processor = null;
    this.sourceNode = null;

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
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
    this.cleanupAudioOnly();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close errors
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
      const elapsed = Date.now() - startedAt;
      if (elapsed < 150) {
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
}): Promise<void> {
  stopActiveTts();

  if (params.preferOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    await speakOfflineBrowserTts(params.text, params.bcp47);
    return;
  }

  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text,
        bcp47: params.bcp47,
        voice: params.voice,
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Could not generate spoken audio.');
    }

    const data = (await response.json()) as { audioBase64: string; mimeType: string };
    const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
    activeAudioEl = audio;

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
    // Graceful fallback to on-device browser speech synthesis if network fails
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      await speakOfflineBrowserTts(params.text, params.bcp47);
      return;
    }
    throw err;
  }
}
