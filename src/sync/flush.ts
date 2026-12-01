import { deleteWithLww, writeWithLww } from './lww';
import { isOnline, isRetryableWriteError } from './network';
import { loadOutbox, replaceOutbox, type OutboxEntry } from './outbox';

export async function flushOutbox(uid: string): Promise<{
  applied: number;
  skipped: number;
  remaining: number;
}> {
  const online = await isOnline();
  if (!online) {
    const entries = await loadOutbox();
    return {
      applied: 0,
      skipped: 0,
      remaining: entries.filter((e) => e.uid === uid).length,
    };
  }

  const entries = await loadOutbox();
  const mine = entries.filter((e) => e.uid === uid);
  const others = entries.filter((e) => e.uid !== uid);
  const kept: OutboxEntry[] = [];
  let applied = 0;
  let skipped = 0;

  for (let i = 0; i < mine.length; i += 1) {
    const entry = mine[i];
    try {
      const result =
        entry.action === 'delete'
          ? await deleteWithLww(
              entry.uid,
              entry.kind,
              entry.docId,
              entry.updatedAt,
            )
          : await writeWithLww(
              entry.uid,
              entry.kind,
              entry.docId,
              entry.payload,
            );

      if (result === 'applied') {
        applied += 1;
      } else {
        skipped += 1;
      }
    } catch (error) {
      if (isRetryableWriteError(error) || !(await isOnline())) {
        kept.push(...mine.slice(i));
        break;
      }
      throw error;
    }
  }

  await replaceOutbox([...others, ...kept]);
  return { applied, skipped, remaining: kept.length };
}
