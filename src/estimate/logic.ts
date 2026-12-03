import {
  koboToNaira,
  lineTotalKobo,
  nairaToKobo,
  parsePositiveNumber,
} from '@/lib/money';
import type { Category, EstimateLine, Item } from '@/types/models';

export const STALE_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export type EstimateDraftLine = {
  key: string;
  itemId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  priceText: string;
  qtyText: string;
  unit: string;
  lastBoughtAt: number | null;
  createdAt: number;
  addedAt: number;
};

export type CategoryGroup = {
  categoryId: string;
  name: string;
  subLabel: string | null;
  subtotalKobo: number;
  lines: EstimateDraftLine[];
};

let sequence = 0;

export function draftFromItem(
  item: Item,
  addedAt = item.createdAt,
): EstimateDraftLine {
  sequence += 1;
  return {
    key: `est-${sequence}`,
    itemId: item.id,
    name: item.name,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    priceText:
      item.lastUnitPriceKobo != null
        ? String(koboToNaira(item.lastUnitPriceKobo))
        : '',
    qtyText: item.lastQty != null ? String(item.lastQty) : '1',
    unit: item.lastUnit ?? '',
    lastBoughtAt: item.lastBoughtAt,
    createdAt: item.createdAt,
    addedAt,
  };
}

export function defaultEstimate(items: Item[]): EstimateDraftLine[] {
  return items
    .filter((item) => item.isStaple)
    .map((item) => draftFromItem(item));
}

/** Keeps edits for items still in the list, adds new staples, drops deleted items. */
export function mergeEstimate(
  current: EstimateDraftLine[],
  items: Item[],
  excludedIds: Set<string>,
): EstimateDraftLine[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const kept: EstimateDraftLine[] = [];
  const keptIds = new Set<string>();

  for (const line of current) {
    const item = byId.get(line.itemId);
    if (!item) {
      continue;
    }
    keptIds.add(line.itemId);
    kept.push({
      ...line,
      name: item.name,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      lastBoughtAt: item.lastBoughtAt,
      createdAt: item.createdAt,
    });
  }

  const added = items
    .filter(
      (item) =>
        item.isStaple && !keptIds.has(item.id) && !excludedIds.has(item.id),
    )
    .map((item) => draftFromItem(item));

  return [...kept, ...added];
}

export function lineTotalForDraft(line: EstimateDraftLine): number | null {
  const price = parsePositiveNumber(line.priceText);
  const qty = parsePositiveNumber(line.qtyText);
  if (price == null || qty == null) {
    return null;
  }
  return lineTotalKobo(nairaToKobo(price), qty);
}

export function daysSince(timestamp: number | null, now: number): number | null {
  if (timestamp == null) {
    return null;
  }
  return Math.floor((now - timestamp) / DAY_MS);
}

export function isStale(timestamp: number | null, now: number): boolean {
  const days = daysSince(timestamp, now);
  return days == null || days >= STALE_DAYS;
}

export function groupByCategory(
  lines: EstimateDraftLine[],
  categories: Category[],
): CategoryGroup[] {
  const byId = new Map<string, CategoryGroup>();
  const byName = new Map<string, CategoryGroup>();
  const ordered: CategoryGroup[] = [];

  for (const category of categories) {
    const nameKey = category.name.trim().toLowerCase();
    const existing = byName.get(nameKey);
    if (existing) {
      byId.set(category.id, existing);
      continue;
    }
    const group: CategoryGroup = {
      categoryId: category.id,
      name: category.name,
      subLabel: category.subLabel,
      subtotalKobo: 0,
      lines: [],
    };
    byId.set(category.id, group);
    byName.set(nameKey, group);
    ordered.push(group);
  }

  for (const line of lines) {
    const nameKey = line.categoryName.trim().toLowerCase();
    let group = byId.get(line.categoryId) ?? byName.get(nameKey);
    if (!group) {
      group = {
        categoryId: line.categoryId || nameKey,
        name: line.categoryName || 'Other',
        subLabel: null,
        subtotalKobo: 0,
        lines: [],
      };
      if (line.categoryId) {
        byId.set(line.categoryId, group);
      }
      byName.set(nameKey, group);
      ordered.push(group);
    }
    group.lines.push(line);
    group.subtotalKobo += lineTotalForDraft(line) ?? 0;
  }

  return ordered
    .filter((group) => group.lines.length > 0)
    .map((group) => ({
      ...group,
      lines: [...group.lines].sort(
        (a, b) => b.addedAt - a.addedAt || a.name.localeCompare(b.name),
      ),
    }))
    .sort(
      (a, b) =>
        (b.lines[0]?.addedAt ?? 0) - (a.lines[0]?.addedAt ?? 0) ||
        a.name.localeCompare(b.name),
    );
}

export function grandTotalKobo(lines: EstimateDraftLine[]): number {
  return lines.reduce((sum, line) => sum + (lineTotalForDraft(line) ?? 0), 0);
}

export function draftsFromStoredEstimate(
  stored: EstimateLine[],
  items: Item[],
): EstimateDraftLine[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const result: EstimateDraftLine[] = [];
  for (const line of stored) {
    if (!line.included) {
      continue;
    }
    const item = byId.get(line.itemId);
    if (!item) {
      continue;
    }
    sequence += 1;
    result.push({
      key: `est-${sequence}`,
      itemId: item.id,
      name: item.name,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      priceText: String(koboToNaira(line.unitPriceKobo)),
      qtyText: String(line.qty),
      unit: line.unit || item.lastUnit || '',
      lastBoughtAt: item.lastBoughtAt,
      createdAt: item.createdAt,
      addedAt: item.createdAt,
    });
  }
  return result;
}

export function toEstimateLines(
  lines: EstimateDraftLine[],
): { ok: true; lines: EstimateLine[] } | { ok: false; error: string } {
  if (lines.length === 0) {
    return { ok: false, error: 'Add at least one item before saving.' };
  }
  const out: EstimateLine[] = [];
  for (const line of lines) {
    const price = parsePositiveNumber(line.priceText);
    const qty = parsePositiveNumber(line.qtyText);
    if (price == null || qty == null) {
      return {
        ok: false,
        error: `Enter a valid price and qty for ${line.name}.`,
      };
    }
    out.push({
      itemId: line.itemId,
      name: line.name,
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      unitPriceKobo: nairaToKobo(price),
      qty,
      unit: line.unit.trim(),
      included: true,
    });
  }
  return { ok: true, lines: out };
}
