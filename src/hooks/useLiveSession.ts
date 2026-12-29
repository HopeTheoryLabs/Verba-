import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudioDiagnosticsActions } from '../contexts/AudioDiagnosticsContext';
import { createLiveBridge, type LiveAudioBridge } from '../lib/live';
import type { HapticCue } from '../utils/haptics';
import type { SpeakerSide } from '../utils/interpreterState';
import type { ConversationTone, VoicePreset } from '../utils/languages';
import type { SpeechGateSnapshot, TranslationDelayPreset } from '../utils/speechTurnGate';
import { useWakeLock } from './useWakeLock';

export type LiveSpeakerMode = SpeakerSide | 'auto';
export type LiveConnectionState = 'idle' | 'connecting' | 'live';

export const DEFAULT_GATE_SNAPSHOT: SpeechGateSnapshot = {
  phase: 'listening',
  pauseRemainingMs: 1200,
  pauseTotalMs: 1200,
  pauseProgress: 0,
  bufferedChunks: 0,
  canCommitNow: false,
  noiseFloor: 0.006,
  ambientQuality: 'quiet',
};

export interface UseLiveSessionOptions {
  delayPreset: TranslationDelayPreset;
  isAuthenticated: boolean;
  onHaptic: (cue: HapticCue) => void;
}

export interface StartLiveSessionRequest {
  mode: LiveSpeakerMode;
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  tone?: ConversationTone;
  autoDetect?: boolean;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onIdleTimeout?: () => void;
  onEnded?: () => void;
}

/**
 * Shared live voice session hook unifying WebSocket ticket fetch, microphone capture,
 * speech turn gate, audio levels, reconnect banners, and daily-quota updates for both
 * QuickMicView and InterpreterView.
 */
export function useLiveSession({
  delayPreset,
  isAuthenticated,
  onHaptic,
}: UseLiveSessionOptions) {
  const { publishLiveDiagnostics, resetLiveDiagnostics } = useAudioDiagnosticsActions();
  const [liveState, setLiveState] = useState<LiveConnectionState>('idle');
  useWakeLock(liveState !== 'idle');
  const [activeMode, setActiveMode] = useState<LiveSpeakerMode | null>(null);
  const [connectingMode, setConnectingMode] = useState<LiveSpeakerMode | null>(null);
  const [muted, setMutedState] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [outputPlaying, setOutputPlaying] = useState(false);
  const [gateSnapshot, setGateSnapshot] = useState<SpeechGateSnapshot>(DEFAULT_GATE_SNAPSHOT);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [remainingMinutes, setRemainingMinutes] = useState<number | null>(null);

  const bridgeRef = useRef<LiveAudioBridge | null>(null);
  const activeModeRef = useRef<LiveSpeakerMode | null>(null);
  const connectingModeRef = useRef<LiveSpeakerMode | null>(null);
  const wasOutputPlayingRef = useRef(false);
  const onHapticRef = useRef(onHaptic);
  const onEndedRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onHapticRef.current = onHaptic;
  }, [onHaptic]);

  useEffect(() => {
    bridgeRef.current?.setDelayPreset(delayPreset);
  }, [delayPreset]);

  const resetAudioUi = useCallback(() => {
    setMicLevel(0);
    setOutputLevel(0);
    setOutputPlaying(false);
    setMutedState(false);
    setGateSnapshot(DEFAULT_GATE_SNAPSHOT);
    wasOutputPlayingRef.current = false;
  }, []);

  const stop = useCallback(
    (options: { announceHaptic?: boolean; clearStatus?: boolean } = {}) => {
      const { announceHaptic = false, clearStatus = true } = options;
      const hadSession = Boolean(activeModeRef.current || connectingModeRef.current);
      bridgeRef.current?.stop();
      bridgeRef.current = null;
      activeModeRef.current = null;
      connectingModeRef.current = null;
      setActiveMode(null);
      setConnectingMode(null);
      setLiveState('idle');
      if (clearStatus) setStatusNotice(null);
      resetAudioUi();
      resetLiveDiagnostics();
      const endedCallback = onEndedRef.current;
      onEndedRef.current = null;
      endedCallback?.();
      if (announceHaptic && hadSession) {
        onHapticRef.current('recordingStop');
      }
    },
    [resetAudioUi, resetLiveDiagnostics],
  );

  useEffect(() => {
    if (!isAuthenticated && liveState !== 'idle') {
      stop({ announceHaptic: false });
    }
  }, [isAuthenticated, liveState, stop]);

  useEffect(() => {
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
    };
  }, []);

  const start = useCallback(
    async (req: StartLiveSessionRequest) => {
      stop({ announceHaptic: false });
      setErrorMessage(null);
      setStatusNotice(null);
      onEndedRef.current = req.onEnded ?? null;

      connectingModeRef.current = req.mode;
      setConnectingMode(req.mode);
      setLiveState('connecting');
      onHapticRef.current('recordingStart');

      const bridge = createLiveBridge();
      bridgeRef.current = bridge;

      try {
        await bridge.start(
          {
            sourceLang: req.sourceLang,
            targetLang: req.targetLang,
            autoDetect: req.autoDetect ?? req.mode === 'auto',
            voicePreset: req.voicePreset,
            delayPreset,
            tone: req.tone,
          },
          {
            onReady: () => {
              if (bridgeRef.current !== bridge) return;
              connectingModeRef.current = null;
              activeModeRef.current = req.mode;
              setConnectingMode(null);
              setActiveMode(req.mode);
              setLiveState('live');
              setStatusNotice(null);
            },
            onMicLevel: setMicLevel,
            onOutputLevel: setOutputLevel,
            onSpeechGateChange: setGateSnapshot,
            onTurnCommitted: () => onHapticRef.current('turnCommitted'),
            onOutputPlayingChange: (playing) => {
              setOutputPlaying(playing);
              if (playing && !wasOutputPlayingRef.current) {
                onHapticRef.current('playbackStart');
              } else if (!playing && wasOutputPlayingRef.current) {
                onHapticRef.current('playbackEnd');
              }
              wasOutputPlayingRef.current = playing;
            },
            onInputTranscript: req.onInputTranscript,
            onOutputTranscript: req.onOutputTranscript,
            onTurnComplete: req.onTurnComplete,
            onReconnecting: (reason) => setStatusNotice(reason),
            onReconnected: () => setStatusNotice(null),
            onQuotaUpdate: (minutes) => setRemainingMinutes(minutes),
            onDiagnostics: publishLiveDiagnostics,
            onIdleTimeout: () => {
              if (bridgeRef.current !== bridge) return;
              stop({ announceHaptic: false, clearStatus: false });
              req.onIdleTimeout?.();
            },
            onError: (msg) => {
              if (bridgeRef.current !== bridge) return;
              onHapticRef.current('error');
              setErrorMessage(msg);
              stop({ announceHaptic: false });
            },
            onClose: () => {
              if (bridgeRef.current !== bridge) return;
              stop({ announceHaptic: false });
            },
          },
        );
      } catch (err) {
        if (bridgeRef.current !== bridge) return;
        onHapticRef.current('error');
        setErrorMessage(err instanceof Error ? err.message : 'Live audio could not start.');
        stop({ announceHaptic: false });
      }
    },
    [delayPreset, publishLiveDiagnostics, stop],
  );

  const setMuted = useCallback((nextMuted: boolean) => {
    setMutedState(nextMuted);
    bridgeRef.current?.setMuted(nextMuted);
    if (nextMuted) setMicLevel(0);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted(!muted);
    onHapticRef.current('buttonTap');
  }, [muted, setMuted]);

  const commitCurrentTurn = useCallback((): boolean => {
    const committed = bridgeRef.current?.commitCurrentTurn() ?? false;
    if (committed) onHapticRef.current('turnCommitted');
    return committed;
  }, []);

  const interruptPlayback = useCallback(() => {
    bridgeRef.current?.interruptPlayback();
    setOutputPlaying(false);
    setOutputLevel(0);
    onHapticRef.current('buttonTap');
  }, []);

  return {
    liveState,
    isActive: liveState !== 'idle',
    activeMode,
    connectingMode,
    muted,
    micLevel,
    outputLevel,
    outputPlaying,
    gateSnapshot,
    statusNotice,
    errorMessage,
    remainingMinutes,
    setStatusNotice,
    setErrorMessage,
    clearError: useCallback(() => setErrorMessage(null), []),
    start,
    stop,
    setMuted,
    toggleMute,
    commitCurrentTurn,
    interruptPlayback,
  };
}
