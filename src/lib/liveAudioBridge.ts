import {
  amplitudeToDbFs,
  CLIP_THRESHOLD_DB,
  computePeakLevel,
  computePcmSpectrumBands,
  DB_FLOOR,
  EMPTY_SPECTRUM_BANDS,
  EMPTY_WAVEFORM_SAMPLES,
  evaluateBufferHealth,
  extractLogSpectrumFromBytes,
  extractWaveformSamples,
  SPECTRUM_BAND_COUNT,
  WAVEFORM_SAMPLE_COUNT,
  type AudioCaptureEngine,
  type AudioDiagnosticsSnapshot,
} from '../utils/audioDiagnostics';
import {
  base64ToInt16,
  computeRmsLevel,
  int16ToFloat32Pcm,
  StreamingResampler,
} from '../utils/audioPcm';
import {
  createSilencePcm16Base64,
  SpeechTurnGate,
  type SpeechGateSnapshot,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';

export interface LiveSessionParams {
  sourceLang: string;
  targetLang: string;
  autoDetect?: boolean;
  voicePreset?: string;
  tone?: 'polite' | 'casual';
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
  onQuotaUpdate?: (remainingMinutes: number) => void;
  onDiagnostics?: (snapshot: AudioDiagnosticsSnapshot) => void;
  onIdleTimeout?: () => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

export type LiveTicketResult = string | { ticket: string; remainingMinutes?: number };

export interface LiveAudioBridgeDeps {
  /** Fetches a single-use WebSocket ticket. Reject with `name: 'ApiAuthError'` to stop retrying. */
  getTicket: () => Promise<LiveTicketResult>;
}

interface ServerMessage {
  type?: string;
  text?: string;
  data?: string;
  message?: string;
  handle?: string;
  fatal?: boolean;
  remainingMinutes?: number;
}

const CAPTURE_RATE = 16_000;
const PLAYBACK_RATE = 24_000;
const CHUNK_SECONDS = 0.128;
const IDLE_TIMEOUT_MS = 90_000;
const MAX_RECONNECT_ATTEMPTS = 3;
const SPEECH_LEVEL = 0.018;

function describeMicrophoneError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone access is blocked. Allow it in your browser’s site settings, or type a phrase instead.';
  }
  if (name === 'NotFoundError') return 'No microphone was found. Connect one, or type a phrase instead.';
  if (name === 'NotReadableError') return 'Another app is using the microphone. Close it and try again.';
  return 'The microphone could not be started.';
}

/**
 * One live interpreting session: microphone, speech gate, WebSocket and speaker.
 *
 * Invariant: the microphone is on only while the session is running. Every ending, including
 * stop() during the permission prompt, a fatal error, or a failed reconnect, goes through
 * release(), and every asynchronous step checks `stopped` before it touches a device.
 */
export class LiveAudioBridge {
  private readonly getTicket: () => Promise<LiveTicketResult>;
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private inputFreqBytes: Uint8Array<ArrayBuffer> | null = null;
  private captureEngine: AudioCaptureEngine = 'Standby';
  private lastFrameAt = 0;
  private smoothedJitterMs = 0;
  private droppedFrames = 0;
  private lastCommitAt = 0;
  private networkRttMs: number | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private stopped = false;
  private muted = false;
  private callbacks: LiveBridgeCallbacks = {};
  private sessionParams: LiveSessionParams | null = null;
  private resumptionHandle: string | null = null;
  private wasReady = false;
  private reconnectAttempts = 0;
  private refreshAfterTurn = false;
  private lastServerError: { message: string; fatal: boolean } | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private turnGate = new SpeechTurnGate({ preset: 'natural' });
  private readonly silenceTailBase64 = createSilencePcm16Base64(360);

  constructor(deps: LiveAudioBridgeDeps) {
    this.getTicket = deps.getTicket;
  }

  /** Starts the session. Create a new bridge for each session; rejects if it cannot start. */
  async start(params: LiveSessionParams, callbacks: LiveBridgeCallbacks): Promise<void> {
    this.sessionParams = params;
    this.callbacks = callbacks;
    this.turnGate = new SpeechTurnGate({ preset: params.delayPreset ?? 'natural' });
    this.publishGate();

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser does not support microphone access.');
    }

    // Unlock playback AudioContext synchronously inside the user's tap gesture (required on iOS Safari).
    try {
      this.outputCtx = new AudioContext({ sampleRate: PLAYBACK_RATE });
      this.nextStartTime = this.outputCtx.currentTime;
      if (this.outputCtx.state === 'suspended') {
        void this.outputCtx.resume?.();
      }
    } catch {
      this.outputCtx = null;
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
      this.stop();
      throw new Error(describeMicrophoneError(err), { cause: err });
    }
    if (this.stopped) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.mediaStream = stream;

    try {
      if (!this.outputCtx) {
        this.outputCtx = new AudioContext({ sampleRate: PLAYBACK_RATE });
        this.nextStartTime = this.outputCtx.currentTime;
      }
      await this.setupInputCapture(stream);
    } catch (err) {
      this.stop();
      throw new Error('Audio could not be started in this browser.', { cause: err });
    }
    if (this.stopped) return;
    this.resetIdleTimer();
    await this.openSocket(false);
  }

  setMuted(muted: boolean): void {
    if (muted) {
      // Send what was already said; otherwise it would sit in the buffer until unmuted.
      if (this.turnGate.getSnapshot().canCommitNow) this.commitCurrentTurn();
      this.callbacks.onMicLevel?.(0);
    }
    this.muted = muted;
  }

  setDelayPreset(preset: TranslationDelayPreset): void {
    if (this.sessionParams) this.sessionParams = { ...this.sessionParams, delayPreset: preset };
    this.turnGate.setPreset(preset);
    this.publishGate();
  }

  commitCurrentTurn(): boolean {
    if (this.stopped || !this.isSocketOpen()) return false;
    const action = this.turnGate.flushNow();
    this.dispatchGateAction(action.chunksToSend, action.commitTurn);
    this.callbacks.onSpeechGateChange?.(action.snapshot);
    return action.commitTurn;
  }

  interruptPlayback(): void {
    this.clearPlaybackQueue();
    this.turnGate.markTurnDelivered();
    this.publishGate();
  }

  /** Ends the session and releases the microphone. Safe to call at any time, more than once. */
  stop(): void {
    this.stopped = true;
    this.release();
  }

  private publishGate(): void {
    this.callbacks.onSpeechGateChange?.(this.turnGate.getSnapshot());
  }

  private isSocketOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private fail(message: string): void {
    if (this.stopped) return;
    this.stop();
    this.callbacks.onError?.(message);
  }

  private dispatchGateAction(chunksToSend: string[], commitTurn: boolean): void {
    if (!this.ws || !this.isSocketOpen()) return;
    for (const audio of chunksToSend) this.ws.send(JSON.stringify({ audio }));
    if (commitTurn) {
      // A short silence plus an explicit end-of-turn makes the model translate right away.
      this.ws.send(JSON.stringify({ audio: this.silenceTailBase64 }));
      this.ws.send(JSON.stringify({ type: 'endOfTurn' }));
      this.lastCommitAt = performance.now();
      this.callbacks.onTurnCommitted?.();
    }
  }

  private emitDiagnostics(params: {
    signalActive: boolean;
    rmsLevel: number;
    peakLevel: number;
    queuedChunks: number;
    spectrumBands: number[];
    waveformSamples: number[];
  }): void {
    if (!this.callbacks.onDiagnostics) return;
    const inputRate = this.inputCtx?.sampleRate ?? CAPTURE_RATE;
    const outputRate = this.outputCtx?.sampleRate ?? PLAYBACK_RATE;
    const inputBase = ((this.inputCtx?.baseLatency ?? 0) + (this.outputCtx?.baseLatency ?? 0)) * 1000;
    const audioBaseLatencyMs = inputBase > 0 ? Math.max(4, Math.round(inputBase)) : 12;
    const latencyMs =
      this.networkRttMs !== null ? audioBaseLatencyMs + this.networkRttMs : audioBaseLatencyMs;
    const health = evaluateBufferHealth({
      isLive: true,
      jitterMs: this.smoothedJitterMs,
      droppedFrames: this.droppedFrames,
      queuedChunks: params.queuedChunks,
      reconnectAttempts: this.reconnectAttempts,
    });
    const rmsDbFs = params.signalActive ? amplitudeToDbFs(params.rmsLevel) : DB_FLOOR;
    const peakDbFs = params.signalActive ? amplitudeToDbFs(params.peakLevel) : DB_FLOOR;

    this.callbacks.onDiagnostics({
      isLive: true,
      isTestingMic: false,
      signalActive: params.signalActive,
      latencyMs,
      audioBaseLatencyMs,
      networkRttMs: this.networkRttMs,
      bufferHealthPct: health.percent,
      bufferStatus: health.status,
      sampleRateHz: inputRate,
      outputSampleRateHz: outputRate,
      captureEngine: this.captureEngine,
      queuedChunks: params.queuedChunks,
      jitterMs: Math.round(this.smoothedJitterMs),
      droppedFrames: this.droppedFrames,
      rmsDbFs,
      peakDbFs,
      clipping: peakDbFs >= CLIP_THRESHOLD_DB,
      spectrumBands: params.signalActive ? params.spectrumBands : EMPTY_SPECTRUM_BANDS,
      waveformSamples: params.signalActive ? params.waveformSamples : EMPTY_WAVEFORM_SAMPLES,
    });
  }

  private async setupInputCapture(stream: MediaStream): Promise<void> {
    let ctx = new AudioContext({ sampleRate: CAPTURE_RATE });
    let source: MediaStreamAudioSourceNode;
    try {
      source = ctx.createMediaStreamSource(stream);
    } catch {
      // Firefox refuses a context whose rate differs from the microphone's: capture at the native
      // rate and let float32ToBase64Pcm16 downsample.
      void ctx.close();
      ctx = new AudioContext();
      source = ctx.createMediaStreamSource(stream);
    }
    this.inputCtx = ctx;
    this.sourceNode = source;
    if (typeof ctx.createAnalyser === 'function') {
      try {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        this.inputAnalyser = analyser;
        this.inputFreqBytes = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        this.inputAnalyser = null;
        this.inputFreqBytes = null;
      }
    }
    const rate = ctx.sampleRate;
    const resampler = new StreamingResampler(rate, CAPTURE_RATE);

    const handleFrame = (samples: Float32Array) => {
      if (this.stopped || this.muted || !this.isSocketOpen()) return;
      const now = performance.now();
      const frameMs = (samples.length / rate) * 1000;
      if (this.lastFrameAt > 0) {
        const dt = now - this.lastFrameAt;
        const delta = Math.abs(dt - frameMs);
        this.smoothedJitterMs = this.smoothedJitterMs * 0.75 + delta * 0.25;
        if (dt > frameMs * 1.9 + 35) this.droppedFrames += 1;
      }
      this.lastFrameAt = now;

      const isOutputPlaying = this.activeSources.size > 0;
      const level = isOutputPlaying ? 0 : computeRmsLevel(samples);
      this.callbacks.onMicLevel?.(level);
      if (level > SPEECH_LEVEL) this.resetIdleTimer();
      const action = this.turnGate.pushFrame(
        resampler.processToBase64Pcm16(samples),
        level,
        frameMs,
        isOutputPlaying,
      );
      this.dispatchGateAction(action.chunksToSend, action.commitTurn);
      this.callbacks.onSpeechGateChange?.(action.snapshot);

      if (!isOutputPlaying && this.callbacks.onDiagnostics) {
        let bands: number[];
        if (this.inputAnalyser && this.inputFreqBytes) {
          this.inputAnalyser.getByteFrequencyData(this.inputFreqBytes);
          bands = extractLogSpectrumFromBytes(this.inputFreqBytes, rate, SPECTRUM_BAND_COUNT);
        } else {
          bands = computePcmSpectrumBands(samples, rate, SPECTRUM_BAND_COUNT);
        }
        this.emitDiagnostics({
          signalActive: true,
          rmsLevel: level,
          peakLevel: computePeakLevel(samples),
          queuedChunks: action.snapshot.bufferedChunks + this.activeSources.size,
          spectrumBands: bands,
          waveformSamples: extractWaveformSamples(samples, WAVEFORM_SAMPLE_COUNT),
        });
      }
    };

    if (ctx.audioWorklet) {
      try {
        await ctx.audioWorklet.addModule('/pcm-capture.worklet.js');
        if (this.stopped) return;
        const worklet = new AudioWorkletNode(ctx, 'verba-pcm-capture', {
          processorOptions: { chunkSize: Math.round(rate * CHUNK_SECONDS) },
        });
        worklet.port.onmessage = (event) => {
          if (event.data instanceof Float32Array) handleFrame(event.data);
        };
        this.workletNode = worklet;
        this.captureEngine = 'AudioWorklet';
        source.connect(worklet);
        return;
      } catch {
        if (this.stopped) return;
        // Fall back to the older capture API below.
      }
    }

    const processor = ctx.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    this.captureEngine = 'ScriptProcessor';
    processor.onaudioprocess = (event) => handleFrame(event.inputBuffer.getChannelData(0));
    source.connect(processor);
    processor.connect(ctx.destination);
  }

  private async openSocket(isReconnect: boolean): Promise<void> {
    const params = this.sessionParams;
    if (this.stopped || !params) return;

    let ticket: string;
    try {
      const ticketResult = await this.getTicket();
      if (typeof ticketResult === 'string') {
        ticket = ticketResult;
      } else {
        ticket = ticketResult.ticket;
        if (typeof ticketResult.remainingMinutes === 'number') {
          this.callbacks.onQuotaUpdate?.(ticketResult.remainingMinutes);
        }
      }
    } catch (err) {
      if (this.stopped) return;
      const isFatalTicketError =
        err instanceof Error &&
        (err.name === 'ApiAuthError' ||
          (err.name === 'ApiRateLimitError' && /live voice limit/i.test(err.message)));
      if (isReconnect && !isFatalTicketError) {
        this.scheduleReconnect('Still reconnecting…');
        return;
      }
      const message = err instanceof Error ? err.message : 'Live translation could not start.';
      if (isReconnect) {
        this.fail(message);
        return;
      }
      this.stop();
      throw new Error(message, { cause: err });
    }
    if (this.stopped) return;

    const query = new URLSearchParams({
      ticket,
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      // The client gate already waited for the pause, so the server can answer quickly.
      silenceMs: params.delayPreset === 'instant' ? '500' : '450',
    });
    if (params.autoDetect) query.set('autoDetect', '1');
    if (params.voicePreset) query.set('voicePreset', params.voicePreset);
    if (params.tone) query.set('tone', params.tone);
    if (this.resumptionHandle) query.set('resumptionHandle', this.resumptionHandle);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate?${query}`);
    this.ws = ws;
    this.lastServerError = null;

    // `ws !== this.ws` means this socket was replaced, so its late events must be ignored.
    ws.onmessage = (event) => {
      if (this.stopped || ws !== this.ws) return;
      let message: ServerMessage;
      try {
        message = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(message, isReconnect);
    };
    ws.onclose = (event) => {
      if (this.stopped || ws !== this.ws) return;
      this.ws = null;
      if (this.lastServerError?.fatal) {
        this.fail(this.lastServerError.message);
      } else if (event.code === 1000) {
        this.stop();
        this.callbacks.onClose?.();
      } else if (!this.wasReady) {
        this.fail(this.lastServerError?.message ?? 'Could not reach Verba. Check your connection.');
      } else {
        this.scheduleReconnect('Connection interrupted. Reconnecting…');
      }
    };
  }

  private handleServerMessage(message: ServerMessage, isReconnect: boolean): void {
    switch (message.type) {
      case 'ready':
        this.wasReady = true;
        this.resetIdleTimer();
        if (typeof message.remainingMinutes === 'number') {
          this.callbacks.onQuotaUpdate?.(message.remainingMinutes);
        }
        if (isReconnect) this.callbacks.onReconnected?.();
        else this.callbacks.onReady?.();
        break;
      case 'quota':
        if (typeof message.remainingMinutes === 'number') {
          this.callbacks.onQuotaUpdate?.(message.remainingMinutes);
        }
        break;
      case 'idleTimeout':
        this.stop();
        this.callbacks.onIdleTimeout?.();
        break;
      case 'inputTranscript':
        this.markHealthy();
        if (message.text) this.callbacks.onInputTranscript?.(message.text);
        break;
      case 'outputTranscript':
        this.markHealthy();
        this.recordTurnRtt();
        if (message.text) this.callbacks.onOutputTranscript?.(message.text);
        break;
      case 'audio':
        this.markHealthy();
        this.recordTurnRtt();
        if (message.data) this.enqueuePcm24k(message.data);
        break;
      case 'interrupted':
        this.interruptPlayback();
        break;
      case 'turnComplete':
        this.turnGate.markTurnDelivered();
        this.publishGate();
        this.callbacks.onTurnComplete?.();
        if (this.refreshAfterTurn) this.scheduleReconnect('Refreshing the connection…');
        break;
      case 'sessionResumption':
        if (message.handle) this.resumptionHandle = message.handle;
        break;
      case 'goAway':
        // Google ends long sessions with a warning. Finish the current sentence before switching.
        if (this.turnGate.getSnapshot().phase === 'listening') {
          this.scheduleReconnect('Refreshing the connection…');
        } else {
          this.refreshAfterTurn = true;
        }
        break;
      case 'error':
        // The server closes the socket next; onclose decides between reconnecting and stopping.
        this.lastServerError = {
          message: message.message || 'Live translation stopped unexpectedly.',
          fatal: message.fatal === true,
        };
        break;
    }
  }

  /** Real traffic, not just an accepted connection, proves a reconnect worked. */
  private markHealthy(): void {
    this.reconnectAttempts = 0;
    this.resetIdleTimer();
  }

  private recordTurnRtt(): void {
    if (this.lastCommitAt <= 0) return;
    this.networkRttMs = Math.max(8, Math.round(performance.now() - this.lastCommitAt));
    this.lastCommitAt = 0;
  }

  private scheduleReconnect(reason: string): void {
    if (this.stopped) return;
    this.refreshAfterTurn = false;
    const previous = this.ws;
    this.ws = null;
    previous?.close(1000, 'Reconnecting');

    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.fail('Connection lost. Start again when you are back online.');
      return;
    }
    this.reconnectAttempts += 1;
    this.callbacks.onReconnecting?.(reason);
    this.reconnectTimer = setTimeout(() => {
      void this.openSocket(true);
    }, 600 * this.reconnectAttempts);
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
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
    const rmsLevel = computeRmsLevel(float32);
    this.callbacks.onOutputLevel?.(rmsLevel);
    if (this.callbacks.onDiagnostics) {
      this.emitDiagnostics({
        signalActive: true,
        rmsLevel,
        peakLevel: computePeakLevel(float32),
        queuedChunks: this.activeSources.size + 1,
        spectrumBands: computePcmSpectrumBands(float32, PLAYBACK_RATE, SPECTRUM_BAND_COUNT),
        waveformSamples: extractWaveformSamples(float32, WAVEFORM_SAMPLE_COUNT),
      });
    }

    const audioBuffer = this.outputCtx.createBuffer(1, float32.length, PLAYBACK_RATE);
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
      const wasActive = this.activeSources.delete(source);
      if (wasActive && this.activeSources.size === 0) {
        this.callbacks.onOutputLevel?.(0);
        this.callbacks.onOutputPlayingChange?.(false);
        this.turnGate.markTurnDelivered();
        this.publishGate();
      }
    };
    source.start(startAt);
  }

  private clearPlaybackQueue(): void {
    if (this.activeSources.size === 0) return;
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

  private release(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.idleTimer = null;
    this.reconnectTimer = null;

    const ws = this.ws;
    this.ws = null;
    ws?.close(1000, 'Session ended');

    this.turnGate.reset();
    this.clearPlaybackQueue();
    this.workletNode?.disconnect();
    this.processor?.disconnect();
    this.inputAnalyser?.disconnect();
    this.sourceNode?.disconnect();
    this.workletNode = null;
    this.processor = null;
    this.inputAnalyser = null;
    this.inputFreqBytes = null;
    this.sourceNode = null;
    this.captureEngine = 'Standby';
    this.lastFrameAt = 0;
    this.smoothedJitterMs = 0;
    this.droppedFrames = 0;
    this.lastCommitAt = 0;
    this.networkRttMs = null;

    for (const track of this.mediaStream?.getTracks() ?? []) track.stop();
    this.mediaStream = null;
    void this.inputCtx?.close();
    void this.outputCtx?.close();
    this.inputCtx = null;
    this.outputCtx = null;
  }
}
