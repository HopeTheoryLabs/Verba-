import { Activity, Mic, Radio, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAudioDiagnostics } from '../contexts/AudioDiagnosticsContext';
import {
  dbFsToMeterRatio,
  formatDbFs,
  formatLatencyMs,
  formatSampleRate,
  type BufferHealthStatus,
} from '../utils/audioDiagnostics';

interface AudioDiagnosticMonitorProps {
  variant?: 'desktop' | 'mobile-strip';
}

const STATUS_CODE: Record<BufferHealthStatus, string> = {
  nominal: 'OK',
  standby: 'STB',
  advisory: 'ADV',
  degraded: 'DEG',
};

const STATUS_LABEL: Record<BufferHealthStatus, string> = {
  nominal: 'Nominal',
  standby: 'Standby',
  advisory: 'Advisory',
  degraded: 'Degraded',
};

function getHealthBarColor(status: BufferHealthStatus, active: boolean): string {
  if (!active) return 'bg-[#C8C5BC] dark:bg-[#2F2F2B]';
  if (status === 'degraded') return 'bg-[#D9381E] dark:bg-[#F04E32]';
  if (status === 'advisory') return 'bg-[#B45309] dark:bg-[#E5A00D]';
  if (status === 'nominal') return 'bg-[#15803D] dark:bg-emerald-400';
  return 'bg-[#595751] dark:bg-[#9A9891]';
}

function getStatusBadgeTone(status: BufferHealthStatus, signalActive: boolean): string {
  if (status === 'degraded') {
    return 'text-[#D9381E] dark:text-[#F04E32]';
  }
  if (status === 'advisory') {
    return 'text-[#B45309] dark:text-[#E5A00D]';
  }
  if (signalActive || status === 'nominal') {
    return 'text-[#15803D] dark:text-emerald-400';
  }
  return 'text-[#595751] dark:text-[#9A9891]';
}

export function AudioDiagnosticMonitor({ variant = 'desktop' }: AudioDiagnosticMonitorProps) {
  const {
    diagnostics,
    micMonitorError,
    toggleLocalMicMonitor,
    toggleSignalCalibration,
    resetPeakHold,
  } = useAudioDiagnostics();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeSegments = Math.max(0, Math.min(5, Math.round(diagnostics.bufferHealthPct / 20)));
  const statusCode = STATUS_CODE[diagnostics.bufferStatus];
  const statusTone = getStatusBadgeTone(diagnostics.bufferStatus, diagnostics.signalActive);
  const latencyText = formatLatencyMs(diagnostics.latencyMs);
  const sampleRateText = formatSampleRate(diagnostics.sampleRateHz);
  const peakRatio = dbFsToMeterRatio(diagnostics.peakDbFs);
  const isMobile = variant === 'mobile-strip';

  return (
    <div ref={containerRef} className={isMobile ? 'relative w-full' : 'relative hidden lg:block'}>
      <button
        type="button"
        dir="ltr"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={`Studio audio diagnostics: latency ${latencyText}, buffer health ${diagnostics.bufferHealthPct}% (${STATUS_LABEL[diagnostics.bufferStatus]}), sample rate ${sampleRateText}`}
        data-testid={isMobile ? 'audio-diagnostic-monitor-mobile' : 'audio-diagnostic-monitor'}
        onClick={() => setOpen((prev) => !prev)}
        className={
          isMobile
            ? 'w-full h-7 px-4 sm:px-6 flex items-center justify-between gap-3 bg-[#EFECE6]/90 dark:bg-[#161614] border-t border-[#D1CEC6] dark:border-[#262623] font-mono text-[10px] tabular-nums text-[#111110] dark:text-[#F3F2EE] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E]'
            : 'relative min-h-[38px] rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6]/85 dark:bg-[#191917] hover:bg-[#E7E4DC] dark:hover:bg-[#22221F] inline-flex items-stretch divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] font-mono tabular-nums text-[#111110] dark:text-[#F3F2EE] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]'
        }
      >
        {diagnostics.signalActive && !isMobile && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-[#D9381E] dark:bg-[#F04E32]"
          />
        )}

        {/* Latency readout */}
        <span
          className={
            isMobile
              ? 'inline-flex items-center gap-1.5 whitespace-nowrap'
              : 'px-2.5 flex flex-col justify-center items-start leading-none'
          }
        >
          <span className="text-[9px] tracking-[0.08em] text-[#6B6963] dark:text-[#8E8C85]">
            LAT
          </span>
          <span className={isMobile ? 'font-semibold' : 'text-[11px] font-semibold mt-0.5'}>
            {latencyText}
          </span>
        </span>

        {/* Buffer Health gauge + percentage + explicit status code */}
        <span
          className={
            isMobile
              ? 'inline-flex items-center gap-1.5 whitespace-nowrap'
              : 'px-2.5 flex flex-col justify-center items-start leading-none'
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[9px] tracking-[0.08em] text-[#6B6963] dark:text-[#8E8C85]">
              BUF
            </span>
            <span className={`text-[9px] font-bold tracking-[0.06em] ${statusTone}`}>
              {statusCode}
            </span>
          </span>
          <span className={isMobile ? 'inline-flex items-center gap-1' : 'inline-flex items-center gap-1.5 mt-0.5'}>
            <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`w-[2.5px] rounded-[0.5px] ${
                    idx === 0 ? 'h-1' : idx === 1 ? 'h-1.5' : idx === 2 ? 'h-2' : 'h-2.5'
                  } ${getHealthBarColor(diagnostics.bufferStatus, idx < activeSegments)}`}
                />
              ))}
            </span>
            <span className={isMobile ? 'font-semibold' : 'text-[11px] font-semibold'}>
              {diagnostics.bufferHealthPct}%
            </span>
          </span>
        </span>

        {/* Sample Rate readout */}
        <span
          className={
            isMobile
              ? 'inline-flex items-center gap-1.5 whitespace-nowrap'
              : 'px-2.5 flex flex-col justify-center items-start leading-none'
          }
        >
          <span className="text-[9px] tracking-[0.08em] text-[#6B6963] dark:text-[#8E8C85]">
            SR
          </span>
          <span className={isMobile ? 'font-semibold' : 'text-[11px] font-semibold mt-0.5'}>
            {sampleRateText}
          </span>
        </span>
      </button>

      {open && (
        <div
          id={popoverId}
          dir="ltr"
          role="dialog"
          aria-label="Studio Audio Diagnostic Inspector"
          data-testid="audio-diagnostic-popover"
          className="absolute end-0 mt-2 w-[312px] sm:w-[344px] z-50 rounded-[2px] border border-[#C8C5BC] dark:border-[#32322E] bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE] shadow-[0_12px_32px_rgba(17,17,16,0.16)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.55)]"
        >
          <div className="px-3.5 py-2.5 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-2 bg-[#EFECE6]/75 dark:bg-[#1A1A18]">
            <div className="inline-flex items-center gap-2 min-w-0">
              <Activity className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32] shrink-0" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.06em] truncate">
                STUDIO AUDIO BUS
              </span>
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border ${
                  diagnostics.isLive
                    ? 'border-[#D9381E]/50 text-[#D9381E] dark:text-[#F04E32] bg-[#D9381E]/10'
                    : diagnostics.isTestingMic
                      ? 'border-[#15803D]/50 text-[#15803D] dark:text-emerald-400 bg-[#15803D]/10'
                      : 'border-[#C8C5BC] dark:border-[#33332F] text-[#595751] dark:text-[#A3A19A]'
                }`}
              >
                {diagnostics.isLive ? 'LIVE' : diagnostics.isTestingMic ? 'MONITOR' : 'STANDBY'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close audio diagnostics"
              className="p-1 text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-3">
            <dl className="grid grid-cols-2 gap-px bg-[#D1CEC6] dark:bg-[#2A2A27] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] overflow-hidden font-mono tabular-nums">
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  CAPTURE RATE
                </dt>
                <dd className="text-xs font-semibold mt-0.5">{sampleRateText}</dd>
              </div>
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  OUTPUT RATE
                </dt>
                <dd className="text-xs font-semibold mt-0.5">
                  {formatSampleRate(diagnostics.outputSampleRateHz)}
                </dd>
              </div>
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  AUDIO BASE LAT
                </dt>
                <dd className="text-xs font-semibold mt-0.5">
                  {formatLatencyMs(diagnostics.audioBaseLatencyMs)}
                </dd>
              </div>
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  LINK RTT
                </dt>
                <dd className="text-xs font-semibold mt-0.5">
                  {formatLatencyMs(diagnostics.networkRttMs)}
                </dd>
              </div>
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  DSP ENGINE
                </dt>
                <dd className="text-xs font-semibold mt-0.5 truncate">
                  {diagnostics.captureEngine}
                </dd>
              </div>
              <div className="bg-[#FAFAF7] dark:bg-[#141413] px-2.5 py-2">
                <dt className="text-[9px] tracking-[0.06em] text-[#6B6963] dark:text-[#8E8C85]">
                  JITTER / QUEUE
                </dt>
                <dd className="text-xs font-semibold mt-0.5">
                  {diagnostics.jitterMs} ms · {diagnostics.queuedChunks} ch
                </dd>
              </div>
            </dl>

            {/* Live Peak dBFS Strip */}
            <div className="rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6]/70 dark:bg-[#191917] px-2.5 py-2">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
                <span className="text-[#6B6963] dark:text-[#8E8C85]">PEAK BUS LEVEL</span>
                <div className="inline-flex items-center gap-2">
                  {diagnostics.clipping && (
                    <span className="px-1 py-0.5 bg-[#D9381E] text-white text-[9px] font-bold rounded-[1px]">
                      CLIP
                    </span>
                  )}
                  <span className="font-semibold">{formatDbFs(diagnostics.peakDbFs)}</span>
                  <button
                    type="button"
                    onClick={resetPeakHold}
                    title="Reset peak hold"
                    aria-label="Reset peak hold"
                    className="p-0.5 text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-[#D8D5CD] dark:bg-[#2A2A27] rounded-[1px] overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    diagnostics.clipping
                      ? 'bg-[#D9381E] dark:bg-[#F04E32]'
                      : diagnostics.peakDbFs > -6
                        ? 'bg-[#B45309] dark:bg-[#E5A00D]'
                        : 'bg-[#15803D] dark:bg-emerald-400'
                  }`}
                  style={{ width: `${Math.round(peakRatio * 100)}%` }}
                />
              </div>
            </div>

            {micMonitorError && (
              <p
                role="alert"
                className="text-[11px] leading-snug text-[#D9381E] dark:text-[#F04E32] bg-[#D9381E]/8 border border-[#D9381E]/30 rounded-[2px] px-2.5 py-1.5"
              >
                {micMonitorError}
              </p>
            )}

            {/* Studio Monitor Actions */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                data-testid="diag-mic-check-btn"
                disabled={diagnostics.isLive}
                onClick={() => void toggleLocalMicMonitor()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] hover:bg-[#E5E2DB] dark:hover:bg-[#242421] text-xs font-mono font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Mic Check</span>
              </button>
              <button
                type="button"
                data-testid="diag-test-bus-btn"
                disabled={diagnostics.isLive}
                onClick={toggleSignalCalibration}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-[2px] border text-xs font-mono font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors ${
                  diagnostics.isTestingMic
                    ? 'border-[#D9381E] bg-[#D9381E] text-[#FAFAF7] hover:bg-[#BE2D16]'
                    : 'border-[#111110] dark:border-[#F3F2EE] bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] hover:bg-[#262624] dark:hover:bg-[#E0DED7]'
                }`}
              >
                {diagnostics.isTestingMic ? (
                  <>
                    <Radio className="w-3.5 h-3.5" />
                    <span>Stop Bus</span>
                  </>
                ) : (
                  <>
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Test Bus</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
