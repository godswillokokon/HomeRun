import { nowMs } from '@/lib/dates';
import { lineTotalKobo } from '@/lib/money';
import type { BasketLineInput, Item, ReceiptLine } from '@/types/models';
import { normalizeItemName } from './itemMatch';
import { createItem, pushPriceHistory, upsertItem } from './itemsRepo';
import { createReceipt } from './receiptsRepo';

export type SaveBasketResult = {
  receiptId: string;
  lineCount: number;
  totalKobo: number;
  sync: 'written' | 'queued';
};

export async function saveBasket(
  uid: string,
  lines: BasketLineInput[],
  items: Item[],
): Promise<SaveBasketResult> {
  const purchasedAt = nowMs();
  let sync: 'written' | 'queued' = 'written';

  const byId = new Map(items.map((item) => [item.id, item]));
  const byName = new Map(
    items.map((item) => [normalizeItemName(item.name), item.id]),
  );
  const touched = new Map<string, Item>();
  const receiptLines: ReceiptLine[] = [];

  for (const line of lines) {
    let item: Item | undefined = line.itemId ? byId.get(line.itemId) : undefined;
    if (!item) {
      const matchId = byName.get(normalizeItemName(line.name));
      item = matchId ? byId.get(matchId) : undefined;
    }
    if (!item) {
      const created = await createItem(uid, {
        name: line.name,
        categoryId: line.categoryId,
        categoryName: line.categoryName,
        isStaple: line.isStaple,
      });
      if (created.sync === 'queued') {
        sync = 'queued';
      }
      item = created.item;
      byName.set(normalizeItemName(item.name), item.id);
    }

    const updated: Item = {
      ...item,
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      isStaple: line.isStaple,
      lastUnitPriceKobo: line.unitPriceKobo,
      lastQty: line.qty,
      lastUnit: line.unit,
      lastBoughtAt: purchasedAt,
      priceHistory: pushPriceHistory(item.priceHistory, {
        unitPriceKobo: line.unitPriceKobo,
        unit: line.unit,
        at: purchasedAt,
      }),
    };
    byId.set(updated.id, updated);
    touched.set(updated.id, updated);

    receiptLines.push({
      itemId: updated.id,
      name: line.name,
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      unitPriceKobo: line.unitPriceKobo,
      qty: line.qty,
      unit: line.unit,
      lineTotalKobo: lineTotalKobo(line.unitPriceKobo, line.qty),
      isStaple: line.isStaple,
    });
  }

  const { receipt, sync: receiptSync } = await createReceipt(uid, {
    lines: receiptLines,
    purchasedAt,
  });
  if (receiptSync === 'queued') {
    sync = 'queued';
  }

  for (const item of touched.values()) {
    if ((await upsertItem(uid, item)) === 'queued') {
      sync = 'queued';
    }
  }

  return {
    receiptId: receipt.id,
    lineCount: receiptLines.length,
    totalKobo: receipt.grandTotalKobo,
    sync,
  };
}
