import { Send, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import { useLiveSession } from '../hooks/useLiveSession';
import { useTurnActions } from '../hooks/useTurnActions';
import { fetchPronunciationGuide } from '../lib/apiClient';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import { mergeStreamingText, type ConversationTurn, type SpeakerSide } from '../utils/interpreterState';
import { getLanguageByCode, usesNonLatinScript, type ConversationTone, type PlaybackRate, type VoicePreset } from '../utils/languages';
import { deriveQuickMicWave } from '../utils/liveWaveState';
import { getDelayPresetMeta, type TranslationDelayPreset } from '../utils/speechTurnGate';
import { createTurn } from '../utils/turns';
import { QuickLanguageBar, QuickPairShortcuts } from './QuickLanguageBar';
import { QuickMicCaptions } from './QuickMicCaptions';
import { QuickMicOrb } from './QuickMicOrb';
import type { ShowCardPayload } from './ShowCardModal';
import { SignedOutTryBar } from './SignedOutTryBar';
import { VoiceStatusAnnouncer } from './SoundWaveVisualizer';
import { SpeakScenariosStrip } from './SpeakScenariosStrip';
import { ToneSpeedControl } from './ToneSpeedControl';

interface QuickMicViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
  tone: ConversationTone;
  playbackRate: PlaybackRate;
  hapticsEnabled: boolean;
  offlineMode: boolean;
  deviceOnline: boolean;
  isAuthenticated: boolean;
  authReady: boolean;
  signingIn: boolean;
  recentTurns: ConversationTurn[];
  onSignIn: () => void;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onSwapLanguages: () => void;
  onChangeTone: (tone: ConversationTone) => void;
  onTogglePlaybackRate: () => void;
  onOpenInterpret: () => void;
  onOpenDualView: () => void;
  onOpenOfflinePacks: () => void;
  onShowCard: (card: ShowCardPayload) => void;
  onAppendTurn: (turn: ConversationTurn) => void;
  onUpdateTurn: (turnId: string, updater: (turn: ConversationTurn) => ConversationTurn) => void;
}

export function QuickMicView(props: QuickMicViewProps) {
  const {
    sourceLang, targetLang, voicePreset, delayPreset, tone, playbackRate, hapticsEnabled,
    offlineMode, deviceOnline, isAuthenticated, authReady, signingIn, recentTurns, onSignIn,
    onChangeSourceLang, onChangeTargetLang, onSwapLanguages, onChangeTone, onTogglePlaybackRate,
    onOpenInterpret, onOpenDualView, onOpenOfflinePacks, onShowCard, onAppendTurn, onUpdateTurn,
  } = props;
  const { t } = useUiLocale();
  const [hapticPulseKey, setHapticPulseKey] = useState(0);
  const [draftInput, setDraftInput] = useState('');
  const [draftOutput, setDraftOutput] = useState('');
  const [detectedDraftSide, setDetectedDraftSide] = useState<SpeakerSide>('a');

  const draftInputRef = useRef('');
  const draftOutputRef = useRef('');
  const langPairRef = useRef({ sourceLang, targetLang });
  const hapticsEnabledRef = useRef(hapticsEnabled);

  useEffect(() => {
    langPairRef.current = { sourceLang, targetLang };
    hapticsEnabledRef.current = hapticsEnabled;
  }, [sourceLang, targetLang, hapticsEnabled]);

  const fireHaptic = useCallback((cue: HapticCue) => {
    triggerHapticCue(cue, {
      enabled: hapticsEnabledRef.current,
      onVisualPulse: () => setHapticPulseKey((k) => k + 1),
    });
  }, []);

  const live = useLiveSession({ delayPreset, isAuthenticated, onHaptic: fireHaptic });
  const isEffectiveOffline = offlineMode || !deviceOnline;
  const turnActions = useTurnActions({
    voicePreset, playbackRate, tone,
    preferOffline: isEffectiveOffline || !isAuthenticated,
    onError: live.setErrorMessage, onClearError: live.clearError, onHaptic: fireHaptic,
  });

  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const delayMeta = getDelayPresetMeta(delayPreset);
  const needsSignIn = authReady && !isAuthenticated && !isEffectiveOffline;

  const commitDraft = useCallback(() => {
    const spoken = draftInputRef.current.trim();
    const translated = draftOutputRef.current.trim();
    if (translated) {
      const { sourceLang: a, targetLang: b } = langPairRef.current;
      const side = detectSpeakerSideFromTranscript(spoken, a, b, 'a');
      const turnTargetLang = side === 'a' ? b : a;
      const turn = createTurn({
        speaker: side,
        sourceLang: side === 'a' ? a : b,
        targetLang: turnTargetLang,
        sourceText: spoken || '(voice)',
        translatedText: translated,
        tone,
      });
      onAppendTurn(turn);
      if (!isEffectiveOffline && isAuthenticated && usesNonLatinScript(turnTargetLang, translated)) {
        const langName = getLanguageByCode(turnTargetLang).name;
        void fetchPronunciationGuide({ text: translated, langName }).then((pronunciation) => {
          if (!pronunciation) return;
          onUpdateTurn(turn.id, (prev) => (prev.pronunciation ? prev : { ...prev, pronunciation }));
        });
      }
    }
    draftInputRef.current = '';
    draftOutputRef.current = '';
    setDraftInput('');
    setDraftOutput('');
  }, [isAuthenticated, isEffectiveOffline, onAppendTurn, onUpdateTurn, tone]);

  const startHandsFreeSession = async (overridePair?: {
    sourceCode: string;
    targetCode: string;
  }) => {
    if (isEffectiveOffline) {
      fireHaptic('error');
      live.setErrorMessage(
        offlineMode && deviceOnline
          ? 'Offline mode is on. Turn it off to use live voice, or use your saved phrases.'
          : 'Live voice needs the internet. You can still use your saved phrases.',
      );
      return;
    }
    if (!isAuthenticated) {
      fireHaptic('buttonTap');
      onSignIn();
      return;
    }

    const activeSourceCode = overridePair?.sourceCode ?? sourceLang;
    const activeTargetCode = overridePair?.targetCode ?? targetLang;
    langPairRef.current = { sourceLang: activeSourceCode, targetLang: activeTargetCode };

    turnActions.stopPlayback();
    draftInputRef.current = '';
    draftOutputRef.current = '';
    setDraftInput('');
    setDraftOutput('');

    await live.start({
      mode: 'auto',
      sourceLang: activeSourceCode,
      targetLang: activeTargetCode,
      voicePreset,
      tone,
      autoDetect: true,
      onInputTranscript: (text) => {
        draftInputRef.current = mergeStreamingText(draftInputRef.current, text);
        setDraftInput(draftInputRef.current);
        const { sourceLang: currentA, targetLang: currentB } = langPairRef.current;
        setDetectedDraftSide(
          detectSpeakerSideFromTranscript(draftInputRef.current, currentA, currentB, 'a'),
        );
      },
      onOutputTranscript: (text) => {
        draftOutputRef.current = mergeStreamingText(draftOutputRef.current, text);
        setDraftOutput(draftOutputRef.current);
      },
      onTurnComplete: commitDraft,
      onEnded: commitDraft,
      onIdleTimeout: () => {
        live.setStatusNotice('Paused automatically after 90s of quiet. Tap the mic to resume.');
      },
    });
  };

  const handleToggleMic = () => {
    if (live.isActive) live.stop({ announceHaptic: true });
    else void startHandsFreeSession();
  };

  const handleLanguageChange = (which: 'a' | 'b', code: string) => {
    if (live.isActive) live.stop({ announceHaptic: false });
    if (which === 'a') onChangeSourceLang(code);
    else onChangeTargetLang(code);
  };

  const handleQuickPairShortcut = (targetCode: string) => {
    fireHaptic('buttonTap');
    const wasLive = live.isActive;
    const nextSource = targetCode === sourceLang ? targetLang : sourceLang;
    onChangeTargetLang(targetCode);
    if (wasLive) void startHandsFreeSession({ sourceCode: nextSource, targetCode });
  };

  const handleSwap = () => {
    if (live.isActive) live.stop({ announceHaptic: false });
    fireHaptic('buttonTap');
    onSwapLanguages();
  };

  const wave = deriveQuickMicWave({
    liveState: live.liveState, replayingTurnId: turnActions.playingTurnId,
    outputPlaying: live.outputPlaying, outputLevel: live.outputLevel, micLevel: live.micLevel,
    gateSnapshot: live.gateSnapshot, needsSignIn, isEffectiveOffline,
    langAName: langA.name, langBName: langB.name, delayShortLabel: delayMeta.shortLabel,
  });

  const localizedPrimaryStatus = needsSignIn
    ? t.speak.signInToStart
    : live.liveState === 'connecting'
      ? t.speak.connecting
      : wave.waveMode === 'speaking'
        ? turnActions.playingTurnId
          ? t.speak.replayingTranslation
          : t.speak.speakingTranslation
        : wave.waveMode === 'recording'
          ? t.speak.listeningClosely
          : wave.waveMode === 'translating'
            ? t.speak.translating
            : live.liveState === 'live'
              ? `${t.speak.listening} · ${langA.name} ↔ ${langB.name}`
              : isEffectiveOffline
                ? t.speak.offlineLiveOff
                : t.speak.tapToSpeak;

  return (
    <div className="space-y-8">
      <section
        aria-label="Quick hands-free voice interpreter"
        className="w-full rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] flex flex-col justify-between overflow-hidden transition-colors"
      >
        <VoiceStatusAnnouncer mode={wave.waveMode} />

        <QuickLanguageBar
          sourceLang={sourceLang}
          targetLang={targetLang}
          langA={langA}
          langB={langB}
          needsSignIn={needsSignIn}
          secondaryHint={wave.secondaryHint}
          onChangeSource={(code) => handleLanguageChange('a', code)}
          onChangeTarget={(code) => handleLanguageChange('b', code)}
          onSwap={handleSwap}
        />

        <div className="flex flex-col items-center justify-center px-4 sm:px-8 py-8 sm:py-10 gap-5 w-full">
          <div className="flex flex-col items-center gap-3 text-center max-w-xl w-full">
            <QuickMicOrb
              liveState={live.liveState}
              isActive={live.isActive}
              needsSignIn={needsSignIn}
              signingIn={signingIn}
              isEffectiveOffline={isEffectiveOffline}
              replayingTurnId={turnActions.playingTurnId}
              waveMode={wave.waveMode}
              activeLevel={wave.activeLevel}
              micLevel={live.micLevel}
              speechGate={live.gateSnapshot}
              hapticPulseKey={hapticPulseKey}
              primaryStatusLabel={localizedPrimaryStatus}
              langA={langA}
              langB={langB}
              onToggleMic={handleToggleMic}
            />

            {needsSignIn && (
              <p className="max-w-md text-xs leading-relaxed text-[#595751] dark:text-[#A3A19A]">
                {t.speak.signInNotice}
              </p>
            )}

            <QuickPairShortcuts
              langAName={langA.name}
              targetLang={targetLang}
              isActive={live.isActive}
              onSelectShortcut={handleQuickPairShortcut}
            />

            {!live.isActive && (
              <div className="pt-1">
                <ToneSpeedControl
                  compact
                  tone={tone}
                  playbackRate={playbackRate}
                  onChangeTone={(nextTone) => { fireHaptic('buttonTap'); onChangeTone(nextTone); }}
                  onTogglePlaybackRate={() => { fireHaptic('buttonTap'); onTogglePlaybackRate(); }}
                />
              </div>
            )}

            {needsSignIn && !live.isActive && (
              <SignedOutTryBar
                sourceLang={sourceLang}
                targetLang={targetLang}
                voicePreset={voicePreset}
                playbackRate={playbackRate}
                onShowCard={onShowCard}
                onOpenOfflinePacks={onOpenOfflinePacks}
              />
            )}

            {live.isActive && (live.gateSnapshot.canCommitNow || live.outputPlaying) && (
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {live.gateSnapshot.canCommitNow && !live.outputPlaying && (
                  <button
                    type="button"
                    onClick={() => live.commitCurrentTurn()}
                    className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#D9381E] hover:bg-[#BE2D16] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t.speak.translateNow}</span>
                  </button>
                )}
                {live.outputPlaying && (
                  <button
                    type="button"
                    onClick={() => live.interruptPlayback()}
                    className="min-h-[42px] px-4 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#1A1A18] hover:bg-[#EFECE6] dark:hover:bg-[#242421] text-[#111110] dark:text-[#F3F2EE] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {t.speak.stopVoice}
                  </button>
                )}
              </div>
            )}

            {live.remainingMinutes !== null &&
              live.remainingMinutes > 0 &&
              live.remainingMinutes < 5 && (
                <p
                  role="status"
                  className="text-xs font-medium text-[#92400E] dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/60 rounded-[2px] px-3.5 py-2"
                >
                  {live.remainingMinutes === 1
                    ? 'Approximately 1 minute of live voice remains today. Typed translation and offline packs remain available.'
                    : `Approximately ${live.remainingMinutes} minutes of live voice remain today. Typed translation and offline packs remain available.`}
                </p>
              )}

            {live.statusNotice && !live.errorMessage && (
              <p role="status" className="text-xs font-mono text-[#595751] dark:text-[#A3A19A]">
                {live.statusNotice}
              </p>
            )}

            {live.errorMessage && (
              <div
                role="alert"
                className="mt-1 text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-900/70 rounded-[2px] px-4 py-2.5 flex flex-col items-center gap-2"
              >
                <span>{live.errorMessage}</span>
                {isEffectiveOffline && (
                  <button
                    type="button"
                    onClick={onOpenOfflinePacks}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#C42E15] dark:text-[#FF6B4F] hover:underline cursor-pointer"
                  >
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>{t.speak.openSavedPhrases}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <QuickMicCaptions
          recentTurns={recentTurns}
          draftInput={draftInput}
          draftOutput={draftOutput}
          draftSourceLang={detectedDraftSide === 'a' ? langA : langB}
          draftTargetLang={detectedDraftSide === 'a' ? langB : langA}
          replayingTurnId={turnActions.playingTurnId}
          onReplayTurn={(turn) => void turnActions.playTurn(turn)}
          onShowCard={onShowCard}
          onOpenInterpret={onOpenInterpret}
          onOpenOfflinePacks={onOpenOfflinePacks}
        />
      </section>

      {!live.isActive && (
        <SpeakScenariosStrip
          onOpenInterpret={onOpenInterpret}
          onOpenDualView={onOpenDualView}
          onOpenOfflinePacks={onOpenOfflinePacks}
        />
      )}
    </div>
  );
}
