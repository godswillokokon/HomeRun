import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import { deleteThrough, writeThrough } from '@/sync';
import type { Category } from '@/types/models';
import { getEstimate, saveEstimate } from './estimateRepo';
import { listItems, upsertItem } from './itemsRepo';
import { categoriesPath } from './paths';
import { listReceipts, upsertReceipt } from './receiptsRepo';

const SEED_NAMES = [
  'Groceries',
  'Utilities',
  'Transport',
  'Subscriptions',
  'Household',
  'Other',
] as const;

function mapCategory(id: string, data: Record<string, unknown>): Category {
  return {
    id,
    name: String(data.name ?? ''),
    subLabel: (data.subLabel as string | null | undefined) ?? null,
    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function listCategories(uid: string): Promise<Category[]> {
  const snap = await getDocs(collection(getFirebaseDb(), categoriesPath(uid)));
  return snap.docs
    .map((d) => mapCategory(d.id, d.data()))
    .sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
}

export async function createCategory(
  uid: string,
  input: { name: string; subLabel?: string | null },
): Promise<{ category: Category; sync: 'written' | 'queued' }> {
  const ts = nowMs();
  const ref = doc(collection(getFirebaseDb(), categoriesPath(uid)));
  const category: Category = {
    id: ref.id,
    name: input.name.trim(),
    subLabel: input.subLabel?.trim() ? input.subLabel.trim() : null,
    createdAt: ts,
    updatedAt: ts,
  };
  const { id, ...rest } = category;
  const sync = await writeThrough(uid, 'categories', id, rest);
  return { category, sync };
}

export async function upsertCategory(
  uid: string,
  category: Category,
): Promise<'written' | 'queued'> {
  const { id, ...rest } = category;
  return writeThrough(uid, 'categories', id, {
    ...rest,
    name: rest.name.trim(),
    subLabel: rest.subLabel?.trim() ? rest.subLabel.trim() : null,
    updatedAt: nowMs(),
  });
}

export type DeleteCategoryMode =
  | { mode: 'reassign'; targetCategoryId: string }
  | { mode: 'keep-names' };

export async function deleteCategory(
  uid: string,
  categoryId: string,
  options: DeleteCategoryMode,
): Promise<'written' | 'queued'> {
  const categories = await listCategories(uid);
  const target = categories.find((c) => c.id === categoryId);
  if (!target) {
    return 'written';
  }

  const items = await listItems(uid);
  const linked = items.filter((item) => item.categoryId === categoryId);

  if (options.mode === 'reassign') {
    const destination = categories.find((c) => c.id === options.targetCategoryId);
    if (!destination) {
      throw new Error('Target category not found');
    }
    if (destination.id === categoryId) {
      throw new Error('Cannot reassign to the same category');
    }

    for (const item of linked) {
      await upsertItem(uid, {
        ...item,
        categoryId: destination.id,
        categoryName: destination.name,
      });
    }
  }

  return deleteThrough(uid, 'categories', categoryId, nowMs());
}

export async function ensureSeedCategories(uid: string): Promise<Category[]> {
  const existing = await listCategories(uid);
  if (existing.length > 0) {
    return existing;
  }

  const db = getFirebaseDb();
  const batch = writeBatch(db);
  const created: Category[] = [];
  const ts = nowMs();

  for (const name of SEED_NAMES) {
    const id = `seed-${name.toLowerCase()}`;
    const ref = doc(db, categoriesPath(uid), id);
    const category: Category = {
      id,
      name,
      subLabel: null,
      createdAt: ts,
      updatedAt: ts,
    };
    const { id: _id, ...rest } = category;
    batch.set(ref, rest);
    created.push(category);
  }

  await batch.commit();
  return created;
}

export async function mergeCategories(
  uid: string,
  sourceId: string,
  survivorId: string,
): Promise<'written' | 'queued'> {
  if (sourceId === survivorId) {
    throw new Error('Cannot merge a category into itself');
  }
  const categories = await listCategories(uid);
  const source = categories.find((c) => c.id === sourceId);
  const survivor = categories.find((c) => c.id === survivorId);
  if (!source || !survivor) {
    throw new Error('Category not found');
  }

  const retag = <T extends { categoryId: string | null; categoryName: string | null }>(
    entry: T,
  ): T =>
    entry.categoryId === sourceId
      ? { ...entry, categoryId: survivor.id, categoryName: survivor.name }
      : entry;

  const items = await listItems(uid);
  for (const item of items.filter((entry) => entry.categoryId === sourceId)) {
    await upsertItem(uid, retag(item));
  }

  const receipts = await listReceipts(uid);
  for (const receipt of receipts) {
    if (!receipt.lines.some((line) => line.categoryId === sourceId)) {
      continue;
    }
    await upsertReceipt(uid, {
      ...receipt,
      lines: receipt.lines.map((line) => retag(line)),
    });
  }

  const estimate = await getEstimate(uid);
  if (estimate.lines.some((line) => line.categoryId === sourceId)) {
    await saveEstimate(uid, estimate.lines.map((line) => retag(line)));
  }

  return deleteThrough(uid, 'categories', sourceId, nowMs());
}
