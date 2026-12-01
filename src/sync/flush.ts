import { loadOutbox, replaceOutbox, type OutboxEntry } from './outbox';
import { isOnline, isRetryableWriteError } from './network';
import { writeWithLww } from './lww';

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

  for (const entry of mine) {
    try {
      const result = await writeWithLww(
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
        kept.push(entry);
        kept.push(...mine.slice(mine.indexOf(entry) + 1));
        break;
      }
      throw error;
    }
  }

  await replaceOutbox([...others, ...kept]);
  return { applied, skipped, remaining: kept.length };
}
