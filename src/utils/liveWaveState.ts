import type { WaveMode } from '../components/SoundWaveVisualizer';
import type { LiveSpeakerMode } from '../hooks/useLiveSession';
import type { DelayPresetMeta, SpeechGateSnapshot, TranslationDelayPreset } from './speechTurnGate';

export interface DerivedWavePresentation {
  mode: WaveMode;
  label: string;
  sublabel: string;
  level: number;
}

export function deriveInterpreterWave(params: {
  isAnyPlaybackActive: boolean;
  activeSpeaker: LiveSpeakerMode | null;
  muted: boolean;
  effectiveOffline: boolean;
  gateSnapshot: SpeechGateSnapshot;
  delayPreset: TranslationDelayPreset;
  delayMeta: DelayPresetMeta;
  micLevel: number;
  outputLevel: number;
}): DerivedWavePresentation {
  const {
    isAnyPlaybackActive,
    activeSpeaker,
    muted,
    effectiveOffline,
    gateSnapshot,
    delayPreset,
    delayMeta,
    micLevel,
    outputLevel,
  } = params;

  const mode: WaveMode = isAnyPlaybackActive
    ? 'speaking'
    : !activeSpeaker || muted
      ? 'idle'
      : effectiveOffline
        ? 'recording'
        : gateSnapshot.phase;

  const label = isAnyPlaybackActive
    ? 'Voice playback active'
    : !activeSpeaker
      ? `Ready · ${delayMeta.label}`
      : muted
        ? 'Microphone muted'
        : gateSnapshot.phase === 'recording'
          ? delayPreset === 'manual'
            ? 'Recording. Tap Translate now when you finish'
            : 'Recording speech...'
          : gateSnapshot.phase === 'waiting_pause'
            ? `Pause detected · translating in ${(gateSnapshot.pauseRemainingMs / 1000).toFixed(1)}s`
            : gateSnapshot.phase === 'translating'
              ? 'Translating completed phrase...'
              : 'Listening for speech...';

  const sublabel = isAnyPlaybackActive
    ? 'The microphone is paused while the voice plays'
    : !activeSpeaker
      ? delayMeta.description
      : muted
        ? 'Unmute to resume capturing speech'
        : gateSnapshot.ambientQuality === 'noisy'
          ? 'Noisy place: hold the phone closer'
          : gateSnapshot.phase === 'waiting_pause'
            ? 'Keep talking, or tap Translate now'
            : delayPreset === 'manual'
              ? 'Nothing is sent until you tap Translate now'
              : `Auto-translates after ${delayMeta.shortLabel} of silence`;

  const level = isAnyPlaybackActive
    ? Math.max(0.55, outputLevel)
    : activeSpeaker && !muted
      ? micLevel
      : 0;

  return { mode, label, sublabel, level };
}

export function deriveQuickMicWave(params: {
  liveState: 'idle' | 'connecting' | 'live';
  replayingTurnId: string | null;
  outputPlaying: boolean;
  outputLevel: number;
  micLevel: number;
  gateSnapshot: SpeechGateSnapshot;
  needsSignIn: boolean;
  isEffectiveOffline: boolean;
  langAName: string;
  langBName: string;
  delayShortLabel: string;
}) {
  const {
    liveState,
    replayingTurnId,
    outputPlaying,
    outputLevel,
    micLevel,
    gateSnapshot,
    needsSignIn,
    isEffectiveOffline,
    langAName,
    langBName,
    delayShortLabel,
  } = params;

  const waveMode: WaveMode =
    liveState === 'idle'
      ? replayingTurnId
        ? 'speaking'
        : 'idle'
      : outputPlaying
        ? 'speaking'
        : liveState === 'connecting'
          ? 'translating'
          : gateSnapshot.phase;

  const activeLevel =
    waveMode === 'speaking'
      ? Math.max(outputLevel, replayingTurnId ? 0.55 : 0)
      : waveMode === 'recording'
        ? micLevel
        : micLevel * 0.6;

  const pauseCountdownSec = (gateSnapshot.pauseRemainingMs / 1000).toFixed(1);
  const primaryStatusLabel = needsSignIn
    ? 'Sign in to start live voice'
    : liveState === 'connecting'
      ? 'Connecting hands-free audio…'
      : waveMode === 'speaking'
        ? replayingTurnId
          ? 'Replaying translation'
          : 'Speaking translation'
        : waveMode === 'recording'
          ? 'Listening closely…'
          : waveMode === 'waiting_pause'
            ? `Translating in ${pauseCountdownSec}s…`
            : waveMode === 'translating'
              ? 'Translating…'
              : liveState === 'live'
                ? `Listening · ${langAName} ↔ ${langBName}`
                : isEffectiveOffline
                  ? 'Live voice is off while offline'
                  : 'Tap to speak';

  const secondaryHint =
    liveState === 'idle'
      ? `Hands-free auto-detect · ${langAName} ↔ ${langBName}`
      : waveMode === 'speaking'
        ? 'Tap button to stop · Microphone paused during playback'
        : gateSnapshot.ambientQuality === 'noisy'
          ? `Noisy place: hold the phone closer · ${delayShortLabel}`
          : waveMode === 'waiting_pause'
            ? 'Keep talking to continue, or wait for pause'
            : `Auto-detecting ${langAName} and ${langBName} · ${delayShortLabel}`;

  return { waveMode, activeLevel, primaryStatusLabel, secondaryHint };
}

