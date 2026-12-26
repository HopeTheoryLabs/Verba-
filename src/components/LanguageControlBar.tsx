import {
  ArrowLeftRight,
  Download,
  EyeOff,
  FlipVertical2,
  Timer,
  Trash2,
  Vibrate,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  getLanguageByCode,
  TRAVEL_LANGUAGES,
  VOICE_OPTIONS,
  type VoicePreset,
} from '../utils/languages';
import {
  TRANSLATION_DELAY_PRESETS,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';

interface LanguageControlBarProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  faceToFace: boolean;
  offlineMode: boolean;
  effectiveOffline: boolean;
  hapticsEnabled: boolean;
  ephemeralMode: boolean;
  hasPackForPair: boolean;
  downloadedCount: number;
  turnsCount: number;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onChangeDelayPreset: (preset: TranslationDelayPreset) => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onToggleHaptics: () => void;
  onToggleEphemeral: () => void;
  onOpenOfflinePacks: () => void;
  onExport: (format: 'txt' | 'md' | 'json') => void;
  onClear: () => void;
}

export function LanguageControlBar({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  faceToFace,
  offlineMode,
  effectiveOffline,
  hapticsEnabled,
  ephemeralMode,
  hasPackForPair,
  downloadedCount,
  turnsCount,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onChangeVoicePreset,
  onChangeDelayPreset,
  onToggleFaceToFace,
  onToggleOfflineMode,
  onToggleHaptics,
  onToggleEphemeral,
  onOpenOfflinePacks,
  onExport,
  onClear,
}: LanguageControlBarProps) {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);

  return (
    <section
      aria-label="Interpreter controls"
      className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 transition-colors"
    >
      <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[1fr_auto_1fr_170px_190px] lg:items-end lg:gap-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 lg:contents">
          <div className="min-w-0">
            <label
              htmlFor="source-language-select"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Language A
            </label>
            <select
              id="source-language-select"
              value={sourceLang}
              onChange={(e) => {
                const next = e.target.value;
                if (next === targetLang) {
                  onSwapLanguages();
                } else {
                  onChangeSourceLang(next);
                }
              }}
              className="w-full min-h-[44px] px-2.5 sm:px-3.5 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
            >
              {TRAVEL_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onSwapLanguages}
            aria-label={`Swap ${langA.name} and ${langB.name}`}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#c59633]"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <label
              htmlFor="target-language-select"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Language B
            </label>
            <select
              id="target-language-select"
              value={targetLang}
              onChange={(e) => {
                const next = e.target.value;
                if (next === sourceLang) {
                  onSwapLanguages();
                } else {
                  onChangeTargetLang(next);
                }
              }}
              className="w-full min-h-[44px] px-2.5 sm:px-3.5 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
            >
              {TRAVEL_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:contents">
          <div className="min-w-0">
            <label
              htmlFor="voice-preset-select"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Voice Output
            </label>
            <select
              id="voice-preset-select"
              value={voicePreset}
              onChange={(e) => onChangeVoicePreset(e.target.value as VoicePreset)}
              className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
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
              className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              <Timer className="w-3.5 h-3.5 text-[#8f6814] dark:text-[#d9ac48] shrink-0" />
              <span className="truncate">Translation Timing</span>
            </label>
            <select
              id="translation-delay-select"
              value={delayPreset}
              onChange={(e) => onChangeDelayPreset(e.target.value as TranslationDelayPreset)}
              className="w-full min-h-[44px] px-2.5 sm:px-3 py-2 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/90 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c59633]"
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

      {/* Mode & Session Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleFaceToFace}
            aria-pressed={faceToFace}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              faceToFace
                ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                : 'bg-white dark:bg-[#141f35] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            <span>Dual-View</span>
          </button>

          <button
            type="button"
            onClick={onToggleOfflineMode}
            aria-pressed={offlineMode}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              effectiveOffline
                ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                : 'bg-white dark:bg-[#141f35] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
            }`}
          >
            {effectiveOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{effectiveOffline ? 'Offline Mode' : 'Online'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleHaptics}
            aria-pressed={hapticsEnabled}
            data-testid="haptics-toggle-btn"
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              hapticsEnabled
                ? 'bg-amber-50 dark:bg-amber-500/15 text-[#8f6814] dark:text-[#d9ac48] border-amber-200 dark:border-amber-500/35'
                : 'bg-white dark:bg-[#141f35] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
            }`}
          >
            <Vibrate className="w-3.5 h-3.5" />
            <span>{hapticsEnabled ? 'Haptics On' : 'Haptics Off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleEphemeral}
            aria-pressed={ephemeralMode}
            title="When enabled, conversation history is kept in memory only and never saved to browser storage"
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              ephemeralMode
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                : 'bg-white dark:bg-[#141f35] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42]'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>{ephemeralMode ? 'Private (Not Saved)' : 'Save Locally'}</span>
          </button>

          {effectiveOffline && (
            <button
              type="button"
              onClick={onOpenOfflinePacks}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#8f6814] dark:text-[#d9ac48] hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
            >
              {hasPackForPair
                ? `${downloadedCount} pack${downloadedCount === 1 ? '' : 's'} ready`
                : 'Download offline packs'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] overflow-hidden">
            <button
              type="button"
              disabled={turnsCount === 0}
              onClick={() => onExport('txt')}
              aria-label="Export conversation transcript as TXT"
              className="min-h-[40px] px-3 py-2 hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>TXT</span>
            </button>
            <button
              type="button"
              disabled={turnsCount === 0}
              onClick={() => onExport('md')}
              aria-label="Export conversation transcript as Markdown"
              className="min-h-[40px] px-2.5 py-2 border-l border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45"
            >
              MD
            </button>
            <button
              type="button"
              disabled={turnsCount === 0}
              onClick={() => onExport('json')}
              aria-label="Export conversation transcript as JSON"
              className="min-h-[40px] px-2.5 py-2 border-l border-slate-200 dark:border-slate-700/90 hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45"
            >
              JSON
            </button>
          </div>

          <button
            type="button"
            disabled={turnsCount === 0}
            onClick={onClear}
            aria-label="Clear conversation history"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#141f35] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    </section>
  );
}
