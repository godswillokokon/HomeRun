import { doc, getDoc } from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { writeThrough } from '@/sync';
import type { Estimate, EstimateLine } from '@/types/models';
import { estimatePath } from './paths';

const EMPTY: Estimate = { lines: [], updatedAt: 0 };

function mapEstimate(data: Record<string, unknown> | undefined): Estimate {
  if (!data) {
    return EMPTY;
  }
  return {
    lines: Array.isArray(data.lines) ? (data.lines as EstimateLine[]) : [],
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function getEstimate(uid: string): Promise<Estimate> {
  const snap = await getDoc(doc(getFirebaseDb(), estimatePath(uid)));
  if (!snap.exists()) {
    return EMPTY;
  }
  return mapEstimate(snap.data());
}

export async function saveEstimate(
  uid: string,
  lines: EstimateLine[],
): Promise<{ estimate: Estimate; sync: 'written' | 'queued' }> {
  const estimate: Estimate = {
    lines,
    updatedAt: nowMs(),
  };
  const sync = await writeThrough(uid, 'estimate', 'estimate', { ...estimate });
  return { estimate, sync };
}
