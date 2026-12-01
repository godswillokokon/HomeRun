import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { deleteThrough, writeThrough } from '@/sync';
import type { Item, PricePoint } from '@/types/models';
import { itemsPath } from './paths';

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
    .sort((a, b) => a.name.localeCompare(b.name));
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

export type DeleteItemMode =
  | { mode: 'merge-into'; targetItemId: string }
  | { mode: 'keep-names' };

export async function deleteItem(
  uid: string,
  itemId: string,
  options: DeleteItemMode,
): Promise<'written' | 'queued'> {
  const items = await listItems(uid);
  const source = items.find((item) => item.id === itemId);
  if (!source) {
    return 'written';
  }

  if (options.mode === 'merge-into') {
    const target = items.find((item) => item.id === options.targetItemId);
    if (!target) {
      throw new Error('Target item not found');
    }
    if (target.id === source.id) {
      throw new Error('Cannot merge into the same item');
    }

    const aliasSet = new Set(
      [...target.aliases, source.name, ...source.aliases]
        .map((value) => value.trim())
        .filter(Boolean)
        .filter(
          (value) => value.toLowerCase() !== target.name.trim().toLowerCase(),
        ),
    );

    await upsertItem(uid, {
      ...target,
      aliases: Array.from(aliasSet),
      isStaple: target.isStaple || source.isStaple,
    });
  }

  return deleteThrough(uid, 'items', itemId, nowMs());
}

export function pushPriceHistory(
  history: PricePoint[],
  point: PricePoint,
): PricePoint[] {
  return [point, ...history].slice(0, MAX_PRICE_HISTORY);
}
