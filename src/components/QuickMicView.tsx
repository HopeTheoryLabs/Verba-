import { Send, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveSession } from '../hooks/useLiveSession';
import { useTurnActions } from '../hooks/useTurnActions';
import { detectSpeakerSideFromTranscript } from '../utils/bilingualAutoDetect';
import { triggerHapticCue, type HapticCue } from '../utils/haptics';
import {
  mergeStreamingText,
  type ConversationTurn,
  type SpeakerSide,
} from '../utils/interpreterState';
import { getLanguageByCode, type VoicePreset } from '../utils/languages';
import { deriveQuickMicWave } from '../utils/liveWaveState';
import { getDelayPresetMeta, type TranslationDelayPreset } from '../utils/speechTurnGate';
import { createTurn } from '../utils/turns';
import { QuickLanguageBar, QuickPairShortcuts } from './QuickLanguageBar';
import { QuickMicCaptions } from './QuickMicCaptions';
import { QuickMicOrb } from './QuickMicOrb';
import { VoiceStatusAnnouncer } from './SoundWaveVisualizer';

interface QuickMicViewProps {
  sourceLang: string;
  targetLang: string;
  voicePreset: VoicePreset;
  delayPreset: TranslationDelayPreset;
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
  onOpenInterpret: () => void;
  onOpenOfflinePacks: () => void;
  onAppendTurn: (turn: ConversationTurn) => void;
}

export function QuickMicView({
  sourceLang,
  targetLang,
  voicePreset,
  delayPreset,
  hapticsEnabled,
  offlineMode,
  deviceOnline,
  isAuthenticated,
  authReady,
  signingIn,
  recentTurns,
  onSignIn,
  onChangeSourceLang,
  onChangeTargetLang,
  onSwapLanguages,
  onOpenInterpret,
  onOpenOfflinePacks,
  onAppendTurn,
}: QuickMicViewProps) {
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
    voicePreset,
    preferOffline: isEffectiveOffline || !isAuthenticated,
    onError: live.setErrorMessage,
    onClearError: live.clearError,
    onHaptic: fireHaptic,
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
      onAppendTurn(
        createTurn({
          speaker: side,
          sourceLang: side === 'a' ? a : b,
          targetLang: side === 'a' ? b : a,
          sourceText: spoken || '(voice)',
          translatedText: translated,
        }),
      );
    }
    draftInputRef.current = '';
    draftOutputRef.current = '';
    setDraftInput('');
    setDraftOutput('');
  }, [onAppendTurn]);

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
    liveState: live.liveState,
    replayingTurnId: turnActions.playingTurnId,
    outputPlaying: live.outputPlaying,
    outputLevel: live.outputLevel,
    micLevel: live.micLevel,
    gateSnapshot: live.gateSnapshot,
    needsSignIn,
    isEffectiveOffline,
    langAName: langA.name,
    langBName: langB.name,
    delayShortLabel: delayMeta.shortLabel,
  });

  return (
    <section
      aria-label="Quick hands-free voice interpreter"
      className="min-h-[calc(100dvh-12.5rem)] flex flex-col items-center justify-between py-4 sm:py-6 gap-6"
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

      <div className="flex flex-col items-center justify-center gap-6 my-auto w-full">
        <div className="flex flex-col items-center gap-2.5 text-center max-w-md px-2 w-full">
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
            primaryStatusLabel={wave.primaryStatusLabel}
            langA={langA}
            langB={langB}
            onToggleMic={handleToggleMic}
            onSignIn={onSignIn}
          />

          {needsSignIn && (
            <p className="max-w-xs text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Live audio is translated by Google Gemini. Verba saves the text of your conversations
              to your account, not the audio. You can clear it at any time.
            </p>
          )}

          <QuickPairShortcuts
            langAName={langA.name}
            targetLang={targetLang}
            isActive={live.isActive}
            onSelectShortcut={handleQuickPairShortcut}
          />

          {live.isActive && (live.gateSnapshot.canCommitNow || live.outputPlaying) && (
            <div className="flex items-center justify-center gap-3 pt-1">
              {live.gateSnapshot.canCommitNow && !live.outputPlaying && (
                <button
                  type="button"
                  onClick={() => live.commitCurrentTurn()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Translate now</span>
                </button>
              )}
              {live.outputPlaying && (
                <button
                  type="button"
                  onClick={() => live.interruptPlayback()}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Stop voice
                </button>
              )}
            </div>
          )}

          {live.remainingMinutes !== null &&
            live.remainingMinutes > 0 &&
            live.remainingMinutes < 5 && (
              <p
                role="status"
                className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-xl px-3.5 py-2"
              >
                {live.remainingMinutes === 1
                  ? 'About 1 minute of live voice left today. Typed translation and offline packs stay available.'
                  : `About ${live.remainingMinutes} minutes of live voice left today. Typed translation and offline packs stay available.`}
              </p>
            )}

          {live.statusNotice && !live.errorMessage && (
            <p role="status" className="text-xs text-slate-600 dark:text-slate-400">
              {live.statusNotice}
            </p>
          )}

          {live.errorMessage && (
            <div
              role="alert"
              className="mt-1 text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 rounded-xl px-4 py-2.5 flex flex-col items-center gap-2"
            >
              <span>{live.errorMessage}</span>
              {isEffectiveOffline && (
                <button
                  type="button"
                  onClick={onOpenOfflinePacks}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#8f6814] dark:text-[#d9ac48] hover:underline"
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Open saved phrases</span>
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
        onOpenInterpret={onOpenInterpret}
        onOpenOfflinePacks={onOpenOfflinePacks}
      />
    </section>
  );
}
