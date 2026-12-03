import { doc, getDoc } from 'firebase/firestore';
import { localDateString, nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { lineTotalKobo } from '@/lib/money';
import { writeThrough } from '@/sync';
import type { Estimate, EstimateLine, Item, ReceiptLine } from '@/types/models';
import { pushPriceHistory, upsertItem } from './itemsRepo';
import { estimatePath } from './paths';

const EMPTY: Estimate = { lines: [], updatedAt: 0 };

export const ESTIMATE_RECEIPT_ID = 'estimate';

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

export type CommitEstimateResult = {
  receiptId: string;
  lineCount: number;
  totalKobo: number;
  sync: 'written' | 'queued';
};

// Estimate Save writes only to its own fixed receipt document. Basket receipts
// use auto IDs, so they are never touched here.
export async function commitEstimate(
  uid: string,
  lines: EstimateLine[],
  items: Item[],
): Promise<CommitEstimateResult> {
  const ts = nowMs();
  const today = localDateString(new Date(ts));
  let sync: 'written' | 'queued' = 'written';

  const estResult = await saveEstimate(uid, lines);
  if (estResult.sync === 'queued') {
    sync = 'queued';
  }

  const byId = new Map(items.map((item) => [item.id, item]));
  const receiptLines: ReceiptLine[] = lines.map((line) => {
    const item = byId.get(line.itemId);
    return {
      itemId: line.itemId,
      name: line.name,
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      unitPriceKobo: line.unitPriceKobo,
      qty: line.qty,
      unit: line.unit,
      lineTotalKobo: lineTotalKobo(line.unitPriceKobo, line.qty),
      isStaple: item?.isStaple ?? true,
    };
  });

  const totalKobo = receiptLines.reduce((sum, l) => sum + l.lineTotalKobo, 0);

  const rSync = await writeThrough(uid, 'receipts', ESTIMATE_RECEIPT_ID, {
    localDate: today,
    purchasedAt: ts,
    lines: receiptLines,
    grandTotalKobo: totalKobo,
    createdAt: ts,
    updatedAt: ts,
  });
  if (rSync === 'queued') {
    sync = 'queued';
  }

  for (const line of lines) {
    const item = byId.get(line.itemId);
    if (!item) {
      continue;
    }
    const iSync = await upsertItem(uid, {
      ...item,
      lastUnitPriceKobo: line.unitPriceKobo,
      lastQty: line.qty,
      lastUnit: line.unit || item.lastUnit,
      lastBoughtAt: ts,
      priceHistory: pushPriceHistory(item.priceHistory, {
        unitPriceKobo: line.unitPriceKobo,
        unit: line.unit || item.lastUnit || '',
        at: ts,
      }),
    });
    if (iSync === 'queued') {
      sync = 'queued';
    }
  }

  return {
    receiptId: ESTIMATE_RECEIPT_ID,
    lineCount: receiptLines.length,
    totalKobo,
    sync,
  };
}
