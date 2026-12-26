import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatTranscriptExport,
  type ConversationTurn,
} from '../utils/interpreterState';

const TURNS_STORAGE_KEY = 'verba_turns_history_v2';
const EPHEMERAL_STORAGE_KEY = 'verba_ephemeral_mode_v1';
const MAX_STORED_TURNS = 150;

function readInitialEphemeral(): boolean {
  try {
    return window.localStorage.getItem(EPHEMERAL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredTurns(ephemeral: boolean): ConversationTurn[] {
  if (ephemeral) return [];
  try {
    const raw = window.localStorage.getItem(TURNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ConversationTurn =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ConversationTurn).id === 'string' &&
        typeof (item as ConversationTurn).sourceText === 'string' &&
        typeof (item as ConversationTurn).translatedText === 'string',
    );
  } catch {
    return [];
  }
}

export function useTranscriptHistory() {
  const [ephemeralMode, setEphemeralMode] = useState<boolean>(() => readInitialEphemeral());
  const [turns, setTurns] = useState<ConversationTurn[]>(() =>
    readStoredTurns(readInitialEphemeral()),
  );
  const [undoSnapshot, setUndoSnapshot] = useState<ConversationTurn[] | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(EPHEMERAL_STORAGE_KEY, String(ephemeralMode));
      if (ephemeralMode) {
        window.localStorage.removeItem(TURNS_STORAGE_KEY);
      } else {
        const finalized = turns
          .filter((t) => !t.isLiveDraft)
          .slice(-MAX_STORED_TURNS);
        window.localStorage.setItem(TURNS_STORAGE_KEY, JSON.stringify(finalized));
      }
    } catch {
      // ignore quota/private-mode errors
    }
  }, [turns, ephemeralMode]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const toggleEphemeralMode = useCallback(() => {
    setEphemeralMode((prev) => {
      const next = !prev;
      if (next) {
        try {
          window.localStorage.removeItem(TURNS_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const clearTurnsWithUndo = useCallback(() => {
    setTurns((prev) => {
      if (prev.length === 0) return prev;
      setUndoSnapshot(prev);
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      undoTimerRef.current = window.setTimeout(() => {
        setUndoSnapshot(null);
        undoTimerRef.current = null;
      }, 6000);
      return [];
    });
  }, []);

  const undoClear = useCallback(() => {
    if (!undoSnapshot) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setTurns(undoSnapshot);
    setUndoSnapshot(null);
  }, [undoSnapshot]);

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoSnapshot(null);
  }, []);

  const exportTurns = useCallback(
    (sourceLang: string, targetLang: string, format: 'txt' | 'md' | 'json') => {
      const { content, mimeType, extension } = formatTranscriptExport(turns, format);
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `verba-${sourceLang}-${targetLang}.${extension}`;
      link.click();
      URL.revokeObjectURL(url);
    },
    [turns],
  );

  return {
    turns,
    setTurns,
    ephemeralMode,
    toggleEphemeralMode,
    canUndoClear: Boolean(undoSnapshot && undoSnapshot.length > 0),
    clearTurnsWithUndo,
    undoClear,
    dismissUndo,
    exportTurns,
  };
}
