import type { User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { signInWithGoogle, signOutUser, subscribeToAuth } from '../lib/firebase';
import type { CloudUserPreferences, HistoryPageCursor } from '../lib/historyStore';
import { mergeTurns, type ConversationTurn } from '../utils/interpreterState';

const loadHistoryStore = () => import('../lib/historyStore');

/**
 * Google sign-in plus cloud sync of preferences and conversation turns.
 *
 * Preferences and history load independently, so one failing never hides the other, and
 * `savedIds` guarantees each finished turn is written once.
 */
export function useCloudAccount(options: {
  turns: ConversationTurn[];
  setTurns: Dispatch<SetStateAction<ConversationTurn[]>>;
  onPreferencesLoaded: (preferences: CloudUserPreferences) => void;
}) {
  const { turns, setTurns, onPreferencesLoaded } = options;
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const savedIds = useRef(new Set<string>());
  const pendingSaves = useRef(new Set<Promise<void>>());
  const historyCursorRef = useRef<HistoryPageCursor>(null);
  const uid = user?.uid;

  useEffect(() => {
    let current: string | null = null;
    const unsubscribe = subscribeToAuth((nextUser) => {
      const previous = current;
      current = nextUser?.uid ?? null;
      setUser(nextUser);
      setAuthReady(true);

      if (previous && previous !== current) {
        // Never carry one account's conversation into a guest session or another account.
        savedIds.current.clear();
        historyCursorRef.current = null;
        setHasMoreHistory(false);
        setTurns([]);
      }
      if (!nextUser) {
        historyCursorRef.current = null;
        setHasMoreHistory(false);
        return;
      }
      const loadingFor = nextUser.uid;
      void (async () => {
        const store = await loadHistoryStore();
        const [preferences, history] = await Promise.allSettled([
          store.loadUserPreferences(loadingFor),
          store.loadRecentTurnsPage(loadingFor, 40),
        ]);
        if (current !== loadingFor) return; // Signed out or switched account meanwhile.
        if (preferences.status === 'fulfilled' && preferences.value) {
          onPreferencesLoaded(preferences.value);
        }
        if (history.status === 'fulfilled') {
          const page = history.value;
          historyCursorRef.current = page.cursor;
          setHasMoreHistory(page.hasMore);
          for (const turn of page.turns) savedIds.current.add(turn.id);
          setTurns((onScreen) => mergeTurns(page.turns, onScreen));
        } else {
          setAccountError('Your saved history could not be loaded. New turns still work.');
        }
      })().catch(() => {
        setAccountError('Your saved history could not be loaded. New turns still work.');
      });
    });
    return () => {
      current = null;
      unsubscribe();
    };
  }, [setTurns, onPreferencesLoaded]);

  useEffect(() => {
    if (!uid) return;
    for (const turn of turns) {
      if (turn.isLiveDraft || savedIds.current.has(turn.id)) continue;
      if (!turn.sourceText.trim() || !turn.translatedText.trim()) continue;
      savedIds.current.add(turn.id);
      const save = loadHistoryStore()
        .then((store) => store.saveConversationTurn(uid, turn))
        .catch(() => {
          savedIds.current.delete(turn.id); // Retried when the next turn arrives.
        })
        .finally(() => pendingSaves.current.delete(save));
      pendingSaves.current.add(save);
    }
  }, [turns, uid]);

  const loadOlderTurns = useCallback(async () => {
    if (!uid || loadingOlder || !hasMoreHistory) return;
    setLoadingOlder(true);
    setAccountError(null);
    try {
      const store = await loadHistoryStore();
      const page = await store.loadRecentTurnsPage(uid, 40, historyCursorRef.current);
      historyCursorRef.current = page.cursor;
      setHasMoreHistory(page.hasMore);
      for (const turn of page.turns) savedIds.current.add(turn.id);
      setTurns((onScreen) => mergeTurns(page.turns, onScreen));
    } catch {
      setAccountError('Could not load earlier turns. Please try again.');
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMoreHistory, loadingOlder, setTurns, uid]);

  const signIn = useCallback(async () => {
    setSigningIn(true);
    setAccountError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : 'Google sign-in did not finish.');
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAccountError(null);
    try {
      await signOutUser();
    } catch {
      setAccountError('Could not sign out. Please try again.');
    }
  }, []);

  const savePreferences = useCallback(
    (preferences: CloudUserPreferences) => {
      if (!uid) return;
      loadHistoryStore()
        .then((store) => store.saveUserPreferences(uid, preferences))
        .catch(() => undefined); // Also kept in localStorage.
    },
    [uid],
  );

  /** Deletes cloud history first: the screen must not say "cleared" while copies remain. */
  const clearHistory = useCallback(async () => {
    setAccountError(null);
    if (uid) {
      try {
        await Promise.allSettled(pendingSaves.current);
        const store = await loadHistoryStore();
        await store.clearConversationHistory(uid);
      } catch {
        setAccountError('Your saved history was not deleted. Check your connection and try again.');
        return;
      }
    }
    historyCursorRef.current = null;
    setHasMoreHistory(false);
    setTurns([]);
  }, [uid, setTurns]);

  return {
    user,
    authReady,
    signingIn,
    accountError,
    hasMoreHistory,
    loadingOlder,
    dismissAccountError: useCallback(() => setAccountError(null), []),
    signIn,
    signOut,
    savePreferences,
    loadOlderTurns,
    clearHistory,
  };
}
