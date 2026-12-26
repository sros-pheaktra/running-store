import { useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';

const DEFAULT_POLL_MS = 10_000;
const DEBOUNCE_MS = 350;

interface UseAdminRealtimeOptions {
  /** Unique channel name suffix for this admin section */
  channel: string;
  /** Postgres tables to subscribe to via Supabase Realtime postgres_changes */
  tables?: string[];
  /** Callback that performs a silent background refresh */
  onUpdate: () => void | Promise<void>;
  /** Fallback polling interval in ms (defaults to 10s; set 0 to disable) */
  pollIntervalMs?: number;
  /** Whether realtime updates are currently active */
  enabled?: boolean;
}

/**
 * Keeps an admin view updated in realtime via:
 * 1. Supabase Realtime `postgres_changes` subscriptions (debounced)
 * 2. Silent background polling while the tab is visible (covers auth.users and missing publication/RLS fallback)
 * 3. Immediate refresh when the browser window regains focus or becomes visible
 */
export function useAdminRealtime({
  channel,
  tables = [],
  onUpdate,
  pollIntervalMs = DEFAULT_POLL_MS,
  enabled = true,
}: UseAdminRealtimeOptions): void {
  const onUpdateRef = useRef(onUpdate);
  const tablesKey = tables.join(',');

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let debounceTimer: number | undefined;

    const triggerUpdate = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (!disposed && !(typeof document !== 'undefined' && document.hidden)) {
          void onUpdateRef.current();
        }
      }, DEBOUNCE_MS);
    };

    // 1. Supabase Realtime postgres_changes subscription
    const tableList = tablesKey ? tablesKey.split(',').filter(Boolean) : [];
    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

    if (tableList.length > 0) {
      realtimeChannel = supabase.channel(`admin-realtime-${channel}`);
      for (const table of tableList) {
        realtimeChannel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table },
          () => triggerUpdate()
        );
      }
      realtimeChannel.subscribe();
    }

    // 2. Silent polling fallback while tab is visible
    let pollTimer: number | undefined;
    if (pollIntervalMs > 0) {
      pollTimer = window.setInterval(() => {
        if (disposed || (typeof document !== 'undefined' && document.hidden)) return;
        void onUpdateRef.current();
      }, pollIntervalMs);
    }

    // 3. Immediate sync when returning to the tab/window
    const handleVisibilityOrFocus = () => {
      if (!disposed && !document.hidden) {
        void onUpdateRef.current();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      disposed = true;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
      }
    };
  }, [channel, tablesKey, pollIntervalMs, enabled]);
}
