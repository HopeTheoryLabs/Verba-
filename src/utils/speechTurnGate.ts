export type TranslationDelayPreset = 'natural' | 'thoughtful' | 'manual' | 'instant';

export interface DelayPresetMeta {
  id: TranslationDelayPreset;
  label: string;
  shortLabel: string;
  pauseMs: number;
  description: string;
}

export const DELAY_PRESET_STORAGE_KEY = 'verba_translation_delay_v1';

const DEFAULT_DELAY_PRESET: DelayPresetMeta = {
  id: 'natural',
  label: 'Natural Pause (1.2s)',
  shortLabel: '1.2s pause',
  pauseMs: 1200,
  description: 'Waits 1.2s after you finish speaking before translating.',
};

export const TRANSLATION_DELAY_PRESETS: DelayPresetMeta[] = [
  DEFAULT_DELAY_PRESET,
  {
    id: 'thoughtful',
    label: 'Thoughtful (2.2s)',
    shortLabel: '2.2s pause',
    pauseMs: 2200,
    description: 'Allows longer pauses mid-sentence before translating.',
  },
  {
    id: 'manual',
    label: 'Manual (Tap to Send)',
    shortLabel: 'Manual',
    pauseMs: 0,
    description: 'Records until you tap Translate Now — zero interruptions.',
  },
  {
    id: 'instant',
    label: 'Instant (Live)',
    shortLabel: 'Instant',
    pauseMs: 300,
    description: 'Streams speech continuously with minimal delay.',
  },
];

export function getDelayPresetMeta(preset: string | null | undefined): DelayPresetMeta {
  const found = TRANSLATION_DELAY_PRESETS.find((p) => p.id === preset);
  return found ?? DEFAULT_DELAY_PRESET;
}

export function sanitizeDelayPreset(value: string | null | undefined): TranslationDelayPreset {
  return getDelayPresetMeta(value).id;
}

export type SpeechGatePhase = 'listening' | 'recording' | 'waiting_pause' | 'translating';

export interface SpeechGateSnapshot {
  phase: SpeechGatePhase;
  /** Remaining silence milliseconds before the buffered turn is committed. */
  pauseRemainingMs: number;
  /** Total configured silence delay in milliseconds (0 in manual mode). */
  pauseTotalMs: number;
  /** 0..1 progress through the silence pause countdown. */
  pauseProgress: number;
  /** Number of buffered 16kHz PCM chunks waiting to be sent. */
  bufferedChunks: number;
  /** True when user has recorded speech that can be manually sent right now. */
  canCommitNow: boolean;
  /** Current estimated ambient noise floor (0..1 meter scale). */
  noiseFloor: number;
}

export interface SpeechGateFrameAction {
  /** Base64 16kHz PCM chunks to send immediately over WebSocket. */
  chunksToSend: string[];
  /** True when an end-of-turn signal should follow `chunksToSend`. */
  commitTurn: boolean;
  /** Current state snapshot for the UI visualizer and countdown indicator. */
  snapshot: SpeechGateSnapshot;
}

export interface SpeechTurnGateOptions {
  preset: TranslationDelayPreset;
  /** Minimum baseline RMS level (0..1 meter scale) required for speech onset. */
  speechThreshold?: number;
  /** Enable adaptive background noise floor tracking for noisy airports/cafes. */
  adaptiveNoiseFloor?: boolean;
  /** Signal-to-noise multiplier above ambient floor for speech onset. */
  snrOnsetRatio?: number;
  /** Cooldown (ms) after translated audio playback ends to suppress speaker/room echo tail. */
  echoHangoverMs?: number;
  /** Maximum number of pre-roll frames kept before speech onset so first syllables aren't clipped. */
  preRollFrames?: number;
  /** Safety cap on buffered frames (~128ms each) so memory stays bounded. */
  maxBufferedFrames?: number;
  /** Minimum speech duration (ms) required before a pause triggers translation (filters clicks/coughs). */
  minSpeechMs?: number;
}

/**
 * Deterministic client-side Adaptive Voice Activity & Speech Pause Gate.
 *
 * Key capabilities:
 * 1. Adaptive background noise-floor estimation with onset/offset hysteresis so noisy cafes/airports
 *    don't falsely trigger recording.
 * 2. Optional external neural VAD probability input (`vadSpeechProb`) blended cleanly when available.
 * 3. Pre-roll ring buffer preserving opening syllables.
 * 4. Cancellable natural pause countdown (1.2s / 2.2s / Manual / Instant).
 * 5. Half-duplex echo guard with post-playback hangover cooldown (~320ms) to block room reverb.
 */
export class SpeechTurnGate {
  private preset: TranslationDelayPreset;
  private speechThreshold: number;
  private adaptiveNoiseFloor: boolean;
  private snrOnsetRatio: number;
  private echoHangoverMs: number;
  private preRollFrames: number;
  private maxBufferedFrames: number;
  private minSpeechMs: number;

  private preRoll: string[] = [];
  private utteranceChunks: string[] = [];
  private phase: SpeechGatePhase = 'listening';
  private speechDurationMs = 0;
  private silenceDurationMs = 0;
  private awaitingModelResponse = false;
  private noiseFloor = 0.01;
  private wasOutputPlaying = false;
  private echoCooldownRemainingMs = 0;
  private inSpeechHysteresis = false;

  constructor(options: SpeechTurnGateOptions) {
    this.preset = options.preset;
    this.speechThreshold = options.speechThreshold ?? 0.035;
    this.adaptiveNoiseFloor = options.adaptiveNoiseFloor ?? true;
    this.snrOnsetRatio = options.snrOnsetRatio ?? 2.2;
    this.echoHangoverMs = options.echoHangoverMs ?? 320;
    this.preRollFrames = options.preRollFrames ?? 4;
    this.maxBufferedFrames = options.maxBufferedFrames ?? 320; // ~40s @ 128ms/frame
    this.minSpeechMs = options.minSpeechMs ?? 240;
  }

  getPreset(): TranslationDelayPreset {
    return this.preset;
  }

  setPreset(preset: TranslationDelayPreset): void {
    this.preset = preset;
    if (this.phase === 'waiting_pause' && preset === 'manual') {
      this.phase = 'recording';
      this.silenceDurationMs = 0;
    }
  }

  markTurnDelivered(): void {
    this.awaitingModelResponse = false;
    if (this.utteranceChunks.length === 0) {
      this.phase = 'listening';
      this.silenceDurationMs = 0;
      this.speechDurationMs = 0;
    }
  }

  reset(): void {
    this.preRoll = [];
    this.utteranceChunks = [];
    this.phase = 'listening';
    this.speechDurationMs = 0;
    this.silenceDurationMs = 0;
    this.awaitingModelResponse = false;
    this.noiseFloor = 0.01;
    this.wasOutputPlaying = false;
    this.echoCooldownRemainingMs = 0;
    this.inSpeechHysteresis = false;
  }

  getSnapshot(): SpeechGateSnapshot {
    const pauseTotalMs = getDelayPresetMeta(this.preset).pauseMs;
    const pauseRemainingMs =
      this.phase === 'waiting_pause' && pauseTotalMs > 0
        ? Math.max(0, pauseTotalMs - this.silenceDurationMs)
        : pauseTotalMs;
    const pauseProgress =
      this.phase === 'waiting_pause' && pauseTotalMs > 0
        ? Math.min(1, Math.max(0, this.silenceDurationMs / pauseTotalMs))
        : 0;

    return {
      phase: this.phase,
      pauseRemainingMs,
      pauseTotalMs,
      pauseProgress,
      bufferedChunks: this.utteranceChunks.length,
      canCommitNow:
        this.preset !== 'instant' &&
        this.utteranceChunks.length > 0 &&
        this.speechDurationMs >= this.minSpeechMs,
      noiseFloor: Number(this.noiseFloor.toFixed(4)),
    };
  }

  private classifySpeech(rms: number, vadSpeechProb?: number): boolean {
    if (typeof vadSpeechProb === 'number' && Number.isFinite(vadSpeechProb)) {
      const probThreshold = this.inSpeechHysteresis ? 0.38 : 0.55;
      const isVoice = vadSpeechProb >= probThreshold && rms >= this.speechThreshold * 0.5;
      this.inSpeechHysteresis = isVoice;
      return isVoice;
    }

    const onsetThreshold = this.adaptiveNoiseFloor
      ? Math.max(this.speechThreshold, this.noiseFloor * this.snrOnsetRatio + 0.012)
      : this.speechThreshold;
    const offsetThreshold = this.adaptiveNoiseFloor
      ? Math.max(this.speechThreshold * 0.72, this.noiseFloor * 1.45 + 0.006)
      : this.speechThreshold * 0.75;

    const threshold = this.inSpeechHysteresis ? offsetThreshold : onsetThreshold;
    const isSpeech = rms >= threshold;
    this.inSpeechHysteresis = isSpeech;

    // Update ambient noise floor slowly during non-speech (or fast downward drop)
    if (this.adaptiveNoiseFloor) {
      if (!isSpeech) {
        const alpha = rms < this.noiseFloor ? 0.18 : 0.06;
        this.noiseFloor = Math.max(
          0.005,
          Math.min(0.28, this.noiseFloor * (1 - alpha) + rms * alpha),
        );
      } else if (rms < this.noiseFloor) {
        this.noiseFloor = Math.max(0.005, this.noiseFloor * 0.92 + rms * 0.08);
      }
    }

    return isSpeech;
  }

  pushFrame(
    base64Pcm: string,
    rms: number,
    frameDurationMs: number,
    isOutputPlaying = false,
    vadSpeechProb?: number,
  ): SpeechGateFrameAction {
    // Half-duplex echo guard + post-playback reverb hangover cooldown
    if (isOutputPlaying) {
      this.wasOutputPlaying = true;
      this.echoCooldownRemainingMs = this.echoHangoverMs;
      this.inSpeechHysteresis = false;
      return {
        chunksToSend: [],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }

    if (this.wasOutputPlaying || this.echoCooldownRemainingMs > 0) {
      this.wasOutputPlaying = false;
      this.echoCooldownRemainingMs = Math.max(0, this.echoCooldownRemainingMs - frameDurationMs);
      if (this.echoCooldownRemainingMs > 0) {
        return {
          chunksToSend: [],
          commitTurn: false,
          snapshot: this.getSnapshot(),
        };
      }
    }

    const isSpeech = this.classifySpeech(rms, vadSpeechProb);

    // Instant mode streams live directly without client-side buffering
    if (this.preset === 'instant') {
      this.phase = isSpeech ? 'recording' : 'listening';
      return {
        chunksToSend: [base64Pcm],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }

    // Waiting for speaker to begin talking
    if (this.utteranceChunks.length === 0) {
      if (!isSpeech) {
        this.preRoll.push(base64Pcm);
        if (this.preRoll.length > this.preRollFrames) {
          this.preRoll.shift();
        }
        this.phase = this.awaitingModelResponse ? 'translating' : 'listening';
        return {
          chunksToSend: [],
          commitTurn: false,
          snapshot: this.getSnapshot(),
        };
      }

      // Speech onset detected — prepend pre-roll so opening syllables are preserved
      this.awaitingModelResponse = false;
      this.utteranceChunks = [...this.preRoll, base64Pcm];
      this.preRoll = [];
      this.speechDurationMs = frameDurationMs;
      this.silenceDurationMs = 0;
      this.phase = 'recording';
      return {
        chunksToSend: [],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }

    // Actively capturing an utterance
    this.utteranceChunks.push(base64Pcm);

    if (isSpeech) {
      this.speechDurationMs += frameDurationMs;
      this.silenceDurationMs = 0;
      this.phase = 'recording';
    } else {
      this.silenceDurationMs += frameDurationMs;
      if (this.preset !== 'manual' && this.speechDurationMs >= this.minSpeechMs) {
        this.phase = 'waiting_pause';
      }
    }

    // Safety cap: if speaker talks continuously past safety window in auto-pause mode, flush cleanly
    if (this.utteranceChunks.length >= this.maxBufferedFrames && this.preset !== 'manual') {
      return this.flushInternal();
    }

    // Check if silence pause threshold has been satisfied
    const pauseTargetMs = getDelayPresetMeta(this.preset).pauseMs;
    if (this.preset !== 'manual' && pauseTargetMs > 0) {
      if (this.speechDurationMs < this.minSpeechMs && this.silenceDurationMs >= 500) {
        // Brief noise burst (tap/cough) — discard cleanly without triggering translation
        this.utteranceChunks = [];
        this.speechDurationMs = 0;
        this.silenceDurationMs = 0;
        this.phase = 'listening';
        return {
          chunksToSend: [],
          commitTurn: false,
          snapshot: this.getSnapshot(),
        };
      }

      if (this.speechDurationMs >= this.minSpeechMs && this.silenceDurationMs >= pauseTargetMs) {
        return this.flushInternal();
      }
    }

    return {
      chunksToSend: [],
      commitTurn: false,
      snapshot: this.getSnapshot(),
    };
  }

  flushNow(): SpeechGateFrameAction {
    if (this.utteranceChunks.length === 0) {
      return {
        chunksToSend: [],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }
    return this.flushInternal();
  }

  private flushInternal(): SpeechGateFrameAction {
    const chunks = this.utteranceChunks;
    this.utteranceChunks = [];
    this.preRoll = [];
    this.speechDurationMs = 0;
    this.silenceDurationMs = 0;
    this.awaitingModelResponse = true;
    this.inSpeechHysteresis = false;
    this.phase = 'translating';

    return {
      chunksToSend: chunks,
      commitTurn: true,
      snapshot: this.getSnapshot(),
    };
  }
}

export function createSilencePcm16Base64(durationMs = 360): string {
  const sampleCount = Math.max(160, Math.round((16000 * durationMs) / 1000));
  const bytes = new Uint8Array(sampleCount * 2);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}
