import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchUsageBalance, type UsageBalance } from '../lib/apiClient';

const FOCUS_REFRESH_COOLDOWN_MS = 15_000;

export interface UseUsageBalanceOptions {
  userId: string | null;
  isOnline: boolean;
  /** Increment or change when a live conversation turn completes to refresh remaining minutes. */
  activitySignal?: number;
}

/**
 * Loads the signed-in user's live-voice minute balance from GET /api/usage.
 * Fails silently to null when signed out, offline, or unreachable.
 */
export function useUsageBalance({ userId, isOnline, activitySignal = 0 }: UseUsageBalanceOptions) {
  const [balance, setBalance] = useState<UsageBalance | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const activeUserRef = useRef<string | null>(null);
  const lastFetchedAtRef = useRef(0);
  const prevActivityRef = useRef(activitySignal);

  const refresh = useCallback(async () => {
    if (!userId || !isOnline) return;
    const requestedFor = userId;
    setRefreshing(true);
    try {
      const next = await fetchUsageBalance();
      if (activeUserRef.current !== requestedFor) return;
      if (next) {
        setBalance(next);
        lastFetchedAtRef.current = Date.now();
      }
    } finally {
      if (activeUserRef.current === requestedFor) {
        setRefreshing(false);
      }
    }
  }, [isOnline, userId]);

  useEffect(() => {
    activeUserRef.current = userId;
    if (!userId) {
      setBalance(null);
      setRefreshing(false);
      lastFetchedAtRef.current = 0;
      return;
    }
    if (!isOnline) return;
    void refresh();
  }, [isOnline, refresh, userId]);

  useEffect(() => {
    if (activitySignal === prevActivityRef.current) return;
    prevActivityRef.current = activitySignal;
    if (!userId || !isOnline) return;
    const timer = window.setTimeout(() => {
      void refresh();
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [activitySignal, isOnline, refresh, userId]);

  useEffect(() => {
    if (!userId || !isOnline || typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedAtRef.current < FOCUS_REFRESH_COOLDOWN_MS) return;
      void refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isOnline, refresh, userId]);

  return { balance, refreshing, refresh };
}
