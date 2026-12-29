import { useEffect, useRef } from 'react';
import { useAudioDiagnostics } from '../contexts/AudioDiagnosticsContext';
import { WAVEFORM_SAMPLE_COUNT } from '../utils/audioDiagnostics';
import {
  drawLiveWaveformFrame,
  synthesizeListeningWaveform,
} from '../utils/waveformRenderer';
import type { WaveMode } from './SoundWaveVisualizer';

interface LiveWaveformCanvasProps {
  mode: WaveMode;
  level: number;
  accent?: 'cobalt' | 'amber' | 'light';
  height?: number;
}

/**
 * DPR-scaled 60fps HTML5 Canvas time-domain audio oscilloscope waveform visualizer.
 * Renders real zero-crossing-triggered Web Audio PCM samples when capturing/monitoring,
 * or a smooth voice-envelope waveform during listening and playback states.
 */
export function LiveWaveformCanvas({
  mode,
  level,
  accent = 'cobalt',
  height = 56,
}: LiveWaveformCanvasProps) {
  const { diagnostics } = useAudioDiagnostics();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const stateRef = useRef({ mode, level, accent, diagnostics });
  const kickLoopRef = useRef<(() => void) | null>(null);

  const traceRef = useRef({
    current: new Float32Array(WAVEFORM_SAMPLE_COUNT),
    ghost: new Float32Array(WAVEFORM_SAMPLE_COUNT),
    synthPhase: 0,
  });

  useEffect(() => {
    stateRef.current = { mode, level, accent, diagnostics };
    kickLoopRef.current?.();
  }, [mode, level, accent, diagnostics]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();
    let width = Math.max(220, container.clientWidth);

    const resize = () => {
      const nextWidth = Math.max(220, Math.floor(container.clientWidth));
      width = nextWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(nextWidth * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      kickLoopRef.current?.();
    });
    resizeObserver.observe(container);

    const renderFrame = (now: number) => {
      rafId = 0;
      const dtMs = Math.max(8, Math.min(64, now - lastTime));
      lastTime = now;

      const { mode: curMode, level: curLevel, accent: curAccent, diagnostics: diag } =
        stateRef.current;
      const t = traceRef.current;
      const isDark = curAccent === 'light' || document.documentElement.classList.contains('dark');
      const hasLiveSignal = diag.signalActive;
      const isActive = hasLiveSignal || curMode !== 'idle';

      let target: number[];
      if (hasLiveSignal && diag.waveformSamples.length === WAVEFORM_SAMPLE_COUNT) {
        // Amplify subtle microphone room levels gently so listening speech is clearly readable
        const livePeak = Math.max(...diag.waveformSamples.map((v) => Math.abs(v)), 0);
        const gain = livePeak > 0.02 ? Math.min(2.2, 0.72 / livePeak) : 1;
        target = diag.waveformSamples.map((v) => Math.max(-1, Math.min(1, v * gain)));
      } else if (curMode !== 'idle') {
        const speed =
          curMode === 'recording'
            ? 0.0085
            : curMode === 'speaking'
              ? 0.0075
              : curMode === 'listening'
                ? 0.0045
                : 0.0055;
        t.synthPhase += dtMs * speed;
        target = synthesizeListeningWaveform(
          curMode,
          curLevel,
          t.synthPhase,
          WAVEFORM_SAMPLE_COUNT,
        );
      } else {
        target = [];
      }

      const blend = Math.min(1, (dtMs / 1000) * 24);
      const ghostBlend = Math.min(1, (dtMs / 1000) * 7.5);
      let residualEnergy = 0;

      for (let i = 0; i < WAVEFORM_SAMPLE_COUNT; i += 1) {
        const goal = target[i] ?? 0;
        t.ghost[i] += (t.current[i] - t.ghost[i]) * ghostBlend;
        t.current[i] += (goal - t.current[i]) * blend;
        residualEnergy += Math.abs(t.current[i]) + Math.abs(t.ghost[i]);
      }

      drawLiveWaveformFrame({
        ctx,
        width,
        height,
        isDark,
        mode: curMode,
        signalActive: hasLiveSignal,
        samples: t.current,
        ghostSamples: t.ghost,
      });

      if (!reducedMotion && (isActive || residualEnergy > 0.04)) {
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
      resizeObserver.disconnect();
      themeObserver.disconnect();
    };
  }, [height]);

  return (
    <div ref={containerRef} className="w-full" style={{ height }}>
      <canvas
        ref={canvasRef}
        data-testid="live-waveform-canvas"
        aria-label="Live animated audio waveform visualizer"
        className="block w-full h-full"
      />
    </div>
  );
}
