import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { KhqrPaymentSession } from '../types';
import {
  checkoutResponseToKhqrSession,
  getStoredGuestPendingTranId,
  setStoredGuestPendingTranId,
} from '../lib/pendingPayment';

export interface UsePendingPaymentResult {
  pending: KhqrPaymentSession | null;
  loading: boolean;
  remainingSeconds: number;
  refresh: () => Promise<void>;
  setPendingSession: (session: KhqrPaymentSession | null) => void;
  clearPendingLocal: () => void;
  cancelPending: () => Promise<void>;
}

export function usePendingPayment(): UsePendingPaymentResult {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id || null;
  const [pending, setPending] = useState<KhqrPaymentSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const requestIdRef = useRef(0);

  const refresh = useCallback(async () => {
    if (authLoading) return;

    const requestId = ++requestIdRef.current;
    const guestTranId = userId ? null : getStoredGuestPendingTranId();
    if (!userId && !guestTranId) {
      setPending(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const data = await api.getPendingPayment(guestTranId);
      if (requestId !== requestIdRef.current) return;

      const session = data ? checkoutResponseToKhqrSession(data) : null;
      if (session && session.expiresAt > Date.now()) {
        setPending(session);
        if (!userId) setStoredGuestPendingTranId(session.tranId);
      } else {
        setPending(null);
        if (!userId) setStoredGuestPendingTranId(null);
      }
    } catch {
      // A background pending-order refresh should never block shopping.
      if (requestId === requestIdRef.current && !userId) {
        setPending(null);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [authLoading, userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!pending) {
      setRemainingSeconds(0);
      return;
    }

    const updateRemaining = () => {
      const seconds = Math.max(
        0,
        Math.ceil((pending.expiresAt - Date.now()) / 1000)
      );
      setRemainingSeconds(seconds);
      if (seconds <= 0) {
        setPending((current) => (current?.tranId === pending.tranId ? null : current));
        if (!userId) setStoredGuestPendingTranId(null);
      }
    };

    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [pending, userId]);

  const setPendingSession = useCallback(
    (session: KhqrPaymentSession | null) => {
      requestIdRef.current += 1;
      setPending(session);
      if (userId) {
        setStoredGuestPendingTranId(null);
      } else {
        setStoredGuestPendingTranId(session?.tranId || null);
      }
      if (session) {
        setRemainingSeconds(
          Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
        );
      }
    },
    [userId]
  );

  const clearPendingLocal = useCallback(() => {
    requestIdRef.current += 1;
    setPending(null);
    setRemainingSeconds(0);
    setStoredGuestPendingTranId(null);
  }, []);

  const cancelPending = useCallback(async () => {
    if (!pending) return;
    await api.cancelPendingPayment(pending.tranId);
    clearPendingLocal();
  }, [pending, clearPendingLocal]);

  return {
    pending,
    loading,
    remainingSeconds,
    refresh,
    setPendingSession,
    clearPendingLocal,
    cancelPending,
  };
}
