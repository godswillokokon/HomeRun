import { collection, getDocs } from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { writeThrough } from '@/sync';
import { dismissalsPath } from './paths';
import { pairKey } from './itemMatch';

export async function listDuplicateDismissals(uid: string): Promise<Set<string>> {
  const snap = await getDocs(collection(getFirebaseDb(), dismissalsPath(uid)));
  return new Set(snap.docs.map((d) => d.id));
}

export async function dismissDuplicatePair(
  uid: string,
  firstId: string,
  secondId: string,
): Promise<'written' | 'queued'> {
  const ts = nowMs();
  return writeThrough(uid, 'duplicateDismissals', pairKey(firstId, secondId), {
    firstId,
    secondId,
    updatedAt: ts,
  });
}
