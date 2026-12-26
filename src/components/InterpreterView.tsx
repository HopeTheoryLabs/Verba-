import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLiveInterpreter } from '../hooks/useLiveInterpreter';
import { triggerHapticCue } from '../utils/haptics';
import {
  createSampleConversation,
  type ConversationTurn,
} from '../utils/interpreterState';
import type { VoicePreset } from '../utils/languages';
import type { OfflineLanguagePack } from '../utils/offlinePacks';
import {
  getDelayPresetMeta,
  type TranslationDelayPreset,
} from '../utils/speechTurnGate';
import { DualViewStage } from './DualViewStage';
import { LanguageControlBar } from './LanguageControlBar';
import { LiveVoiceStage } from './LiveVoiceStage';
import { OneTapPhrasesPanel } from './OneTapPhrasesPanel';
import type { WaveMode } from './SoundWaveVisualizer';
import { TranscriptFeed } from './TranscriptFeed';

interface InterpreterViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  hapticsEnabled: boolean;
  faceToFace: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  ephemeralMode: boolean;
  canUndoClear: boolean;
  installedPacks: Record<string, OfflineLanguagePack>;
  turns: ConversationTurn[];
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onChangeDelayPreset: (preset: TranslationDelayPreset) => void;
  onToggleHaptics: () => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onToggleEphemeralMode: () => void;
  onOpenOfflinePacks: () => void;
  onUpdateTurns: Dispatch<SetStateAction<ConversationTurn[]>>;
  onExportTurns: (format: 'txt' | 'md' | 'json') => void;
  onClearTurns: () => void;
  onUndoClear: () => void;
  onDismissUndo: () => void;
  onLiveActiveChange?: (active: boolean) => void;
}

export function InterpreterView({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  hapticsEnabled,
  faceToFace,
  offlineMode,
  deviceOnline,
  ephemeralMode,
  canUndoClear,
  installedPacks,
  turns,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onChangeVoicePreset,
  onChangeDelayPreset,
  onToggleHaptics,
  onToggleFaceToFace,
  onToggleOfflineMode,
  onToggleEphemeralMode,
  onOpenOfflinePacks,
  onUpdateTurns,
  onExportTurns,
  onClearTurns,
  onUndoClear,
  onDismissUndo,
  onLiveActiveChange,
}: InterpreterViewProps) {
  const effectiveOffline = offlineMode || !deviceOnline;
  const delayMeta = getDelayPresetMeta(delayPreset);

  const live = useLiveInterpreter({
    sourceLang,
    targetLang,
    voicePreset,
    delayPreset,
    hapticsEnabled,
    effectiveOffline,
    installedPacks,
    onUpdateTurns,
    onToggleFaceToFace,
  });

  const isSessionLive = Boolean(live.activeSpeaker || live.connectingSpeaker);
  useEffect(() => {
    onLiveActiveChange?.(isSessionLive);
  }, [isSessionLive, onLiveActiveChange]);

  const latestTurn = turns[turns.length - 1] ?? null;
  const isAutoLive = live.activeSpeaker === 'auto' || live.connectingSpeaker === 'auto';
  const downloadedCount = Object.keys(installedPacks).length;
  const hasPackForPair = Boolean(installedPacks[sourceLang] || installedPacks[targetLang]);

  const isAnyPlaybackActive = live.outputPlaying || Boolean(live.playingTurnId);
  const liveWaveMode: WaveMode = isAnyPlaybackActive
    ? 'speaking'
    : !live.activeSpeaker || live.muted
      ? 'idle'
      : live.gateSnapshot.phase;

  const liveWaveLabel = isAnyPlaybackActive
    ? 'Voice playback active'
    : !live.activeSpeaker
      ? `Ready · ${delayMeta.label}`
      : live.muted
        ? 'Microphone muted'
        : live.gateSnapshot.phase === 'recording'
          ? delayPreset === 'manual'
            ? 'Recording speech — tap Translate Now when finished'
            : 'Recording speech...'
          : live.gateSnapshot.phase === 'waiting_pause'
            ? `Pause detected · translating in ${(live.gateSnapshot.pauseRemainingMs / 1000).toFixed(1)}s`
            : live.gateSnapshot.phase === 'translating'
              ? 'Translating completed phrase...'
              : 'Listening for speech...';

  const liveWaveSublabel = isAnyPlaybackActive
    ? 'Mic paused during playback to prevent echo'
    : !live.activeSpeaker
      ? delayMeta.description
      : live.muted
        ? 'Unmute to resume capturing speech'
        : live.gateSnapshot.phase === 'waiting_pause'
          ? 'Keep speaking to extend, or tap Translate Now'
          : delayPreset === 'manual'
            ? 'Your words are buffered until you tap Translate Now'
            : `Auto-translates after ${delayMeta.shortLabel} of silence`;

  return (
    <div className="space-y-5">
      {/* Dedicated debounced screen-reader announcement region (never spammed at 10Hz) */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {live.srAnnouncement}
      </div>

      <LanguageControlBar
        sourceLang={sourceLang}
        targetLang={targetLang}
        voicePreset={voicePreset}
        delayPreset={delayPreset}
        faceToFace={faceToFace}
        offlineMode={offlineMode}
        effectiveOffline={effectiveOffline}
        hapticsEnabled={hapticsEnabled}
        ephemeralMode={ephemeralMode}
        hasPackForPair={hasPackForPair}
        downloadedCount={downloadedCount}
        turnsCount={turns.length}
        onChangeSourceLang={(code) => {
          live.stopLiveSession(false);
          onChangeSourceLang(code);
        }}
        onChangeTargetLang={(code) => {
          live.stopLiveSession(false);
          onChangeTargetLang(code);
        }}
        onSwapLanguages={() => {
          live.stopLiveSession(false);
          onSwapLanguages();
          live.fireHaptic('buttonTap');
        }}
        onChangeVoicePreset={onChangeVoicePreset}
        onChangeDelayPreset={(preset) => {
          onChangeDelayPreset(preset);
          live.fireHaptic('buttonTap');
        }}
        onToggleFaceToFace={() => {
          onToggleFaceToFace();
          live.fireHaptic('buttonTap');
        }}
        onToggleOfflineMode={() => {
          live.stopLiveSession(false);
          onToggleOfflineMode();
          live.fireHaptic('buttonTap');
        }}
        onToggleHaptics={() => {
          const nextEnabled = !hapticsEnabled;
          onToggleHaptics();
          if (nextEnabled) {
            triggerHapticCue('buttonTap', { enabled: true });
          }
        }}
        onToggleEphemeral={() => {
          onToggleEphemeralMode();
          live.fireHaptic('buttonTap');
        }}
        onOpenOfflinePacks={onOpenOfflinePacks}
        onExport={(fmt) => {
          onExportTurns(fmt);
          live.fireHaptic('buttonTap');
        }}
        onClear={() => {
          onClearTurns();
          live.fireHaptic('buttonTap');
        }}
      />

      {live.reconnectingMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
        >
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>{live.reconnectingMsg}</span>
        </div>
      )}

      {live.liveError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{live.liveError}</span>
          <div className="flex items-center gap-3 shrink-0">
            {live.missingOfflinePackPrompt && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="text-xs font-semibold text-[#0b1220] dark:text-[#d9ac48] underline"
              >
                Open Offline Packs
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                live.setLiveError(null);
                live.setMissingOfflinePackPrompt(false);
              }}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {faceToFace ? (
        <DualViewStage
          sourceLang={sourceLang}
          targetLang={targetLang}
          latestTurn={latestTurn}
          activeSpeaker={live.activeSpeaker}
          isAutoLive={isAutoLive}
          muted={live.muted}
          playingTurnId={live.playingTurnId}
          gateSnapshot={live.gateSnapshot}
          liveWaveMode={liveWaveMode}
          liveWaveLabel={liveWaveLabel}
          liveWaveLevelRef={live.liveWaveLevelRef}
          hapticPulseKey={live.hapticPulseKey}
          onToggleAutoLive={() => void live.toggleLiveSpeaker('auto')}
          onCommitNow={live.handleCommitNow}
          onToggleMute={live.handleToggleMute}
          onSwapLanguages={() => {
            live.stopLiveSession(false);
            onSwapLanguages();
            live.fireHaptic('buttonTap');
          }}
          onExitDualView={() => {
            onToggleFaceToFace();
            live.fireHaptic('buttonTap');
          }}
          onPlayTurn={(turn) => void live.handlePlayTurn(turn)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-5">
            <LiveVoiceStage
              sourceLang={sourceLang}
              targetLang={targetLang}
              delayPreset={delayPreset}
              effectiveOffline={effectiveOffline}
              activeSpeaker={live.activeSpeaker}
              connectingSpeaker={live.connectingSpeaker}
              detectedLiveSide={live.detectedLiveSide}
              muted={live.muted}
              isAnyPlaybackActive={isAnyPlaybackActive}
              gateSnapshot={live.gateSnapshot}
              liveWaveMode={liveWaveMode}
              liveWaveLabel={liveWaveLabel}
              liveWaveSublabel={liveWaveSublabel}
              liveWaveLevelRef={live.liveWaveLevelRef}
              hapticPulseKey={live.hapticPulseKey}
              onToggleSpeaker={(mode) => void live.toggleLiveSpeaker(mode)}
              onCommitNow={live.handleCommitNow}
              onToggleMute={live.handleToggleMute}
              onInterruptSpeech={live.handleInterruptSpeech}
            />

            <TranscriptFeed
              sourceLang={sourceLang}
              targetLang={targetLang}
              turns={turns}
              effectiveOffline={effectiveOffline}
              playingTurnId={live.playingTurnId}
              copiedTurnId={live.copiedTurnId}
              hapticPulseKey={live.hapticPulseKey}
              typedText={live.typedText}
              typedSpeaker={live.typedSpeaker}
              isTranslatingText={live.isTranslatingText}
              canUndoClear={canUndoClear}
              onChangeTypedText={live.setTypedText}
              onChangeTypedSpeaker={live.setTypedSpeaker}
              onSubmitTyped={(e) => {
                e.preventDefault();
                void live.translateTypedPhrase(live.typedText);
              }}
              onPlayTurn={(turn) => void live.handlePlayTurn(turn)}
              onCopyTurn={(turn) => void live.handleCopyTurn(turn)}
              onLoadSample={() => {
                onUpdateTurns((prev) => [
                  ...prev,
                  ...createSampleConversation(sourceLang, targetLang),
                ]);
                live.fireHaptic('buttonTap');
              }}
              onUndoClear={onUndoClear}
              onDismissUndo={onDismissUndo}
            />
          </div>

          <OneTapPhrasesPanel
            sourceLang={sourceLang}
            targetLang={targetLang}
            installedPacks={installedPacks}
            isTranslating={live.isTranslatingText}
            onTapPhrase={(phrase) => void live.handleTapOneTapPhrase(phrase)}
            onOpenOfflinePacks={onOpenOfflinePacks}
          />
        </div>
      )}
    </div>
  );
}
