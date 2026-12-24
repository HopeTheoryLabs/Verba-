export type TranslationDelayPreset = 'natural' | 'thoughtful' | 'manual' | 'instant';

export interface DelayPresetMeta {
  id: TranslationDelayPreset;
  label: string;
  shortLabel: string;
  pauseMs: number;
  description: string;
}

export const DELAY_PRESET_STORAGE_KEY = 'verba_translation_delay_v1';

export const TRANSLATION_DELAY_PRESETS: DelayPresetMeta[] = [
  {
    id: 'natural',
    label: 'Natural Pause (1.2s)',
    shortLabel: '1.2s pause',
    pauseMs: 1200,
    description: 'Waits 1.2s after you finish speaking before translating.',
  },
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
  return found ?? TRANSLATION_DELAY_PRESETS[0];
}

export function sanitizeDelayPreset(value: string | null | undefined): TranslationDelayPreset {
  return getDelayPresetMeta(value).id;
}

export type SpeechGatePhase = 'listening' | 'recording' | 'waiting_pause' | 'translating';

export type AmbientNoiseQuality = 'quiet' | 'moderate' | 'noisy';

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
  /** Estimated ambient background RMS noise floor in [0, 1]. */
  noiseFloor: number;
  /** Simplified room noise classification for live speaker feedback. */
  ambientQuality: AmbientNoiseQuality;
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
  /** Minimum baseline RMS threshold above which audio counts as active human speech. */
  speechThreshold?: number;
  /** Maximum number of pre-roll frames kept before speech onset so first syllables aren't clipped. */
  preRollFrames?: number;
  /** Safety cap on buffered frames (~64ms each) so memory stays bounded. */
  maxBufferedFrames?: number;
  /** Minimum speech duration (ms) required before a pause triggers translation (filters brief coughs/clicks). */
  minSpeechMs?: number;
  /** Enable adaptive ambient noise-floor calibration for cafes, airports, and streets (default: true). */
  adaptiveNoiseFloor?: boolean;
}

/**
 * Pure, deterministic client-side Voice Activity & Speech Pause Gate with Adaptive Noise Floor.
 *
 * Prevents Gemini Live from translating the instant a speaker starts talking and resists
 * false triggers in noisy environments by:
 * 1. Continuously calibrating an adaptive ambient noise floor with onset/continuation hysteresis.
 * 2. Keeping a short pre-roll ring buffer before speech starts so opening syllables aren't clipped.
 * 3. Buffering the entire utterance locally while the speaker is talking.
 * 4. Starting a visible countdown when the speaker pauses (e.g. 1.2s or 2.2s); if they resume
 *    speaking before the timer finishes, the countdown cancels seamlessly.
 * 5. Flushing the complete utterance + committing the turn once the pause completes (or on manual tap).
 * 6. Ignoring mic frames while translated voice playback is active (half-duplex echo guard).
 */
export class SpeechTurnGate {
  private preset: TranslationDelayPreset;
  private speechThreshold: number;
  private preRollFrames: number;
  private maxBufferedFrames: number;
  private minSpeechMs: number;
  private adaptiveNoiseFloor: boolean;

  private preRoll: string[] = [];
  private utteranceChunks: string[] = [];
  private phase: SpeechGatePhase = 'listening';
  private speechDurationMs = 0;
  private silenceDurationMs = 0;
  private awaitingModelResponse = false;
  private noiseFloor = 0.006;

  constructor(options: SpeechTurnGateOptions) {
    this.preset = options.preset;
    this.speechThreshold = options.speechThreshold ?? 0.022;
    this.preRollFrames = options.preRollFrames ?? 4;
    this.maxBufferedFrames = options.maxBufferedFrames ?? 450; // ~30s safety cap
    this.minSpeechMs = options.minSpeechMs ?? 240;
    this.adaptiveNoiseFloor = options.adaptiveNoiseFloor ?? true;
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

  /**
   * Call when the model finishes speaking / finishes its translation turn so the gate returns to listening.
   */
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
    this.noiseFloor = 0.006;
  }

  private getEffectiveOnsetThreshold(): number {
    if (!this.adaptiveNoiseFloor) return this.speechThreshold;
    return Math.min(0.18, Math.max(this.speechThreshold, this.noiseFloor * 2.1 + 0.012));
  }

  private getEffectiveContinueThreshold(): number {
    // Hysteresis keeps softer trailing syllables captured once speech has started
    return Math.max(this.speechThreshold * 0.85, this.getEffectiveOnsetThreshold() * 0.78);
  }

  private classifyAmbientQuality(): AmbientNoiseQuality {
    if (this.noiseFloor >= 0.028) return 'noisy';
    if (this.noiseFloor >= 0.014) return 'moderate';
    return 'quiet';
  }

  private updateNoiseFloor(rms: number, isCurrentlyRecording: boolean): void {
    if (!this.adaptiveNoiseFloor) return;
    const clampedRms = Math.max(0.002, Math.min(0.25, Number.isFinite(rms) ? rms : 0));
    if (!isCurrentlyRecording) {
      // Adapt smoothly upward for steady background noise, slightly faster downward when room quiets
      const alpha = clampedRms < this.noiseFloor ? 0.14 : 0.09;
      this.noiseFloor = Math.max(
        0.003,
        Math.min(0.085, this.noiseFloor * (1 - alpha) + clampedRms * alpha),
      );
    } else if (clampedRms < this.noiseFloor) {
      this.noiseFloor = Math.max(0.003, this.noiseFloor * 0.94 + clampedRms * 0.06);
    }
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
      ambientQuality: this.classifyAmbientQuality(),
    };
  }

  /**
   * Processes one captured microphone PCM frame.
   * @param base64Pcm 16kHz mono PCM16 encoded as base64
   * @param rms RMS amplitude in [0, 1]
   * @param frameDurationMs Duration of this PCM chunk in ms (e.g. 128ms for 2048 samples @ 16kHz)
   * @param isOutputPlaying True while translated audio is actively playing back (echo guard)
   */
  pushFrame(
    base64Pcm: string,
    rms: number,
    frameDurationMs: number,
    isOutputPlaying = false,
  ): SpeechGateFrameAction {
    // Half-duplex echo guard: while translated voice is speaking, don't capture speaker echo
    if (isOutputPlaying) {
      return {
        chunksToSend: [],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }

    const onsetThreshold = this.getEffectiveOnsetThreshold();
    const continueThreshold = this.getEffectiveContinueThreshold();

    // Instant mode streams live directly without client-side buffering
    if (this.preset === 'instant') {
      const isSpeech = rms >= onsetThreshold;
      if (!isSpeech) this.updateNoiseFloor(rms, false);
      this.phase = isSpeech ? 'recording' : 'listening';
      return {
        chunksToSend: [base64Pcm],
        commitTurn: false,
        snapshot: this.getSnapshot(),
      };
    }

    // If waiting for speaker to begin talking
    if (this.utteranceChunks.length === 0) {
      const isSpeech = rms >= onsetThreshold;
      if (!isSpeech) {
        this.updateNoiseFloor(rms, false);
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

      // Speech onset detected — prepend pre-roll so the opening syllable is preserved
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

    // Actively capturing an utterance (hysteresis threshold prevents mid-word clipping)
    const isSpeech = rms >= continueThreshold;
    this.utteranceChunks.push(base64Pcm);

    if (isSpeech) {
      this.speechDurationMs += frameDurationMs;
      this.silenceDurationMs = 0;
      this.phase = 'recording';
    } else {
      this.updateNoiseFloor(rms, true);
      this.silenceDurationMs += frameDurationMs;
      if (this.preset !== 'manual' && this.speechDurationMs >= this.minSpeechMs) {
        this.phase = 'waiting_pause';
      }
    }

    // Safety cap: if speaker talks continuously past ~30s in auto-pause mode, flush cleanly
    if (this.utteranceChunks.length >= this.maxBufferedFrames && this.preset !== 'manual') {
      return this.flushInternal();
    }

    // Check if silence pause threshold has been satisfied
    const pauseTargetMs = getDelayPresetMeta(this.preset).pauseMs;
    if (this.preset !== 'manual' && pauseTargetMs > 0) {
      if (this.speechDurationMs < this.minSpeechMs && this.silenceDurationMs >= 500) {
        // Brief noise burst (tap/cough/ambient spike) — adapt noise floor slightly and discard cleanly
        this.updateNoiseFloor(rms, false);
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

  /**
   * Manually commits the buffered utterance right away (for Manual mode or "Translate Now" button).
   */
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
    this.phase = 'translating';

    return {
      chunksToSend: chunks,
      commitTurn: true,
      snapshot: this.getSnapshot(),
    };
  }
}

/**
 * Generates a short base64 16kHz PCM16 silence tail so upstream VAD closes turns reliably.
 */
export function createSilencePcm16Base64(durationMs = 400): string {
  const sampleCount = Math.max(160, Math.round((16000 * durationMs) / 1000));
  const bytes = new Uint8Array(sampleCount * 2); // zero-filled = digital silence
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}
