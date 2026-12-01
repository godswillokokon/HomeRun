import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import {
  categoriesPath,
  estimatePath,
  itemsPath,
  receiptsPath,
} from '@/data/paths';
import { getFirebaseDb } from '@/lib/firebase';
import type { OutboxKind } from './outbox';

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
  const snap = await getDoc(ref);

  if (snap.exists()) {
    const remoteUpdatedAt = Number(snap.data().updatedAt ?? 0);
    if (remoteUpdatedAt > updatedAt) {
      return 'skipped';
    }
  }

  await setDoc(ref, payload, { merge: true });
  return 'applied';
}

export async function deleteWithLww(
  uid: string,
  kind: OutboxKind,
  docId: string,
  updatedAt: number,
): Promise<'applied' | 'skipped'> {
  const ref = resolveRef(uid, kind, docId);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    return 'applied';
  }

  const remoteUpdatedAt = Number(snap.data().updatedAt ?? 0);
  if (remoteUpdatedAt > updatedAt) {
    return 'skipped';
  }

  await deleteDoc(ref);
  return 'applied';
}
