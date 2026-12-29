import {
  ArrowLeftRight,
  FlipVertical2,
  MessageSquareWarning,
  Timer,
  Trash2,
  Vibrate,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { ExportFormat } from '../utils/exportTranscript';
import {
  languageLabel,
  TRAVEL_LANGUAGES,
  VOICE_OPTIONS,
  type ConversationTone,
  type PlaybackRate,
  type TravelLanguage,
  type VoicePreset,
} from '../utils/languages';
import {
  TRANSLATION_DELAY_PRESETS,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { ExportFormatMenu } from './ExportFormatMenu';
import { LanguageFlag } from './OpenSourceMedia';
import { ToneSpeedControl } from './ToneSpeedControl';

interface InterpreterControlsProps {
  sourceLang: string;
  targetLang: string;
  langA: TravelLanguage;
  langB: TravelLanguage;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  tone: ConversationTone;
  playbackRate: PlaybackRate;
  faceToFace: boolean;
  offlineMode: boolean;
  effectiveOffline: boolean;
  hapticsEnabled: boolean;
  hasPackForPair: boolean;
  downloadedCount: number;
  turnCount: number;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onChangeDelayPreset: (preset: TranslationDelayPreset) => void;
  onChangeTone: (tone: ConversationTone) => void;
  onTogglePlaybackRate: () => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onToggleHaptics: () => void;
  onOpenOfflinePacks: () => void;
  onOpenPartnerNotice?: () => void;
  onExportTranscript: (format: ExportFormat) => void;
  onCopyMarkdownTranscript?: () => void;
  onRequestClear: () => void;
}

const SELECT_CLS =
  'w-full min-h-[42px] bg-[#E5E2DB]/60 dark:bg-[#191917] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] text-[13px] sm:text-sm font-medium text-[#111110] dark:text-[#F3F2EE] cursor-pointer transition-colors hover:border-[#9E9B93] dark:hover:border-[#42423D] focus:outline-none focus:ring-2 focus:ring-[#D9381E]';

export function InterpreterControls({
  sourceLang,
  targetLang,
  langA,
  langB,
  voicePreset,
  delayPreset,
  tone,
  playbackRate,
  faceToFace,
  offlineMode,
  effectiveOffline,
  hapticsEnabled,
  hasPackForPair,
  downloadedCount,
  turnCount,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onChangeVoicePreset,
  onChangeDelayPreset,
  onChangeTone,
  onTogglePlaybackRate,
  onToggleFaceToFace,
  onToggleOfflineMode,
  onToggleHaptics,
  onOpenOfflinePacks,
  onOpenPartnerNotice,
  onExportTranscript,
  onCopyMarkdownTranscript,
  onRequestClear,
}: InterpreterControlsProps) {
  const { t } = useUiLocale();

  return (
    <section
      aria-label="Interpreter controls"
      className="bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] transition-colors"
    >
      {/* Top Rack: Channels + Acoustic Parameters */}
      <div className="p-4 sm:p-5 space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[1fr_auto_1fr_192px_196px] lg:items-end lg:gap-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 lg:contents">
          <div className="min-w-0">
            <label
              htmlFor="source-language-select"
              className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A] mb-1.5"
            >
              <span>CH A · {t.interpret.yourLanguage}</span>
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute start-2.5 sm:start-3 z-10 inline-flex items-center">
                <LanguageFlag code={sourceLang} size="sm" />
              </span>
              <select
                id="source-language-select"
                value={sourceLang}
                onChange={(e) => onChangeSourceLang(e.target.value)}
                className={`${SELECT_CLS} ps-9 pe-2 sm:ps-10 sm:pe-3 py-2`}
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwapLanguages}
            aria-label={`Swap ${langA.name} and ${langB.name}`}
            className="min-h-[42px] min-w-[42px] px-2.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] hover:text-[#D9381E] dark:hover:text-[#F04E32] text-[#111110] dark:text-[#F3F2EE] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9381E]"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <label
              htmlFor="target-language-select"
              className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A] mb-1.5"
            >
              <span>CH B · {t.interpret.theirLanguage}</span>
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute start-2.5 sm:start-3 z-10 inline-flex items-center">
                <LanguageFlag code={targetLang} size="sm" />
              </span>
              <select
                id="target-language-select"
                value={targetLang}
                onChange={(e) => onChangeTargetLang(e.target.value)}
                className={`${SELECT_CLS} ps-9 pe-2 sm:ps-10 sm:pe-3 py-2`}
              >
                {TRAVEL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:contents">
          <div className="min-w-0">
            <label
              htmlFor="voice-preset-select"
              className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A] mb-1.5"
            >
              {t.interpret.voice}
            </label>
            <select
              id="voice-preset-select"
              value={voicePreset}
              onChange={(e) => onChangeVoicePreset(e.target.value as VoicePreset)}
              className={`${SELECT_CLS} px-2.5 sm:px-3 py-2`}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="translation-delay-select"
              className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#595751] dark:text-[#A3A19A] mb-1.5"
            >
              <Timer className="w-3 h-3 text-[#D9381E] dark:text-[#F04E32] shrink-0" />
              <span className="truncate">{t.interpret.whenToTranslate}</span>
            </label>
            <select
              id="translation-delay-select"
              value={delayPreset}
              onChange={(e) => onChangeDelayPreset(e.target.value as TranslationDelayPreset)}
              className={`${SELECT_CLS} px-2.5 sm:px-3 py-2`}
            >
              {TRANSLATION_DELAY_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Lower Rail: Mode Switches, Tone/Speed Console, Session Utilities */}
      <div className="px-4 sm:px-5 py-3 bg-[#E5E2DB]/45 dark:bg-[#111110] border-t border-[#D1CEC6] dark:border-[#2A2A27] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleFaceToFace}
            aria-pressed={faceToFace}
            className={`min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              faceToFace
                ? 'bg-[#D9381E] dark:bg-[#F04E32] text-white border-[#D9381E] dark:border-[#F04E32]'
                : 'bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] border-[#D1CEC6] dark:border-[#2A2A27] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            <span>{t.interpret.dualView}</span>
          </button>

          <button
            type="button"
            onClick={onToggleOfflineMode}
            aria-pressed={offlineMode}
            className={`min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              effectiveOffline
                ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] border-[#111110] dark:border-[#F3F2EE]'
                : 'bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] border-[#D1CEC6] dark:border-[#2A2A27] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]'
            }`}
          >
            {effectiveOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{effectiveOffline ? t.interpret.offlineMode : t.interpret.online}</span>
          </button>

          <button
            type="button"
            onClick={onToggleHaptics}
            aria-pressed={hapticsEnabled}
            data-testid="haptics-toggle-btn"
            className={`min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              hapticsEnabled
                ? 'bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] border-[#111110] dark:border-[#6B6A64]'
                : 'bg-[#FAFAF7] dark:bg-[#191917] text-[#595751] dark:text-[#A3A19A] border-[#D1CEC6] dark:border-[#2A2A27] hover:text-[#111110] dark:hover:text-[#F3F2EE]'
            }`}
          >
            <Vibrate className="w-3.5 h-3.5" />
            <span>{hapticsEnabled ? t.interpret.hapticsOn : t.interpret.hapticsOff}</span>
          </button>

          {onOpenPartnerNotice && (
            <button
              type="button"
              onClick={onOpenPartnerNotice}
              data-testid="notify-speaker-btn"
              className="min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F] transition-colors cursor-pointer"
            >
              <MessageSquareWarning className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
              <span>{t.interpret.notifySpeaker}</span>
            </button>
          )}

          {effectiveOffline && (
            <button
              type="button"
              onClick={onOpenOfflinePacks}
              className="min-h-[38px] px-3 py-1.5 rounded-[2px] text-xs font-semibold text-[#C42E15] dark:text-[#FF6B4F] hover:underline transition-colors cursor-pointer"
            >
              {hasPackForPair
                ? `${downloadedCount} pack${downloadedCount === 1 ? '' : 's'} ready`
                : t.interpret.downloadOfflinePacks}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToneSpeedControl
            tone={tone}
            playbackRate={playbackRate}
            onChangeTone={onChangeTone}
            onTogglePlaybackRate={onTogglePlaybackRate}
            compact
          />

          <div className="inline-flex items-stretch border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] divide-x divide-[#D1CEC6] dark:divide-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917]">
            <ExportFormatMenu
              disabled={turnCount === 0}
              onSelectFormat={onExportTranscript}
              onCopyMarkdown={onCopyMarkdownTranscript}
            />
            <button
              type="button"
              disabled={turnCount === 0}
              onClick={onRequestClear}
              aria-label="Clear conversation history"
              className="min-h-[38px] px-3 py-1.5 hover:bg-[#FEF2F2] dark:hover:bg-[#251212] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] text-xs font-medium text-[#595751] dark:text-[#A3A19A] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.interpret.clearBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
