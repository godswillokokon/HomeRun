import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import {
  categoriesPath,
  dismissalsPath,
  estimatePath,
  itemsPath,
  receiptsPath,
} from '@/data/paths';
import { getFirebaseDb } from '@/lib/firebase';
import { withTimeout } from '@/lib/timeout';
import type { OutboxKind } from './outbox';

const OP_TIMEOUT_MS = 6000;

function resolveRef(uid: string, kind: OutboxKind, docId: string) {
  const db = getFirebaseDb();
  switch (kind) {
    case 'estimate':
      return doc(db, estimatePath(uid));
    case 'categories':
      return doc(db, categoriesPath(uid), docId);
    case 'items':
      return doc(db, itemsPath(uid), docId);
    case 'receipts':
      return doc(db, receiptsPath(uid), docId);
    case 'duplicateDismissals':
      return doc(db, dismissalsPath(uid), docId);
  }
}

export async function writeWithLww(
  uid: string,
  kind: OutboxKind,
  docId: string,
  payload: Record<string, unknown>,
): Promise<'applied' | 'skipped'> {
  const updatedAt = Number(payload.updatedAt ?? 0);
  const ref = resolveRef(uid, kind, docId);
  const snap = await withTimeout(getDoc(ref), OP_TIMEOUT_MS, 'Firestore get');

  if (snap.exists()) {
    const remoteUpdatedAt = Number(snap.data().updatedAt ?? 0);
    if (remoteUpdatedAt > updatedAt) {
      return 'skipped';
    }
  }

  await withTimeout(
    setDoc(ref, payload, { merge: true }),
    OP_TIMEOUT_MS,
    'Firestore set',
  );
  return 'applied';
}

export async function deleteWithLww(
  uid: string,
  kind: OutboxKind,
  docId: string,
  updatedAt: number,
): Promise<'applied' | 'skipped'> {
  const ref = resolveRef(uid, kind, docId);
  const snap = await withTimeout(getDoc(ref), OP_TIMEOUT_MS, 'Firestore get');

  if (!snap.exists()) {
    return 'applied';
  }

  const remoteUpdatedAt = Number(snap.data().updatedAt ?? 0);
  if (remoteUpdatedAt > updatedAt) {
    return 'skipped';
  }

  await withTimeout(deleteDoc(ref), OP_TIMEOUT_MS, 'Firestore delete');
  return 'applied';
}
