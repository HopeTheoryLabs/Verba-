import { Gauge } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { ConversationTone, PlaybackRate } from '../utils/languages';

interface ToneSpeedControlProps {
  tone: ConversationTone;
  playbackRate: PlaybackRate;
  onChangeTone: (tone: ConversationTone) => void;
  onTogglePlaybackRate: () => void;
  compact?: boolean;
}

/**
 * Machined studio toggle bank for Polite/Casual register and 1x / 0.8x slow replay.
 */
export function ToneSpeedControl({
  tone,
  playbackRate,
  onChangeTone,
  onTogglePlaybackRate,
  compact = false,
}: ToneSpeedControlProps) {
  const { t } = useUiLocale();
  const isSlow = playbackRate === 0.8;

  return (
    <div
      className={`flex flex-wrap items-center ${compact ? 'justify-center gap-2' : 'gap-2'}`}
      aria-label={`${t.toneSpeed.toneLabel} & ${t.toneSpeed.speedLabel}`}
    >
      <div
        role="group"
        aria-label={t.toneSpeed.toneLabel}
        className="inline-flex items-center rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6] dark:bg-[#191917] divide-x divide-[#D1CEC6] dark:divide-[#2A2A27]"
      >
        <span className="hidden sm:inline-flex items-center px-2.5 text-[11px] font-mono text-[#595751] dark:text-[#9A9891] select-none">
          {t.toneSpeed.toneLabel}
        </span>
        <button
          type="button"
          onClick={() => onChangeTone('polite')}
          aria-pressed={tone === 'polite'}
          title={t.toneSpeed.tonePoliteHint}
          data-testid="tone-toggle-polite"
          className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E] ${
            tone === 'polite'
              ? 'bg-[#111110] text-[#FAFAF7] dark:bg-[#F3F2EE] dark:text-[#111110]'
              : 'text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
          }`}
        >
          {t.toneSpeed.polite}
        </button>
        <button
          type="button"
          onClick={() => onChangeTone('casual')}
          aria-pressed={tone === 'casual'}
          title={t.toneSpeed.toneCasualHint}
          data-testid="tone-toggle-casual"
          className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D9381E] ${
            tone === 'casual'
              ? 'bg-[#111110] text-[#FAFAF7] dark:bg-[#F3F2EE] dark:text-[#111110]'
              : 'text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
          }`}
        >
          {t.toneSpeed.casual}
        </button>
      </div>

      <button
        type="button"
        onClick={onTogglePlaybackRate}
        aria-pressed={isSlow}
        data-testid="playback-rate-toggle"
        className={`min-h-[40px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E] ${
          isSlow
            ? 'border-[#D9381E] bg-[#D9381E]/10 text-[#B42A14] dark:border-[#F04E32] dark:bg-[#F04E32]/15 dark:text-[#FF7A63]'
            : 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#EFECE6] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#E5E2DB] dark:hover:bg-[#242421]'
        }`}
      >
        <Gauge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="text-[#595751] dark:text-[#9A9891] font-mono text-[11px] font-medium hidden sm:inline">
          {t.toneSpeed.speedLabel}
        </span>
        <span className="font-mono tabular-nums">
          {isSlow ? t.toneSpeed.slowSpeed : t.toneSpeed.normalSpeed}
        </span>
      </button>
    </div>
  );
}
