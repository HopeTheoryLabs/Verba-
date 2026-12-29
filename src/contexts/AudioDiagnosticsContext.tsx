import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  amplitudeToDbFs,
  CLIP_THRESHOLD_DB,
  computePeakLevel,
  DB_FLOOR,
  EMPTY_SPECTRUM_BANDS,
  EMPTY_WAVEFORM_SAMPLES,
  evaluateBufferHealth,
  extractLogSpectrumFromBytes,
  extractWaveformSamples,
  INITIAL_DIAGNOSTICS_SNAPSHOT,
  SPECTRUM_BAND_COUNT,
  WAVEFORM_SAMPLE_COUNT,
  type AudioDiagnosticsSnapshot,
} from '../utils/audioDiagnostics';
import { computeRmsLevel } from '../utils/audioPcm';

interface AudioDiagnosticsActionsValue {
  publishLiveDiagnostics: (snapshot: AudioDiagnosticsSnapshot) => void;
  resetLiveDiagnostics: () => void;
  toggleLocalMicMonitor: () => Promise<void>;
  toggleSignalCalibration: () => void;
  resetPeakHold: () => void;
}

interface AudioSignalStatusValue {
  isLive: boolean;
  isTestingMic: boolean;
  signalActive: boolean;
}

interface AudioDiagnosticsContextValue extends AudioDiagnosticsActionsValue {
  diagnostics: AudioDiagnosticsSnapshot;
  micMonitorError: string | null;
  peakResetNonce: number;
}

interface HardwareBaseline {
  sampleRateHz: number;
  audioBaseLatencyMs: number | null;
  networkRttMs: number | null;
}

const NOOP_ACTIONS: AudioDiagnosticsActionsValue = {
  publishLiveDiagnostics: () => undefined,
  resetLiveDiagnostics: () => undefined,
  toggleLocalMicMonitor: async () => undefined,
  toggleSignalCalibration: () => undefined,
  resetPeakHold: () => undefined,
};

const AudioDiagnosticsActionsContext = createContext<AudioDiagnosticsActionsValue>(NOOP_ACTIONS);

const AudioSignalStatusContext = createContext<AudioSignalStatusValue>({
  isLive: false,
  isTestingMic: false,
  signalActive: false,
});

const AudioDiagnosticsContext = createContext<AudioDiagnosticsContextValue>({
  ...NOOP_ACTIONS,
  diagnostics: INITIAL_DIAGNOSTICS_SNAPSHOT,
  micMonitorError: null,
  peakResetNonce: 0,
});

function readNavigatorRttMs(): number | null {
  if (typeof navigator === 'undefined') return null;
  const conn = (navigator as Navigator & { connection?: { rtt?: number } }).connection;
  if (conn && typeof conn.rtt === 'number' && conn.rtt > 0) {
    return Math.round(conn.rtt);
  }
  return null;
}

function probeHardwareAudioBaseline(): HardwareBaseline {
  let sampleRateHz = 48_000;
  let audioBaseLatencyMs: number | null = 12;

  if (typeof window !== 'undefined' && typeof window.AudioContext === 'function') {
    try {
      const ctx = new window.AudioContext();
      if (ctx.sampleRate > 0) sampleRateHz = ctx.sampleRate;
      const baseSec = (ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0);
      audioBaseLatencyMs = baseSec > 0 ? Math.max(4, Math.round(baseSec * 1000)) : 10;
      void ctx.close?.();
    } catch {
      // Keep default baseline if AudioContext construction is blocked
    }
  }

  return {
    sampleRateHz,
    audioBaseLatencyMs,
    networkRttMs: readNavigatorRttMs(),
  };
}

export function AudioDiagnosticsProvider({ children }: { children: ReactNode }) {
  const [initialBaseline] = useState<HardwareBaseline>(() => probeHardwareAudioBaseline());
  const baselineRef = useRef<HardwareBaseline>(initialBaseline);
  const [diagnostics, setDiagnostics] = useState<AudioDiagnosticsSnapshot>(() => ({
    ...INITIAL_DIAGNOSTICS_SNAPSHOT,
    sampleRateHz: initialBaseline.sampleRateHz,
    outputSampleRateHz: 24_000,
    audioBaseLatencyMs: initialBaseline.audioBaseLatencyMs,
    networkRttMs: initialBaseline.networkRttMs,
    latencyMs: initialBaseline.audioBaseLatencyMs,
  }));
  const [micMonitorError, setMicMonitorError] = useState<string | null>(null);
  const [peakResetNonce, setPeakResetNonce] = useState(0);

  const localCtxRef = useRef<AudioContext | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localOscillatorsRef = useRef<OscillatorNode[]>([]);
  const localRafRef = useRef<number | null>(null);
  const modeRef = useRef<'none' | 'mic' | 'calibration'>('none');

  const stopLocalCapture = useCallback(() => {
    if (localRafRef.current !== null) {
      window.cancelAnimationFrame(localRafRef.current);
      localRafRef.current = null;
    }
    for (const osc of localOscillatorsRef.current) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    localOscillatorsRef.current = [];
    for (const track of localStreamRef.current?.getTracks() ?? []) {
      track.stop();
    }
    localStreamRef.current = null;
    if (localCtxRef.current) {
      void localCtxRef.current.close?.();
      localCtxRef.current = null;
    }
    modeRef.current = 'none';
  }, []);

  const restoreStandby = useCallback(() => {
    const base = baselineRef.current;
    setDiagnostics({
      ...INITIAL_DIAGNOSTICS_SNAPSHOT,
      sampleRateHz: base.sampleRateHz,
      outputSampleRateHz: 24_000,
      audioBaseLatencyMs: base.audioBaseLatencyMs,
      networkRttMs: base.networkRttMs,
      latencyMs: base.audioBaseLatencyMs,
    });
  }, []);

  // Measure real lightweight health RTT on mount + every 30s when online and idle
  useEffect(() => {
    let active = true;
    const probeHealthRtt = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const started = performance.now();
      try {
        const res = await fetch('/healthz', { cache: 'no-store' });
        if (!active || !res.ok) return;
        const rtt = Math.max(1, Math.round(performance.now() - started));
        baselineRef.current = { ...baselineRef.current, networkRttMs: rtt };
        setDiagnostics((prev) => {
          if (prev.isLive || prev.isTestingMic) return prev;
          const baseMs = prev.audioBaseLatencyMs ?? 10;
          return {
            ...prev,
            networkRttMs: rtt,
            latencyMs: baseMs + rtt,
          };
        });
      } catch {
        // Ignore transient probe errors when offline
      }
    };

    void probeHealthRtt();
    const timer = window.setInterval(() => void probeHealthRtt(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      stopLocalCapture();
    };
  }, [stopLocalCapture]);

  const startAnalyserLoop = useCallback(
    (ctx: AudioContext, analyser: AnalyserNode, engineLabel: 'AudioWorklet' | 'ScriptProcessor', mode: 'mic' | 'calibration') => {
      const freqBytes = new Uint8Array(analyser.frequencyBinCount);
      const timeSamples = new Float32Array(analyser.fftSize);
      const baseMs = Math.max(4, Math.round(((ctx.baseLatency ?? 0) + (ctx.outputLatency ?? 0)) * 1000) || 10);
      let lastWall = performance.now();
      let lastCtxTime = ctx.currentTime;
      let lastUiEmit = 0;
      let smoothedJitter = 0;
      let droppedFrames = 0;

      const loop = (now: number) => {
        if (modeRef.current !== mode) return;
        const dtWall = now - lastWall;
        const dtCtxMs = (ctx.currentTime - lastCtxTime) * 1000;
        lastWall = now;
        lastCtxTime = ctx.currentTime;

        if (dtWall > 0 && dtWall < 500 && dtCtxMs >= 0) {
          const clockDrift = Math.abs(dtCtxMs - dtWall);
          smoothedJitter = smoothedJitter * 0.8 + clockDrift * 0.2;
          if (clockDrift > 85) droppedFrames += 1;
        }

        // Emit diagnostics state at ~24Hz for crisp telemetry without excess React renders
        if (now - lastUiEmit >= 42) {
          lastUiEmit = now;
          analyser.getByteFrequencyData(freqBytes);
          analyser.getFloatTimeDomainData(timeSamples);

          const rms = computeRmsLevel(timeSamples);
          const peak = computePeakLevel(timeSamples);
          const rmsDbFs = amplitudeToDbFs(rms);
          const peakDbFs = amplitudeToDbFs(peak);
          const bands = extractLogSpectrumFromBytes(freqBytes, ctx.sampleRate, SPECTRUM_BAND_COUNT);
          const waveformSamples = extractWaveformSamples(timeSamples, WAVEFORM_SAMPLE_COUNT);
          const jitterMs = Math.max(0, Math.round(smoothedJitter));
          const health = evaluateBufferHealth({
            isLive: true,
            jitterMs,
            droppedFrames,
            queuedChunks: 1,
            reconnectAttempts: 0,
          });

          setDiagnostics({
            isLive: false,
            isTestingMic: true,
            signalActive: true,
            latencyMs: baseMs,
            audioBaseLatencyMs: baseMs,
            networkRttMs: baselineRef.current.networkRttMs,
            bufferHealthPct: health.percent,
            bufferStatus: health.status,
            sampleRateHz: ctx.sampleRate,
            outputSampleRateHz: ctx.sampleRate,
            captureEngine: engineLabel,
            queuedChunks: 1,
            jitterMs,
            droppedFrames,
            rmsDbFs,
            peakDbFs,
            clipping: peakDbFs >= CLIP_THRESHOLD_DB,
            spectrumBands: bands,
            waveformSamples,
          });
        }
        localRafRef.current = window.requestAnimationFrame(loop);
      };

      localRafRef.current = window.requestAnimationFrame(loop);
    },
    [],
  );

  const toggleLocalMicMonitor = useCallback(async () => {
    setMicMonitorError(null);
    if (modeRef.current === 'mic') {
      stopLocalCapture();
      restoreStandby();
      return;
    }
    stopLocalCapture();

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicMonitorError('Microphone access is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
      const ctx = new window.AudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      localStreamRef.current = stream;
      localCtxRef.current = ctx;
      modeRef.current = 'mic';
      startAnalyserLoop(ctx, analyser, ctx.audioWorklet ? 'AudioWorklet' : 'ScriptProcessor', 'mic');
    } catch (err) {
      stopLocalCapture();
      restoreStandby();
      const name = err instanceof DOMException ? err.name : '';
      setMicMonitorError(
        name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access or use Test Bus.'
          : 'No microphone detected. Use Test Bus to calibrate the analyzer.',
      );
    }
  }, [restoreStandby, startAnalyserLoop, stopLocalCapture]);

  /**
   * Silent real Web Audio calibration bus (multi-harmonic voice-band oscillators -> AnalyserNode -> 0-gain sink).
   * Lets studio engineers verify FFT spectrum bins, dBFS peak-hold ballistics, and AudioContext sample rate
   * without requiring live speaker output or a physical microphone.
   */
  const toggleSignalCalibration = useCallback(() => {
    setMicMonitorError(null);
    if (modeRef.current === 'calibration') {
      stopLocalCapture();
      restoreStandby();
      return;
    }
    stopLocalCapture();

    try {
      const ctx = new window.AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.68;

      const mix = ctx.createGain();
      mix.gain.value = 0.42;

      const muteSink = ctx.createGain();
      muteSink.gain.value = 0;

      // Voice-band harmonic triad (fundamental 190Hz, formant 640Hz, presence 2100Hz) + gentle LFO modulation
      const freqs = [190, 640, 1420, 2680];
      const gains = [0.45, 0.34, 0.22, 0.14];
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 2.4;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.16;
      lfo.connect(lfoDepth);
      lfoDepth.connect(mix.gain);
      lfo.start();

      const oscs: OscillatorNode[] = [lfo];
      freqs.forEach((hz, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sawtooth' : idx === 1 ? 'triangle' : 'sine';
        osc.frequency.value = hz;
        const g = ctx.createGain();
        g.gain.value = gains[idx];
        osc.connect(g);
        g.connect(mix);
        osc.start();
        oscs.push(osc);
      });

      mix.connect(analyser);
      analyser.connect(muteSink);
      muteSink.connect(ctx.destination);

      localCtxRef.current = ctx;
      localOscillatorsRef.current = oscs;
      modeRef.current = 'calibration';
      startAnalyserLoop(
        ctx,
        analyser,
        ctx.audioWorklet ? 'AudioWorklet' : 'ScriptProcessor',
        'calibration',
      );
    } catch {
      stopLocalCapture();
      setMicMonitorError('Web Audio calibration bus could not start.');
    }
  }, [restoreStandby, startAnalyserLoop, stopLocalCapture]);

  const publishLiveDiagnostics = useCallback(
    (snapshot: AudioDiagnosticsSnapshot) => {
      if (modeRef.current !== 'none') stopLocalCapture();
      setDiagnostics(snapshot);
    },
    [stopLocalCapture],
  );

  const resetLiveDiagnostics = useCallback(() => {
    if (modeRef.current !== 'none') return;
    restoreStandby();
  }, [restoreStandby]);

  const resetPeakHold = useCallback(() => {
    setPeakResetNonce((n) => n + 1);
    setDiagnostics((prev) =>
      prev.signalActive
        ? prev
        : {
            ...prev,
            peakDbFs: DB_FLOOR,
            rmsDbFs: DB_FLOOR,
            spectrumBands: EMPTY_SPECTRUM_BANDS,
            waveformSamples: EMPTY_WAVEFORM_SAMPLES,
          },
    );
  }, []);

  const actionsValue = useMemo<AudioDiagnosticsActionsValue>(
    () => ({
      publishLiveDiagnostics,
      resetLiveDiagnostics,
      toggleLocalMicMonitor,
      toggleSignalCalibration,
      resetPeakHold,
    }),
    [
      publishLiveDiagnostics,
      resetLiveDiagnostics,
      toggleLocalMicMonitor,
      toggleSignalCalibration,
      resetPeakHold,
    ],
  );

  const signalStatusValue = useMemo<AudioSignalStatusValue>(
    () => ({
      isLive: diagnostics.isLive,
      isTestingMic: diagnostics.isTestingMic,
      signalActive: diagnostics.signalActive,
    }),
    [diagnostics.isLive, diagnostics.isTestingMic, diagnostics.signalActive],
  );

  const value = useMemo<AudioDiagnosticsContextValue>(
    () => ({
      ...actionsValue,
      diagnostics,
      micMonitorError,
      peakResetNonce,
    }),
    [actionsValue, diagnostics, micMonitorError, peakResetNonce],
  );

  return (
    <AudioDiagnosticsActionsContext.Provider value={actionsValue}>
      <AudioSignalStatusContext.Provider value={signalStatusValue}>
        <AudioDiagnosticsContext.Provider value={value}>{children}</AudioDiagnosticsContext.Provider>
      </AudioSignalStatusContext.Provider>
    </AudioDiagnosticsActionsContext.Provider>
  );
}

export function useAudioDiagnostics(): AudioDiagnosticsContextValue {
  return useContext(AudioDiagnosticsContext);
}

export function useAudioDiagnosticsActions(): AudioDiagnosticsActionsValue {
  return useContext(AudioDiagnosticsActionsContext);
}

export function useAudioSignalStatus(): AudioSignalStatusValue {
  return useContext(AudioSignalStatusContext);
}

