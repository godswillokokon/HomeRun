import { enqueueOutbox, type OutboxKind } from './outbox';
import { isOnline, isRetryableWriteError } from './network';
import { writeWithLww } from './lww';

export async function writeThrough(
  uid: string,
  kind: OutboxKind,
  docId: string,
  payload: Record<string, unknown>,
): Promise<'written' | 'queued'> {
  const updatedAt = Number(payload.updatedAt ?? 0);
  const online = await isOnline();

  if (!online) {
    await enqueueOutbox({
      uid,
      kind,
      docId,
      payload,
      updatedAt,
    });
    return 'queued';
  }

  try {
    await writeWithLww(uid, kind, docId, payload);
    return 'written';
  } catch (error) {
    if (isRetryableWriteError(error)) {
      await enqueueOutbox({
        uid,
        kind,
        docId,
        payload,
        updatedAt,
      });
      return 'queued';
    }
    throw error;
  }
}
