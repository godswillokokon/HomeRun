import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { loadOutbox, replaceOutbox } from '@/sync/outbox';
import { ensureSeedCategories } from './categoriesRepo';
import {
  categoriesPath,
  dismissalsPath,
  estimatePath,
  itemsPath,
  receiptsPath,
} from './paths';

const BATCH_LIMIT = 400;

async function deleteRefs(refs: DocumentReference[]): Promise<void> {
  const db = getFirebaseDb();
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + BATCH_LIMIT)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function purgeUserData(uid: string): Promise<void> {
  const entries = await loadOutbox();
  await replaceOutbox(entries.filter((entry) => entry.uid !== uid));

  const db = getFirebaseDb();
  const collectionPaths = [
    itemsPath(uid),
    receiptsPath(uid),
    dismissalsPath(uid),
    categoriesPath(uid),
  ];

  const snaps = await Promise.all(
    collectionPaths.map((path) => getDocs(collection(db, path))),
  );
  const refs = snaps.flatMap((snap) => snap.docs.map((d) => d.ref));
  await deleteRefs(refs);

  await deleteDoc(doc(db, estimatePath(uid))).catch(() => undefined);
  await ensureSeedCategories(uid);
}
