import { enqueueOutbox, type OutboxKind } from './outbox';
import { deleteWithLww, writeWithLww } from './lww';
import { isOnline, isRetryableWriteError } from './network';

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
      action: 'upsert',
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
        action: 'upsert',
        payload,
        updatedAt,
      });
      return 'queued';
    }
    throw error;
  }
}

export async function deleteThrough(
  uid: string,
  kind: OutboxKind,
  docId: string,
  updatedAt: number,
): Promise<'written' | 'queued'> {
  const online = await isOnline();

  if (!online) {
    await enqueueOutbox({
      uid,
      kind,
      docId,
      action: 'delete',
      payload: { updatedAt },
      updatedAt,
    });
    return 'queued';
  }

  try {
    await deleteWithLww(uid, kind, docId, updatedAt);
    return 'written';
  } catch (error) {
    if (isRetryableWriteError(error)) {
      await enqueueOutbox({
        uid,
        kind,
        docId,
        action: 'delete',
        payload: { updatedAt },
        updatedAt,
      });
      return 'queued';
    }
    throw error;
  }
}
