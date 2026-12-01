import {
  collection,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { nowMs } from '@/lib/dates';
import { getFirebaseDb } from '@/lib/firebase';
import type { Category } from '@/types/models';
import { categoriesPath } from './paths';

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
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function upsertCategory(
  uid: string,
  category: Category,
): Promise<void> {
  const ref = doc(getFirebaseDb(), categoriesPath(uid), category.id);
  const { id, ...rest } = category;
  await setDoc(ref, { ...rest, updatedAt: nowMs() }, { merge: true });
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
    const ref = doc(collection(db, categoriesPath(uid)));
    const category: Category = {
      id: ref.id,
      name,
      subLabel: null,
      createdAt: ts,
      updatedAt: ts,
    };
    const { id, ...rest } = category;
    batch.set(ref, rest);
    created.push(category);
  }

  await batch.commit();
  return created;
}
