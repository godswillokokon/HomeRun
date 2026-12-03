import { doc, getDoc } from 'firebase/firestore';
import { localDateString, nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { lineTotalKobo } from '@/lib/money';
import { writeThrough } from '@/sync';
import type { Estimate, EstimateLine, Item, ReceiptLine } from '@/types/models';
import { pushPriceHistory, upsertItem } from './itemsRepo';
import { estimatePath } from './paths';
import {
  createReceipt,
  findReceiptByLocalDate,
  upsertReceipt,
} from './receiptsRepo';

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

export type CommitEstimateResult = {
  receiptId: string;
  updatedExisting: boolean;
  lineCount: number;
  totalKobo: number;
  sync: 'written' | 'queued';
};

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
  const existing = await findReceiptByLocalDate(uid, today).catch(() => null);

  let receiptId: string;
  let updatedExisting = false;

  if (existing) {
    updatedExisting = true;
    receiptId = existing.id;
    const rSync = await upsertReceipt(uid, {
      ...existing,
      purchasedAt: ts,
      lines: receiptLines,
      grandTotalKobo: totalKobo,
    });
    if (rSync === 'queued') {
      sync = 'queued';
    }
  } else {
    const created = await createReceipt(uid, {
      lines: receiptLines,
      purchasedAt: ts,
      localDate: today,
    });
    receiptId = created.receipt.id;
    if (created.sync === 'queued') {
      sync = 'queued';
    }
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
    receiptId,
    updatedExisting,
    lineCount: receiptLines.length,
    totalKobo,
    sync,
  };
}
