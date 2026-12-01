import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { withTimeout } from '@/lib/timeout';
import { flushOutbox } from './flush';
import {
  loadOutbox,
  subscribeOutbox,
  type OutboxEntry,
} from './outbox';
import { isOnline, subscribeOnline } from './network';

type SyncContextValue = {
  online: boolean;
  pendingCount: number;
  flushing: boolean;
  flush: () => Promise<void>;
  refresh: () => Promise<void>;
};

const SyncContext = createContext<SyncContextValue | null>(null);
const FLUSH_TIMEOUT_MS = 8000;

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [flushing, setFlushing] = useState(false);
  const flushingRef = useRef(false);
  const uidRef = useRef(user?.uid);

  uidRef.current = user?.uid;

  const refreshPending = useCallback(async (uid: string | undefined) => {
    const entries = await loadOutbox();
    setPendingCount(
      uid ? entries.filter((entry) => entry.uid === uid).length : 0,
    );
  }, []);

  const flush = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid || flushingRef.current) {
      return;
    }

    flushingRef.current = true;
    setFlushing(true);
    try {
      await withTimeout(flushOutbox(uid), FLUSH_TIMEOUT_MS, 'Outbox flush');
      await refreshPending(uid);
    } catch {
      await refreshPending(uid);
    } finally {
      flushingRef.current = false;
      setFlushing(false);
    }
  }, [refreshPending]);

  const refresh = useCallback(async () => {
    await flush();
  }, [flush]);

  useEffect(() => {
    isOnline().then(setOnline);
    return subscribeOnline(setOnline);
  }, []);

  useEffect(() => {
    const onOutbox = (entries: OutboxEntry[]) => {
      setPendingCount(
        user?.uid
          ? entries.filter((entry) => entry.uid === user.uid).length
          : 0,
      );
    };
    const unsubscribe = subscribeOutbox(onOutbox);
    refreshPending(user?.uid);
    return unsubscribe;
  }, [user?.uid, refreshPending]);

  useEffect(() => {
    if (online && user?.uid) {
      void flush();
    }
  }, [online, user?.uid, flush]);

  useEffect(() => {
    const onAppState = (state: AppStateStatus) => {
      if (state === 'active' && user?.uid) {
        void flush();
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => sub.remove();
  }, [user?.uid, flush]);

  const value = useMemo(
    () => ({
      online,
      pendingCount,
      flushing,
      flush,
      refresh,
    }),
    [online, pendingCount, flushing, flush, refresh],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync must be used within SyncProvider');
  }
  return ctx;
}
