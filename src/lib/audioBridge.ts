import {
  base64ToBytes,
  base64ToInt16,
  computeRmsLevel,
  computeZeroCrossingRate,
  float32ToInt16Pcm,
  int16ToBase64,
  int16ToFloat32Pcm,
  StreamingResampler,
} from '../utils/audioPcm';
import {
  createSilencePcm16Base64,
  getDelayPresetMeta,
  SpeechTurnGate,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import {
  clearCachedSessionToken,
  fetchWithSession,
  getSessionToken,
} from './sessionClient';

export interface LiveSessionParams {
  sourceLang: string;
  targetLang: string;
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
  onDeviceNotice?: (message: string) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

/**
 * Zero-allocation AudioWorklet ring buffer processor:
 * pre-allocates a fixed Float32Array(2048) to prevent real-time audio-thread GC pauses.
 */
const PCM_WORKLET_CODE = `
class VerbaPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frameSize = 2048;
    this.ring = new Float32Array(this.frameSize);
    this.offset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const channel = input[0];
      let readIdx = 0;
      while (readIdx < channel.length) {
        const remaining = this.frameSize - this.offset;
        const toCopy = Math.min(remaining, channel.length - readIdx);
        this.ring.set(channel.subarray(readIdx, readIdx + toCopy), this.offset);
        this.offset += toCopy;
        readIdx += toCopy;
        if (this.offset >= this.frameSize) {
          const out = new Float32Array(this.ring);
          this.port.postMessage(out, [out.buffer]);
          this.offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('verba-pcm-capture', VerbaPcmCaptureProcessor);
`;

const IDLE_TIMEOUT_MS = 90_000;
const MAX_RECONNECT_ATTEMPTS = 3;

let sharedAudioCtx: AudioContext | null = null;
let sharedWorkletLoadedFor: WeakSet<AudioContext> = new WeakSet();

/**
 * Must be invoked synchronously inside a user tap/click handler so iOS Safari
 * unlocks the AudioContext before any async getUserMedia() or fetch() awaits.
 */
export function unlockSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtxCtor();
    sharedWorkletLoadedFor = new WeakSet();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinelLike>;
  };
}

export class LiveAudioBridge {
  private ws: WebSocket | null = null;
  private audioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentSinkNode: GainNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private resampler: StreamingResampler | null = null;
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
  private wakeLock: WakeLockSentinelLike | null = null;
  private visibilityHandler: (() => void) | null = null;
  private deviceChangeHandler: (() => void) | null = null;
  private lastSnapshotKey = '';

  async start(params: LiveSessionParams, callbacks: LiveBridgeCallbacks): Promise<void> {
    this.stopped = false;
    this.muted = false;
    this.sessionParams = params;
    this.callbacks = callbacks;
    this.reconnectAttempts = 0;
    this.resumptionHandle = null;
    this.lastSnapshotKey = '';
    this.turnGate = new SpeechTurnGate({ preset: params.delayPreset ?? 'natural' });
    this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());

    // Synchronously acquire & unlock shared AudioContext BEFORE any await (iOS Safari requirement)
    const audioCtx = unlockSharedAudioContext();
    if (!audioCtx) {
      throw new Error('Web Audio is not supported in this browser.');
    }
    this.audioCtx = audioCtx;
    this.nextStartTime = audioCtx.currentTime;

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

    // Abort cleanly if user stopped while getUserMedia was pending
    if (this.stopped) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    this.mediaStream = stream;
    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        if (!this.stopped) {
          this.callbacks.onError?.(
            'Microphone disconnected (e.g. Bluetooth audio switched). Tap Start to resume.',
          );
          this.stop();
        }
      };
    }

    await audioCtx.resume().catch(() => undefined);
    if (this.stopped) {
      this.cleanupAudioOnly();
      return;
    }

    await this.setupInputCapture(audioCtx, stream);
    if (this.stopped) {
      this.cleanupAudioOnly();
      return;
    }

    await this.acquireWakeLock();
    this.attachMobileListeners();
    this.resetIdleTimer();
    void this.openSocket(false);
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
    this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());
  }

  commitCurrentTurn(): boolean {
    if (this.stopped || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const action = this.turnGate.flushNow();
    this.dispatchGateAction(action.chunksToSend, action.commitTurn);
    this.emitGateSnapshotIfChanged(action.snapshot);
    return action.commitTurn;
  }

  interruptPlayback(): void {
    this.clearPlaybackQueue();
    this.turnGate.markTurnDelivered();
    this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());
  }

  private emitGateSnapshotIfChanged(snapshot: SpeechGateSnapshot): void {
    // Coalesce UI gate updates to ~10Hz countdown precision to prevent unnecessary React renders
    const roundedRemaining = Math.round(snapshot.pauseRemainingMs / 100);
    const key = `${snapshot.phase}|${roundedRemaining}|${snapshot.canCommitNow ? 1 : 0}|${snapshot.bufferedChunks > 0 ? 1 : 0}`;
    if (key !== this.lastSnapshotKey) {
      this.lastSnapshotKey = key;
      this.callbacks.onSpeechGateChange?.(snapshot);
    }
  }

  private async acquireWakeLock(): Promise<void> {
    try {
      const nav = navigator as unknown as NavigatorWithWakeLock;
      if (nav.wakeLock && !this.stopped) {
        this.wakeLock = await nav.wakeLock.request('screen');
      }
    } catch {
      // Non-fatal: unsupported or low-battery mode
    }
  }

  private releaseWakeLock(): void {
    if (this.wakeLock) {
      const lock = this.wakeLock;
      this.wakeLock = null;
      void lock.release().catch(() => undefined);
    }
  }

  private attachMobileListeners(): void {
    this.detachMobileListeners();
    this.visibilityHandler = () => {
      if (document.visibilityState === 'visible' && !this.stopped) {
        void this.acquireWakeLock();
        if (this.audioCtx?.state === 'suspended') {
          void this.audioCtx.resume().catch(() => undefined);
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    if (navigator.mediaDevices?.addEventListener) {
      this.deviceChangeHandler = () => {
        if (!this.stopped) {
          this.callbacks.onDeviceNotice?.('Audio device changed.');
        }
      };
      navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeHandler);
    }
  }

  private detachMobileListeners(): void {
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.deviceChangeHandler && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeHandler);
      this.deviceChangeHandler = null;
    }
  }

  private dispatchGateAction(chunksToSend: string[], commitTurn: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    for (const chunk of chunksToSend) {
      this.ws.send(JSON.stringify({ audio: chunk }));
    }
    if (commitTurn) {
      this.ws.send(JSON.stringify({ audio: this.silenceTailBase64 }));
      this.ws.send(JSON.stringify({ type: 'endOfTurn' }));
      this.callbacks.onTurnCommitted?.();
    }
  }

  private async setupInputCapture(audioCtx: AudioContext, stream: MediaStream): Promise<void> {
    const source = audioCtx.createMediaStreamSource(stream);
    this.sourceNode = source;
    const actualRate = audioCtx.sampleRate;
    const resampler = new StreamingResampler(actualRate, 16000);
    this.resampler = resampler;

    const handlePcmFrame = (samples: Float32Array) => {
      if (this.stopped || this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const isOutputPlaying = this.activeSources.size > 0;
      const rms = isOutputPlaying ? 0 : computeRmsLevel(samples);
      this.callbacks.onMicLevel?.(rms);

      // Voice-band heuristic: suppress pure DC rumble (<0.005 ZCR) or pure white hiss (>0.55 ZCR)
      const zcr = isOutputPlaying ? 0 : computeZeroCrossingRate(samples);
      const effectiveRms = zcr > 0.55 ? rms * 0.4 : rms;

      if (effectiveRms > 0.035) {
        this.resetIdleTimer();
      }
      const frameDurationMs = Math.max(20, (samples.length / actualRate) * 1000);
      const resampled = resampler.process(samples);
      if (resampled.length === 0) return;
      const base64Pcm = int16ToBase64(float32ToInt16Pcm(resampled));

      const action = this.turnGate.pushFrame(base64Pcm, effectiveRms, frameDurationMs, isOutputPlaying);
      this.dispatchGateAction(action.chunksToSend, action.commitTurn);
      this.emitGateSnapshotIfChanged(action.snapshot);
    };

    // Zero-gain sink keeps AudioWorklet active across Chromium & Safari without audio feedback
    const silentSink = audioCtx.createGain();
    silentSink.gain.value = 0;
    silentSink.connect(audioCtx.destination);
    this.silentSinkNode = silentSink;

    if (audioCtx.audioWorklet && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      try {
        if (!sharedWorkletLoadedFor.has(audioCtx)) {
          const blob = new Blob([PCM_WORKLET_CODE], { type: 'application/javascript' });
          const url = URL.createObjectURL(blob);
          try {
            await audioCtx.audioWorklet.addModule(url);
            sharedWorkletLoadedFor.add(audioCtx);
          } finally {
            URL.revokeObjectURL(url);
          }
        }
        if (this.stopped) return;
        const worklet = new AudioWorkletNode(audioCtx, 'verba-pcm-capture');
        worklet.port.onmessage = (evt) => {
          if (evt.data instanceof Float32Array) {
            handlePcmFrame(evt.data);
          }
        };
        this.workletNode = worklet;
        source.connect(worklet);
        worklet.connect(silentSink);
        return;
      } catch {
        // Fallback to ScriptProcessorNode below
      }
    }

    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    processor.onaudioprocess = (audioEvent) => {
      handlePcmFrame(audioEvent.inputBuffer.getChannelData(0));
    };
    source.connect(processor);
    processor.connect(silentSink);
  }

  private async openSocket(isReconnect: boolean, forceTokenRefresh = false): Promise<void> {
    if (this.stopped || !this.sessionParams) return;

    let sessionToken: string;
    try {
      sessionToken = await getSessionToken(forceTokenRefresh);
    } catch (err) {
      if (!this.stopped) {
        this.stopped = true;
        this.cleanupAudioOnly();
        this.callbacks.onError?.(
          err instanceof Error ? err.message : 'Unable to establish secure session.',
        );
      }
      return;
    }

    if (this.stopped || !this.sessionParams) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate`);
    this.ws = ws;

    const delayMeta = getDelayPresetMeta(this.sessionParams.delayPreset);
    const serverSilenceMs = delayMeta.id === 'instant' ? 500 : 450;

    ws.onopen = () => {
      if (this.stopped || !this.sessionParams) {
        ws.close(1000, 'Stopped');
        return;
      }
      // Send authenticated hello frame (tokens & resumptionHandle never appear in URL logs)
      ws.send(
        JSON.stringify({
          type: 'hello',
          token: sessionToken,
          sourceLang: this.sessionParams.sourceLang,
          targetLang: this.sessionParams.targetLang,
          autoDetect: Boolean(this.sessionParams.autoDetect),
          voicePreset: this.sessionParams.voicePreset ?? 'mirror',
          silenceMs: serverSilenceMs,
          ...(this.resumptionHandle ? { resumptionHandle: this.resumptionHandle } : {}),
        }),
      );
    };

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
            this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());
            break;
          case 'turnComplete':
            this.turnGate.markTurnDelivered();
            this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());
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
      if (closeEvent.code === 4401 && !forceTokenRefresh) {
        clearCachedSessionToken();
        this.scheduleReconnect('Refreshing secure session...', true);
        return;
      }
      if (closeEvent.code === 4429 || closeEvent.code === 1008) {
        this.stopped = true;
        this.cleanupAudioOnly();
        this.callbacks.onClose?.();
        return;
      }
      if (!this.reconnecting && closeEvent.code !== 1000) {
        this.scheduleReconnect('Connection interrupted. Reconnecting...');
      } else if (!this.reconnecting) {
        this.cleanupAudioOnly();
        this.callbacks.onClose?.();
      }
    };
  }

  private scheduleReconnect(reason: string, forceTokenRefresh = false): void {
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
        void this.openSocket(true, forceTokenRefresh);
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
    if (!this.audioCtx || this.stopped) return;
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    const int16 = base64ToInt16(base64Pcm);
    if (int16.length === 0) return;
    const float32 = int16ToFloat32Pcm(int16);
    this.callbacks.onOutputLevel?.(computeRmsLevel(float32));

    // Web Audio natively resamples 24kHz buffers to the shared AudioContext's device rate
    const audioBuffer = this.audioCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = this.audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioCtx.destination);

    const now = this.audioCtx.currentTime;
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
        this.emitGateSnapshotIfChanged(this.turnGate.getSnapshot());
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
    if (this.audioCtx) {
      this.nextStartTime = this.audioCtx.currentTime;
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
    this.releaseWakeLock();
    this.detachMobileListeners();
    this.turnGate.reset();
    this.resampler?.reset();
    this.resampler = null;
    this.clearPlaybackQueue();

    try {
      this.workletNode?.disconnect();
      this.processor?.disconnect();
      this.sourceNode?.disconnect();
      this.silentSinkNode?.disconnect();
    } catch {
      // ignore
    }
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode = null;
    }
    this.processor = null;
    this.sourceNode = null;
    this.silentSinkNode = null;

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.mediaStream = null;
    }
    this.audioCtx = null;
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
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeTtsCancel: (() => void) | null = null;

export function stopActiveTts(): void {
  if (activeTtsCancel) {
    const cancel = activeTtsCancel;
    activeTtsCancel = null;
    cancel();
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // already stopped
    }
    activeBufferSource = null;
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
  langCode: string;
  bcp47: string;
  voice?: string;
  preferOffline?: boolean;
  onStart?: () => void;
}): Promise<void> {
  stopActiveTts();
  // Unlock shared AudioContext synchronously during user gesture for iOS Safari playback
  const unlockedCtx = unlockSharedAudioContext();

  if (params.preferOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    params.onStart?.();
    await speakOfflineBrowserTts(params.text, params.bcp47);
    return;
  }

  try {
    const response = await fetchWithSession('/api/tts', {
      method: 'POST',
      body: JSON.stringify({
        text: params.text,
        langCode: params.langCode,
        voice: params.voice,
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Could not generate spoken audio.');
    }

    const data = (await response.json()) as { audioBase64: string; mimeType: string };

    // Prefer decoding & playing via unlocked Web AudioContext (iOS Safari autoplay-safe)
    if (unlockedCtx) {
      try {
        if (unlockedCtx.state === 'suspended') {
          await unlockedCtx.resume();
        }
        const rawBytes = base64ToBytes(data.audioBase64);
        const arrayBuf = rawBytes.buffer.slice(
          rawBytes.byteOffset,
          rawBytes.byteOffset + rawBytes.byteLength,
        ) as ArrayBuffer;
        const decoded = await unlockedCtx.decodeAudioData(arrayBuf);
        const src = unlockedCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(unlockedCtx.destination);
        activeBufferSource = src;
        params.onStart?.();

        await new Promise<void>((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            if (activeBufferSource === src) activeBufferSource = null;
            if (activeTtsCancel === finish) activeTtsCancel = null;
            resolve();
          };
          activeTtsCancel = finish;
          src.onended = finish;
          src.start(0);
        });
        return;
      } catch {
        // Fallback to HTMLAudioElement below
      }
    }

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
