import { useCallback, useEffect, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { useInterpreterLive } from '../hooks/useInterpreterLive';
import { useTurnActions } from '../hooks/useTurnActions';
import { useTypedTranslate } from '../hooks/useTypedTranslate';
import { exportTranscriptFile, formatTranscript } from '../utils/exportTranscript';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import type { ConversationTurn } from '../utils/interpreterState';
import { getLanguageByCode, type ConversationTone, type PlaybackRate, type VoicePreset } from '../utils/languages';
import { deriveInterpreterWave } from '../utils/liveWaveState';
import { getOfflinePackByLang, getQuickPhrasesForPair } from '../utils/offlinePacks';
import { getDelayPresetMeta, type TranslationDelayPreset } from '../utils/speechTurnGate';
import { createTurn } from '../utils/turns';
import { ConversationFeed } from './ConversationFeed';
import { DualViewStage } from './DualViewStage';
import { InterpreterBanners } from './InterpreterBanners';
import { InterpreterControls } from './InterpreterControls';
import { LiveVoiceCard } from './LiveVoiceCard';
import { PartnerNoticeCard } from './PartnerNoticeCard';
import { QuickPhrasesSidebar, type InsertablePhrase } from './QuickPhrasesSidebar';
import type { ShowCardPayload } from './ShowCardModal';
import { VoiceStatusAnnouncer } from './SoundWaveVisualizer';

interface InterpreterViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  tone: ConversationTone;
  playbackRate: PlaybackRate;
  hapticsEnabled: boolean;
  saveHistory?: boolean;
  faceToFace: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  downloadedCodes: string[];
  turns: ConversationTurn[];
  isAuthenticated: boolean;
  authReady: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeVoicePreset: (voice: VoicePreset) => void;
  onChangeDelayPreset: (preset: TranslationDelayPreset) => void;
  onChangeTone: (tone: ConversationTone) => void;
  onTogglePlaybackRate: () => void;
  onToggleHaptics: () => void;
  onToggleFaceToFace: () => void;
  onToggleOfflineMode: () => void;
  onOpenOfflinePacks: () => void;
  onDeleteTurn?: (turnId: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  hasMoreHistory?: boolean;
  loadingOlder?: boolean;
  onLoadOlderTurns?: () => void;
  onShowCard: (card: ShowCardPayload) => void;
  onUpdateTurns: (updater: (prev: ConversationTurn[]) => ConversationTurn[]) => void;
}

export function InterpreterView(props: InterpreterViewProps) {
  const {
    sourceLang, targetLang, voicePreset, delayPreset, tone, playbackRate, hapticsEnabled,
    saveHistory = true, faceToFace, offlineMode, deviceOnline, downloadedCodes, turns,
    isAuthenticated, authReady, signingIn, onSignIn, onChangeSourceLang, onChangeTargetLang,
    onSwapLanguages, onChangeVoicePreset, onChangeDelayPreset, onChangeTone, onTogglePlaybackRate,
    onToggleHaptics, onToggleFaceToFace, onToggleOfflineMode, onOpenOfflinePacks, onDeleteTurn,
    onClearHistory, hasMoreHistory, loadingOlder, onLoadOlderTurns, onShowCard, onUpdateTurns,
  } = props;

  const { t } = useUiLocale();
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [partnerNoticeOpen, setPartnerNoticeOpen] = useState(false);

  const hapticsEnabledRef = useRef(hapticsEnabled);
  const stopPlaybackRef = useRef<() => void>(() => undefined);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevTurnCountRef = useRef(turns.length);

  useEffect(() => {
    hapticsEnabledRef.current = hapticsEnabled;
  }, [hapticsEnabled]);

  useEffect(() => {
    if (turns.length > prevTurnCountRef.current) {
      feedEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
    prevTurnCountRef.current = turns.length;
  }, [turns.length]);

  const fireHaptic = useCallback((cue: HapticCue) => {
    triggerHapticCue(cue, {
      enabled: hapticsEnabledRef.current,
      onVisualPulse: () => setHapticPulseKey((prev) => prev + 1),
    });
  }, []);

  const effectiveOffline = offlineMode || !deviceOnline;
  const session = useInterpreterLive({
    sourceLang, targetLang, voicePreset, delayPreset, tone, effectiveOffline, downloadedCodes,
    isAuthenticated, onSignIn,
    onStopPlayback: useCallback(() => stopPlaybackRef.current(), []),
    onHaptic: fireHaptic, onUpdateTurns,
  });

  const handleUpdateSingleTurn = useCallback(
    (turnId: string, updater: (turn: ConversationTurn) => ConversationTurn) => {
      onUpdateTurns((prev) => prev.map((turn) => (turn.id === turnId ? updater(turn) : turn)));
    },
    [onUpdateTurns],
  );

  const turnActions = useTurnActions({
    voicePreset, playbackRate, tone,
    preferOffline: effectiveOffline || !isAuthenticated,
    effectiveOffline, downloadedCodes, isAuthenticated,
    onUpdateTurn: handleUpdateSingleTurn,
    onError: session.live.setErrorMessage,
    onClearError: session.live.clearError,
    onHaptic: fireHaptic,
  });

  useEffect(() => {
    stopPlaybackRef.current = turnActions.stopPlayback;
  }, [turnActions.stopPlayback]);

  const typed = useTypedTranslate({
    sourceLang, targetLang, tone, effectiveOffline, downloadedCodes, isAuthenticated, onSignIn,
    onAppendTurn: session.appendTurn,
    onError: session.reportError,
    onClearError: session.clearAllErrors,
    onHaptic: fireHaptic,
  });

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const latestTurn = turns[turns.length - 1] ?? null;
  const isAutoLive = session.activeSpeaker === 'auto' || session.live.connectingMode === 'auto';
  const hasPackForPair =
    Boolean(getOfflinePackByLang(sourceLang) && downloadedCodes.includes(sourceLang)) ||
    Boolean(getOfflinePackByLang(targetLang) && downloadedCodes.includes(targetLang));
  const isAnyPlaybackActive =
    session.live.outputPlaying || session.offlineSpeaking || Boolean(turnActions.playingTurnId);

  const wave = deriveInterpreterWave({
    isAnyPlaybackActive, activeSpeaker: session.activeSpeaker, muted: session.live.muted,
    effectiveOffline, gateSnapshot: session.live.gateSnapshot, delayPreset, delayMeta,
    micLevel: session.live.micLevel, outputLevel: session.live.outputLevel,
  });

  const handleInsertPhrase = (phrase: InsertablePhrase) => {
    session.appendTurn(
      createTurn({
        speaker: 'a',
        sourceLang: phrase.sourceLang,
        targetLang: phrase.targetLang,
        sourceText: phrase.sourceText,
        translatedText: phrase.translatedText,
        pronunciation: phrase.pronunciation,
        culturalNote: phrase.culturalNote,
        tone: phrase.tone,
      }),
    );
    fireHaptic('buttonTap');
  };

  const handleConfirmClear = async () => {
    setIsClearing(true);
    session.stopAllLive(false);
    await onClearHistory();
    setIsClearing(false);
    setConfirmingClear(false);
  };

  return (
    <div className="space-y-4">
      <VoiceStatusAnnouncer mode={wave.mode} />

      <InterpreterBanners
        confirmingClear={confirmingClear}
        isClearing={isClearing}
        isAuthenticated={isAuthenticated}
        authReady={authReady}
        signingIn={signingIn}
        effectiveOffline={effectiveOffline}
        remainingMinutes={session.live.remainingMinutes}
        statusNotice={session.live.statusNotice}
        errorMessage={session.live.errorMessage}
        missingOfflinePackPrompt={session.missingOfflinePackPrompt}
        onSignIn={onSignIn}
        onCloseClearDialog={() => setConfirmingClear(false)}
        onConfirmClear={() => void handleConfirmClear()}
        onOpenOfflinePacks={onOpenOfflinePacks}
        onDismissError={session.clearAllErrors}
      />

      <InterpreterControls
        sourceLang={sourceLang}
        targetLang={targetLang}
        langA={langA}
        langB={langB}
        voicePreset={voicePreset}
        delayPreset={delayPreset}
        tone={tone}
        playbackRate={playbackRate}
        faceToFace={faceToFace}
        offlineMode={offlineMode}
        effectiveOffline={effectiveOffline}
        hapticsEnabled={hapticsEnabled}
        hasPackForPair={hasPackForPair}
        downloadedCount={downloadedCodes.length}
        turnCount={turns.length}
        onChangeSourceLang={(code) => {
          session.stopAllLive(false);
          onChangeSourceLang(code);
        }}
        onChangeTargetLang={(code) => {
          session.stopAllLive(false);
          onChangeTargetLang(code);
        }}
        onSwapLanguages={() => {
          session.stopAllLive(false);
          onSwapLanguages();
          fireHaptic('buttonTap');
        }}
        onChangeVoicePreset={onChangeVoicePreset}
        onChangeDelayPreset={(preset) => {
          onChangeDelayPreset(preset);
          fireHaptic('buttonTap');
        }}
        onChangeTone={(nextTone) => {
          onChangeTone(nextTone);
          fireHaptic('buttonTap');
        }}
        onTogglePlaybackRate={() => {
          onTogglePlaybackRate();
          fireHaptic('buttonTap');
        }}
        onToggleFaceToFace={() => {
          onToggleFaceToFace();
          fireHaptic('buttonTap');
        }}
        onToggleOfflineMode={() => {
          session.stopAllLive(false);
          onToggleOfflineMode();
          fireHaptic('buttonTap');
        }}
        onToggleHaptics={() => {
          const next = !hapticsEnabled;
          onToggleHaptics();
          if (next) {
            triggerHapticCue('buttonTap', {
              enabled: true,
              onVisualPulse: () => setHapticPulseKey((prev) => prev + 1),
            });
          }
        }}
        onOpenOfflinePacks={onOpenOfflinePacks}
        onOpenPartnerNotice={() => { setPartnerNoticeOpen(true); fireHaptic('buttonTap'); }}
        onExportTranscript={(format) => {
          exportTranscriptFile(turns, sourceLang, targetLang, format);
          fireHaptic('buttonTap');
        }}
        onCopyMarkdownTranscript={() => {
          const md = formatTranscript(turns, sourceLang, targetLang, 'md').content;
          void navigator.clipboard?.writeText(md);
          fireHaptic('buttonTap');
        }}
        onRequestClear={() => { setConfirmingClear(true); fireHaptic('buttonTap'); }}
      />

      {faceToFace ? (
        <DualViewStage
          sourceLang={sourceLang}
          targetLang={targetLang}
          langA={langA}
          langB={langB}
          latestTurn={latestTurn}
          topPartnerText={
            latestTurn
              ? latestTurn.speaker === 'a'
                ? latestTurn.translatedText
                : latestTurn.sourceText
              : `${t.interpret.dualReadyIn} ${langB.name}`
          }
          bottomUserText={
            latestTurn
              ? latestTurn.speaker === 'a'
                ? latestTurn.sourceText
                : latestTurn.translatedText
              : t.interpret.dualTapStart
          }
          activeSpeaker={session.activeSpeaker}
          isAutoLive={isAutoLive}
          muted={session.live.muted}
          gateSnapshot={session.live.gateSnapshot}
          liveWaveMode={wave.mode}
          liveWaveLevel={wave.level}
          liveWaveLabel={wave.label}
          hapticPulseKey={hapticPulseKey}
          playingTurnId={turnActions.playingTurnId}
          onToggleHandsFree={() => void session.toggleLiveSpeaker('auto')}
          onCommitNow={() => session.live.commitCurrentTurn()}
          onToggleMute={session.live.toggleMute}
          onSwapLanguages={() => {
            session.stopAllLive(false);
            onSwapLanguages();
            fireHaptic('buttonTap');
          }}
          onExitDualView={() => {
            onToggleFaceToFace();
            fireHaptic('buttonTap');
          }}
          onPlayTurn={(turn) => void turnActions.playTurn(turn)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-4">
            <LiveVoiceCard
              langA={langA}
              langB={langB}
              effectiveOffline={effectiveOffline}
              delayDescription={delayMeta.description}
              activeSpeaker={session.activeSpeaker}
              connectingSpeaker={session.live.connectingMode}
              detectedLiveSide={session.detectedLiveSide}
              isAutoLive={isAutoLive}
              isAnyPlaybackActive={isAnyPlaybackActive}
              muted={session.live.muted}
              gateSnapshot={session.live.gateSnapshot}
              liveWaveMode={wave.mode}
              liveWaveLevel={wave.level}
              liveWaveLabel={wave.label}
              liveWaveSublabel={wave.sublabel}
              hapticPulseKey={hapticPulseKey}
              onToggleSpeaker={(mode) => void session.toggleLiveSpeaker(mode)}
              onCommitNow={() => session.live.commitCurrentTurn()}
              onToggleMute={session.live.toggleMute}
              onInterruptSpeech={() => {
                session.live.interruptPlayback();
                turnActions.stopPlayback();
              }}
            />

            <ConversationFeed
              turns={turns}
              langA={langA}
              langB={langB}
              effectiveOffline={effectiveOffline}
              playingTurnId={turnActions.playingTurnId}
              copiedTurnId={turnActions.copiedTurnId}
              flippingTurnId={turnActions.flippingTurnId}
              hasMoreHistory={hasMoreHistory}
              loadingOlder={loadingOlder}
              hapticPulseKey={hapticPulseKey}
              typedText={typed.typedText}
              typedSpeaker={typed.typedSpeaker}
              isTranslatingText={typed.isTranslating}
              feedEndRef={feedEndRef}
              onChangeTypedText={typed.setTypedText}
              onChangeTypedSpeaker={typed.setTypedSpeaker}
              onSubmitTyped={(e) => void typed.submit(e)}
              onPlayTurn={(turn) => void turnActions.playTurn(turn)}
              onCopyTurn={(turn) => void turnActions.copyTurn(turn)}
              onFlipTurn={(turn) => void turnActions.flipTurnDirection(turn)}
              onShowCard={onShowCard}
              onDeleteTurn={onDeleteTurn ? (turn) => void onDeleteTurn(turn.id) : undefined}
              onLoadOlderTurns={onLoadOlderTurns}
            />
          </div>

          <QuickPhrasesSidebar
            langA={langA}
            langB={langB}
            voicePreset={voicePreset}
            playbackRate={playbackRate}
            preferOffline={effectiveOffline || !isAuthenticated}
            quickPhrases={getQuickPhrasesForPair(sourceLang, targetLang, 6)}
            onTapPhrase={handleInsertPhrase}
            onShowCard={onShowCard}
          />
        </div>
      )}

      <PartnerNoticeCard
        open={partnerNoticeOpen}
        targetLang={targetLang}
        saveHistory={saveHistory}
        onClose={() => setPartnerNoticeOpen(false)}
      />
    </div>
  );
}
