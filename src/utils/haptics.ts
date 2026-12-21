export type HapticCue =
  | 'recordingStart'
  | 'recordingStop'
  | 'turnCommitted'
  | 'playbackStart'
  | 'playbackEnd'
  | 'buttonTap'
  | 'error';

export const HAPTICS_STORAGE_KEY = 'verba_haptics_enabled_v1';

/**
 * Tactile vibration patterns in milliseconds (vibrate, pause, vibrate...)
 * calibrated for crisp, subtle feedback without feeling intrusive.
 */
export const HAPTIC_PATTERNS: Record<HapticCue, number | number[]> = {
  recordingStart: [18, 36, 26],
  recordingStop: 22,
  turnCommitted: [14, 28, 32],
  playbackStart: [12, 22, 18],
  playbackEnd: 10,
  buttonTap: 8,
  error: [28, 36, 28, 36, 28],
};

export interface HapticTriggerResult {
  cue: HapticCue;
  vibrated: boolean;
  timestampMs: number;
}

type VibrateFn = (pattern: number | number[]) => boolean;

/**
 * Safely triggers device haptic vibration when enabled and supported.
 * Always returns metadata so the UI can also trigger a subtle visual tactile pulse
 * on desktop/iOS browsers where the Web Vibration API is unavailable.
 */
export function triggerHapticCue(
  cue: HapticCue,
  options?: {
    enabled?: boolean;
    vibrateImpl?: VibrateFn | null;
    onVisualPulse?: (cue: HapticCue) => void;
  },
): HapticTriggerResult {
  const enabled = options?.enabled ?? true;
  const timestampMs = Date.now();

  if (!enabled) {
    return { cue, vibrated: false, timestampMs };
  }

  options?.onVisualPulse?.(cue);

  const vibrateFn: VibrateFn | null =
    options?.vibrateImpl !== undefined
      ? options.vibrateImpl
      : typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
        ? (pattern) => navigator.vibrate(pattern)
        : null;

  let vibrated = false;
  if (vibrateFn) {
    try {
      vibrated = Boolean(vibrateFn(HAPTIC_PATTERNS[cue]));
    } catch {
      vibrated = false;
    }
  }

  return { cue, vibrated, timestampMs };
}
