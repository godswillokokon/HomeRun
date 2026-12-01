import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { localDateString, nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { writeThrough } from '@/sync';
import type { Receipt, ReceiptLine } from '@/types/models';
import { receiptsPath } from './paths';

function mapReceipt(id: string, data: Record<string, unknown>): Receipt {
  return {
    id,
    localDate: String(data.localDate ?? ''),
    purchasedAt: Number(data.purchasedAt ?? 0),
    lines: Array.isArray(data.lines) ? (data.lines as ReceiptLine[]) : [],
    grandTotalKobo: Number(data.grandTotalKobo ?? 0),
    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function listReceipts(uid: string): Promise<Receipt[]> {
  const snap = await getDocs(collection(getFirebaseDb(), receiptsPath(uid)));
  return snap.docs
    .map((d) => mapReceipt(d.id, d.data()))
    .sort((a, b) => b.purchasedAt - a.purchasedAt);
}

export async function getReceipt(
  uid: string,
  receiptId: string,
): Promise<Receipt | null> {
  const snap = await getDoc(doc(getFirebaseDb(), receiptsPath(uid), receiptId));
  if (!snap.exists()) {
    return null;
  }
  return mapReceipt(snap.id, snap.data());
}

export async function findReceiptByLocalDate(
  uid: string,
  localDate: string,
): Promise<Receipt | null> {
  const q = query(
    collection(getFirebaseDb(), receiptsPath(uid)),
    where('localDate', '==', localDate),
  );
  const snap = await getDocs(q);
  if (snap.empty) {
    return null;
  }
  const d = snap.docs[0];
  return mapReceipt(d.id, d.data());
}

export async function createReceipt(
  uid: string,
  input: {
    lines: ReceiptLine[];
    purchasedAt?: number;
    localDate?: string;
  },
): Promise<{ receipt: Receipt; sync: 'written' | 'queued' }> {
  const ts = nowMs();
  const purchasedAt = input.purchasedAt ?? ts;
  const localDate = input.localDate ?? localDateString(new Date(purchasedAt));
  const grandTotalKobo = input.lines.reduce(
    (sum, line) => sum + line.lineTotalKobo,
    0,
  );
  const ref = doc(collection(getFirebaseDb(), receiptsPath(uid)));
  const receipt: Receipt = {
    id: ref.id,
    localDate,
    purchasedAt,
    lines: input.lines,
    grandTotalKobo,
    createdAt: ts,
    updatedAt: ts,
  };
  const { id, ...rest } = receipt;
  const sync = await writeThrough(uid, 'receipts', id, rest);
  return { receipt, sync };
}

export async function upsertReceipt(
  uid: string,
  receipt: Receipt,
): Promise<'written' | 'queued'> {
  const { id, ...rest } = receipt;
  return writeThrough(uid, 'receipts', id, {
    ...rest,
    grandTotalKobo: rest.lines.reduce((sum, line) => sum + line.lineTotalKobo, 0),
    updatedAt: nowMs(),
  });
}
