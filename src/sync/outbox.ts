import AsyncStorage from '@react-native-async-storage/async-storage';

export type OutboxKind =
  | 'categories'
  | 'items'
  | 'receipts'
  | 'estimate'
  | 'duplicateDismissals';
export type OutboxAction = 'upsert' | 'delete';

export type OutboxEntry = {
  id: string;
  uid: string;
  kind: OutboxKind;
  docId: string;
  action: OutboxAction;
  payload: Record<string, unknown>;
  updatedAt: number;
  enqueuedAt: number;
};

const STORAGE_KEY = 'homerun.outbox.v1';

type Listener = (entries: OutboxEntry[]) => void;

const listeners = new Set<Listener>();

function notify(entries: OutboxEntry[]) {
  listeners.forEach((listener) => listener(entries));
}

export function subscribeOutbox(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadOutbox(): Promise<OutboxEntry[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as OutboxEntry[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((entry) => ({
      ...entry,
      action: entry.action ?? 'upsert',
    }));
  } catch {
    return [];
  }
}

async function saveOutbox(entries: OutboxEntry[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  notify(entries);
}

export async function enqueueOutbox(
  entry: Omit<OutboxEntry, 'id' | 'enqueuedAt' | 'action'> & {
    action?: OutboxAction;
    enqueuedAt?: number;
  },
): Promise<OutboxEntry> {
  const entries = await loadOutbox();
  const next: OutboxEntry = {
    ...entry,
    action: entry.action ?? 'upsert',
    id: `${entry.kind}:${entry.docId}:${entry.updatedAt}:${entry.action ?? 'upsert'}`,
    enqueuedAt: entry.enqueuedAt ?? Date.now(),
  };

  const withoutSameDoc = entries.filter(
    (e) =>
      !(e.uid === next.uid && e.kind === next.kind && e.docId === next.docId),
  );

  const newerOrEqualKept = [...withoutSameDoc, next].sort(
    (a, b) => a.enqueuedAt - b.enqueuedAt,
  );

  await saveOutbox(newerOrEqualKept);
  return next;
}

export async function replaceOutbox(entries: OutboxEntry[]): Promise<void> {
  await saveOutbox(entries);
}

export async function pendingCountForUser(uid: string): Promise<number> {
  const entries = await loadOutbox();
  return entries.filter((e) => e.uid === uid).length;
}
