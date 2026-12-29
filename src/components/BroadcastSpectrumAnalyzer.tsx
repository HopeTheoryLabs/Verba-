import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAudioDiagnostics } from '../contexts/AudioDiagnosticsContext';
import {
  amplitudeToDbFs,
  CLIP_THRESHOLD_DB,
  DB_FLOOR,
  dbFsToMeterRatio,
  formatDbFs,
  SPECTRUM_BAND_COUNT,
  stepPeakHold,
} from '../utils/audioDiagnostics';
import {
  drawBroadcastSpectrumFrame,
  synthesizeVoiceFormantBands,
} from '../utils/spectrumRenderer';
import { LiveWaveformCanvas } from './LiveWaveformCanvas';
import type { WaveMode } from './SoundWaveVisualizer';

export type VisualizerViewMode = 'dual' | 'wave' | 'fft';

interface BroadcastSpectrumAnalyzerProps {
  mode: WaveMode;
  level: number;
  label?: string;
  sublabel?: string;
  pauseProgress?: number;
  accent?: 'cobalt' | 'amber' | 'light';
  height?: number;
  hapticPulseKey?: number;
  defaultView?: VisualizerViewMode;
}

const VIEW_MODES: { id: VisualizerViewMode; label: string }[] = [
  { id: 'dual', label: 'DUAL' },
  { id: 'wave', label: 'WAVE' },
  { id: 'fft', label: 'FFT' },
];

const MODE_LABELS: Record<WaveMode, string> = {
  idle: 'Audio Console Standby',
  listening: 'Listening for voice',
  recording: 'Recording speech',
  waiting_pause: 'Pause detected',
  translating: 'Translating',
  speaking: 'Playing translation',
};

export function BroadcastSpectrumAnalyzer({
  mode,
  level,
  label,
  sublabel,
  pauseProgress = 0,
  accent = 'cobalt',
  height = 84,
  hapticPulseKey = 0,
  defaultView = 'dual',
}: BroadcastSpectrumAnalyzerProps) {
  const { diagnostics, peakResetNonce, resetPeakHold } = useAudioDiagnostics();
  const [viewMode, setViewMode] = useState<VisualizerViewMode>(defaultView);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [displayPeakDb, setDisplayPeakDb] = useState<number>(DB_FLOOR);
  const [clipLatched, setClipLatched] = useState(false);

  const showWaveform = viewMode === 'dual' || viewMode === 'wave';
  const showSpectrum = viewMode === 'dual' || viewMode === 'fft';
  const spectrumHeight = viewMode === 'fft' ? Math.max(108, height + 24) : height;
  const waveformHeight = viewMode === 'wave' ? Math.max(108, height + 24) : 56;

  const stateRef = useRef({ mode, level, accent, diagnostics });
  const kickLoopRef = useRef<(() => void) | null>(null);

  const ballisticsRef = useRef({
    bands: new Float32Array(SPECTRUM_BAND_COUNT),
    bandPeaks: new Float32Array(SPECTRUM_BAND_COUNT),
    bandPeakAge: new Float32Array(SPECTRUM_BAND_COUNT),
    rmsRatio: 0,
    holdDb: DB_FLOOR,
    holdAgeMs: 0,
    clipLatched: false,
    synthPhase: 0,
  });

  useEffect(() => {
    stateRef.current = { mode, level, accent, diagnostics };
    kickLoopRef.current?.();
  }, [mode, level, accent, diagnostics]);

  useEffect(() => {
    if (peakResetNonce === 0) return;
    const b = ballisticsRef.current;
    b.holdDb = DB_FLOOR;
    b.holdAgeMs = 0;
    b.clipLatched = false;
    b.bandPeaks.fill(0);
    b.bandPeakAge.fill(0);
    setClipLatched(false);
    setDisplayPeakDb(DB_FLOOR);
    kickLoopRef.current?.();
  }, [peakResetNonce]);

  useEffect(() => {
    if (!showSpectrum) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();
    let lastReadoutPush = 0;
    let width = Math.max(240, container.clientWidth);

    const resize = () => {
      const nextWidth = Math.max(240, Math.floor(container.clientWidth));
      width = nextWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(nextWidth * dpr);
      canvas.height = Math.round(spectrumHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(() => {
      resize();
      kickLoopRef.current?.();
    });
    observer.observe(container);

    const renderFrame = (now: number) => {
      rafId = 0;
      const dtMs = Math.max(8, Math.min(64, now - lastTime));
      lastTime = now;

      const { mode: curMode, level: curLevel, accent: curAccent, diagnostics: diag } =
        stateRef.current;
      const b = ballisticsRef.current;
      const isDark =
        curAccent === 'light' || document.documentElement.classList.contains('dark');
      const hasLiveSignal = diag.signalActive;
      const isActive = hasLiveSignal || curMode !== 'idle';

      let targetBands: number[];
      let targetRmsDb = DB_FLOOR;
      let targetPeakDb = DB_FLOOR;

      if (hasLiveSignal) {
        targetBands = diag.spectrumBands;
        targetRmsDb = diag.rmsDbFs;
        targetPeakDb = diag.peakDbFs;
      } else if (curMode !== 'idle') {
        b.synthPhase += dtMs * 0.0085;
        const shapedLevel =
          curMode === 'recording'
            ? Math.max(0.28, Math.min(0.95, curLevel * 1.4))
            : curMode === 'speaking'
              ? Math.max(0.42, Math.min(0.92, curLevel * 1.35))
              : curMode === 'translating'
                ? 0.24
                : curMode === 'waiting_pause'
                  ? 0.18
                  : 0.12;
        targetBands = synthesizeVoiceFormantBands(shapedLevel, b.synthPhase, SPECTRUM_BAND_COUNT);
        targetRmsDb = amplitudeToDbFs(shapedLevel * 0.65);
        targetPeakDb = amplitudeToDbFs(shapedLevel * 0.92);
      } else {
        targetBands = [];
      }

      const attack = 0.52;
      const release = Math.min(1, (dtMs / 1000) * 5.8);
      for (let i = 0; i < SPECTRUM_BAND_COUNT; i += 1) {
        const target = targetBands[i] ?? 0;
        const prev = b.bands[i];
        const next = target > prev ? prev + (target - prev) * attack : Math.max(0, prev - release);
        b.bands[i] = next;

        if (next >= b.bandPeaks[i]) {
          b.bandPeaks[i] = next;
          b.bandPeakAge[i] = 0;
        } else {
          b.bandPeakAge[i] += dtMs;
          if (b.bandPeakAge[i] > 550) {
            b.bandPeaks[i] = Math.max(next, b.bandPeaks[i] - (dtMs / 1000) * 0.85);
          }
        }
      }

      const targetRmsRatio = dbFsToMeterRatio(targetRmsDb);
      b.rmsRatio =
        targetRmsRatio > b.rmsRatio
          ? b.rmsRatio + (targetRmsRatio - b.rmsRatio) * 0.45
          : Math.max(0, b.rmsRatio - (dtMs / 1000) * 2.2);

      const nextHold = stepPeakHold({
        currentDb: targetPeakDb,
        prevHoldDb: b.holdDb,
        holdAgeMs: b.holdAgeMs,
        dtMs,
      });
      b.holdDb = nextHold.holdDb;
      b.holdAgeMs = nextHold.holdAgeMs;
      if (targetPeakDb >= CLIP_THRESHOLD_DB) b.clipLatched = true;

      if (now - lastReadoutPush >= 95) {
        lastReadoutPush = now;
        const roundedHold = b.holdDb <= DB_FLOOR + 0.5 ? DB_FLOOR : Math.round(b.holdDb * 10) / 10;
        setDisplayPeakDb((prev) => (prev === roundedHold ? prev : roundedHold));
        setClipLatched((prev) => (prev === b.clipLatched ? prev : b.clipLatched));
      }

      drawBroadcastSpectrumFrame({
        ctx,
        width,
        height: spectrumHeight,
        isDark,
        isSpeaking: curMode === 'speaking',
        bands: b.bands,
        bandPeaks: b.bandPeaks,
        rmsRatio: b.rmsRatio,
        holdDb: b.holdDb,
      });

      if (!reducedMotion && (isActive || b.holdDb > DB_FLOOR + 0.5 || b.rmsRatio > 0.005)) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const kickLoop = () => {
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    kickLoopRef.current = kickLoop;

    const themeObserver = new MutationObserver(() => {
      kickLoop();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    kickLoop();
    return () => {
      kickLoopRef.current = null;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      themeObserver.disconnect();
    };
  }, [showSpectrum, spectrumHeight]);

  useEffect(() => {
    if (showSpectrum || !diagnostics.signalActive) return;
    const rounded = diagnostics.peakDbFs <= DB_FLOOR + 0.5 ? DB_FLOOR : Math.round(diagnostics.peakDbFs * 10) / 10;
    setDisplayPeakDb((prev) => (rounded > prev ? rounded : prev));
    if (diagnostics.peakDbFs >= CLIP_THRESHOLD_DB) setClipLatched(true);
  }, [showSpectrum, diagnostics.signalActive, diagnostics.peakDbFs]);

  const defaultLabel = diagnostics.isTestingMic ? 'Studio Monitor Bus' : MODE_LABELS[mode];
  const isLiveHot = diagnostics.signalActive || mode === 'recording' || mode === 'speaking';

  return (
    <div
      dir="ltr"
      data-testid="broadcast-spectrum-analyzer"
      data-mode={mode}
      data-view={viewMode}
      data-haptic-pulse={hapticPulseKey}
      className={`w-full rounded-[2px] border overflow-hidden transition-colors ${
        accent === 'light'
          ? 'bg-[#141413] border-[#2E2E2A] text-[#F3F2EE]'
          : isLiveHot
            ? 'bg-[#EFECE6] dark:bg-[#141413] border-[#D9381E]/50 dark:border-[#F04E32]/50 text-[#111110] dark:text-[#F3F2EE]'
            : 'bg-[#EFECE6]/80 dark:bg-[#141413] border-[#D1CEC6] dark:border-[#2A2A27] text-[#111110] dark:text-[#F3F2EE]'
      }`}
    >
      <div className="px-2.5 sm:px-3 py-1.5 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-[1px] shrink-0 ${
              isLiveHot
                ? 'bg-[#D9381E] dark:bg-[#F04E32]'
                : mode === 'waiting_pause'
                  ? 'bg-[#B45309] dark:bg-[#E5A00D]'
                  : mode === 'listening' || mode === 'translating'
                    ? 'bg-[#15803D] dark:bg-emerald-400'
                    : 'bg-[#9E9B93] dark:bg-[#444440]'
            }`}
          />
          <span className="font-mono text-[11px] font-semibold tracking-[0.01em] truncate">
            {label ?? defaultLabel}
          </span>
          {sublabel && (
            <span className="hidden 2xl:inline text-[11px] text-[#595751] dark:text-[#A3A19A] truncate">
              · {sublabel}
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 sm:gap-2 shrink-0 font-mono text-[10px] tabular-nums">
          <div
            role="group"
            aria-label="Audio visualizer view mode"
            className="hidden sm:inline-flex items-center rounded-[1px] border border-[#D1CEC6] dark:border-[#2A2A27] divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] overflow-hidden"
          >
            {VIEW_MODES.map((item) => {
              const selected = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`visualizer-mode-${item.id}`}
                  onClick={() => setViewMode(item.id)}
                  className={`px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.06em] cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110]'
                      : 'bg-[#FAFAF7] dark:bg-[#1B1B19] text-[#595751] dark:text-[#9A9891] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <span
            data-testid="peak-clip-badge"
            className={`px-1 sm:px-1.5 py-0.5 rounded-[1px] font-bold tracking-[0.06em] ${
              clipLatched
                ? 'bg-[#D9381E] dark:bg-[#F04E32] text-[#FAFAF7]'
                : 'bg-[#E2DFD7] dark:bg-[#232320] text-[#787670] dark:text-[#6B6963]'
            }`}
          >
            CLIP
          </span>
          <button
            type="button"
            onClick={resetPeakHold}
            data-testid="peak-db-readout"
            title="Click to reset peak hold"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#1B1B19] hover:bg-[#E5E2DB] dark:hover:bg-[#252522] font-semibold cursor-pointer"
          >
            <span>PEAK {formatDbFs(displayPeakDb)}</span>
            <RotateCcw className="w-2.5 h-2.5 text-[#6B6963] dark:text-[#8E8C85]" />
          </button>
        </div>
      </div>

      {showWaveform && (
        <div
          className={
            showSpectrum ? 'border-b border-[#D1CEC6] dark:border-[#2A2A27]' : undefined
          }
        >
          <LiveWaveformCanvas
            mode={mode}
            level={level}
            accent={accent}
            height={waveformHeight}
          />
        </div>
      )}

      {showSpectrum && (
        <div ref={containerRef} className="w-full" style={{ height: spectrumHeight }}>
          <canvas
            ref={canvasRef}
            data-testid="broadcast-spectrum-canvas"
            aria-label="Live broadcast frequency spectrum analyzer and peak dB meter"
            className="block w-full h-full"
          />
        </div>
      )}

      {mode === 'waiting_pause' && (
        <div
          aria-hidden="true"
          className="h-1 w-full bg-[#D1CEC6] dark:bg-[#2A2A27] overflow-hidden"
        >
          <div
            className="h-full bg-[#D9381E] dark:bg-[#F04E32] transition-all duration-100"
            style={{ width: `${Math.round(Math.min(1, Math.max(0.05, pauseProgress)) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
