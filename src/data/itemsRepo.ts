import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { deleteThrough, writeThrough } from '@/sync';
import type { Item, PricePoint } from '@/types/models';
import { getEstimate, saveEstimate } from './estimateRepo';
import { mergeItemFields } from './itemMerge';
import { itemsPath } from './paths';
import { listReceipts, upsertReceipt } from './receiptsRepo';

const MAX_PRICE_HISTORY = 5;

function mapItem(id: string, data: Record<string, unknown>): Item {
  const history = Array.isArray(data.priceHistory)
    ? (data.priceHistory as PricePoint[])
    : [];

  return {
    id,
    name: String(data.name ?? ''),
    aliases: Array.isArray(data.aliases) ? (data.aliases as string[]) : [],
    categoryId: String(data.categoryId ?? ''),
    categoryName: String(data.categoryName ?? ''),
    isStaple: Boolean(data.isStaple),
    lastUnitPriceKobo:
      data.lastUnitPriceKobo == null ? null : Number(data.lastUnitPriceKobo),
    lastQty: data.lastQty == null ? null : Number(data.lastQty),
    lastUnit: (data.lastUnit as string | null | undefined) ?? null,
    lastBoughtAt: data.lastBoughtAt == null ? null : Number(data.lastBoughtAt),
    priceHistory: history.slice(0, MAX_PRICE_HISTORY),
    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function listItems(uid: string): Promise<Item[]> {
  const snap = await getDocs(collection(getFirebaseDb(), itemsPath(uid)));
  return snap.docs
    .map((d) => mapItem(d.id, d.data()))
    .sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
}

export async function getItem(uid: string, itemId: string): Promise<Item | null> {
  const snap = await getDoc(doc(getFirebaseDb(), itemsPath(uid), itemId));
  if (!snap.exists()) {
    return null;
  }
  return mapItem(snap.id, snap.data());
}

export async function createItem(
  uid: string,
  input: {
    name: string;
    categoryId: string;
    categoryName: string;
    isStaple?: boolean;
    aliases?: string[];
    lastUnitPriceKobo?: number | null;
    lastQty?: number | null;
    lastUnit?: string | null;
  },
): Promise<{ item: Item; sync: 'written' | 'queued' }> {
  const ts = nowMs();
  const ref = doc(collection(getFirebaseDb(), itemsPath(uid)));
  const item: Item = {
    id: ref.id,
    name: input.name.trim(),
    aliases: input.aliases ?? [],
    categoryId: input.categoryId,
    categoryName: input.categoryName,
    isStaple: input.isStaple ?? false,
    lastUnitPriceKobo: input.lastUnitPriceKobo ?? null,
    lastQty: input.lastQty ?? null,
    lastUnit: input.lastUnit ?? null,
    lastBoughtAt: null,
    priceHistory: [],
    createdAt: ts,
    updatedAt: ts,
  };
  const { id, ...rest } = item;
  const sync = await writeThrough(uid, 'items', id, rest);
  return { item, sync };
}

export async function upsertItem(
  uid: string,
  item: Item,
): Promise<'written' | 'queued'> {
  const { id, ...rest } = item;
  return writeThrough(uid, 'items', id, {
    ...rest,
    name: rest.name.trim(),
    aliases: rest.aliases.map((alias) => alias.trim()).filter(Boolean),
    priceHistory: rest.priceHistory.slice(0, MAX_PRICE_HISTORY),
    updatedAt: nowMs(),
  });
}

export async function deleteItem(
  uid: string,
  itemId: string,
): Promise<'written' | 'queued'> {
  return deleteThrough(uid, 'items', itemId, nowMs());
}

async function repointReceipts(
  uid: string,
  sourceId: string,
  survivorId: string,
): Promise<void> {
  const receipts = await listReceipts(uid);
  for (const receipt of receipts) {
    if (!receipt.lines.some((line) => line.itemId === sourceId)) {
      continue;
    }
    await upsertReceipt(uid, {
      ...receipt,
      lines: receipt.lines.map((line) =>
        line.itemId === sourceId ? { ...line, itemId: survivorId } : line,
      ),
    });
  }
}

async function repointEstimate(
  uid: string,
  sourceId: string,
  survivor: Item,
): Promise<void> {
  const estimate = await getEstimate(uid);
  if (!estimate.lines.some((line) => line.itemId === sourceId)) {
    return;
  }
  const survivorInEstimate = estimate.lines.some(
    (line) => line.itemId === survivor.id,
  );
  const lines = estimate.lines.flatMap((line) => {
    if (line.itemId !== sourceId) {
      return [line];
    }
    if (survivorInEstimate) {
      return [];
    }
    return [
      {
        ...line,
        itemId: survivor.id,
        name: survivor.name,
        categoryId: survivor.categoryId,
        categoryName: survivor.categoryName,
      },
    ];
  });
  await saveEstimate(uid, lines);
}

export async function mergeItems(
  uid: string,
  sourceId: string,
  survivorId: string,
): Promise<'written' | 'queued'> {
  if (sourceId === survivorId) {
    throw new Error('Cannot merge an item into itself');
  }
  const items = await listItems(uid);
  const source = items.find((item) => item.id === sourceId);
  const survivor = items.find((item) => item.id === survivorId);
  if (!source || !survivor) {
    throw new Error('Item not found');
  }

  const merged = mergeItemFields(survivor, source, nowMs());
  await upsertItem(uid, merged);
  await repointReceipts(uid, sourceId, survivor.id);
  await repointEstimate(uid, sourceId, merged);
  return deleteThrough(uid, 'items', sourceId, nowMs());
}

export function pushPriceHistory(
  history: PricePoint[],
  point: PricePoint,
): PricePoint[] {
  return [point, ...history].slice(0, MAX_PRICE_HISTORY);
}
