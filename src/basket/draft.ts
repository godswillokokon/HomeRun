import { lineTotalKobo, nairaToKobo } from '@/lib/money';
import type { BasketLineInput, Category, Item } from '@/types/models';

export type DraftLine = {
  key: string;
  name: string;
  itemId: string | null;
  categoryId: string;
  unitPriceText: string;
  qtyText: string;
  unit: string;
  isStaple: boolean;
};

export type ParseResult =
  | { ok: true; value: BasketLineInput }
  | { ok: false; error: string };

const COMMON_UNITS = [
  'kg',
  'g',
  'liters',
  'L',
  'ml',
  'pcs',
  'pack',
  'bag',
  'bottle',
  'tin',
  'carton',
  'sachet',
  'bundle',
  'loaf',
];

let sequence = 0;

export function newDraftLine(categoryId: string): DraftLine {
  sequence += 1;
  return {
    key: `line-${sequence}`,
    name: '',
    itemId: null,
    categoryId,
    unitPriceText: '',
    qtyText: '',
    unit: '',
    isStaple: false,
  };
}

function parsePositive(text: string): number | null {
  const cleaned = text.replace(/[,₦\s]/g, '');
  if (!cleaned) {
    return null;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function fail(error: string): ParseResult {
  return { ok: false, error };
}

export function parseLine(line: DraftLine, categories: Category[]): ParseResult {
  const name = line.name.trim();
  if (!name) {
    return fail('Add an item name');
  }
  const category = categories.find((entry) => entry.id === line.categoryId);
  if (!category) {
    return fail('Pick a category');
  }
  const price = parsePositive(line.unitPriceText);
  if (price == null) {
    return fail('Enter a unit price');
  }
  const qty = parsePositive(line.qtyText);
  if (qty == null) {
    return fail('Enter a quantity');
  }
  const unit = line.unit.trim();
  if (!unit) {
    return fail('Add a unit');
  }
  return {
    ok: true,
    value: {
      name,
      itemId: line.itemId,
      categoryId: category.id,
      categoryName: category.name,
      unitPriceKobo: nairaToKobo(price),
      qty,
      unit,
      isStaple: line.isStaple,
    },
  };
}

export function draftLineTotalKobo(result: ParseResult): number | null {
  return result.ok
    ? lineTotalKobo(result.value.unitPriceKobo, result.value.qty)
    : null;
}

function uniqueCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function knownUnits(items: Item[]): string[] {
  return uniqueCaseInsensitive(
    items.flatMap((item) => [
      item.lastUnit ?? '',
      ...item.priceHistory.map((point) => point.unit),
    ]),
  );
}

export function unitSuggestions(
  query: string,
  known: string[],
  limit = 6,
): string[] {
  const pool = uniqueCaseInsensitive([...known, ...COMMON_UNITS]);
  const q = query.trim().toLowerCase();
  if (!q) {
    return pool.slice(0, limit);
  }
  const isExact = (unit: string) => unit.toLowerCase() === q;
  const prefix = pool.filter(
    (unit) => !isExact(unit) && unit.toLowerCase().startsWith(q),
  );
  const inside = pool.filter(
    (unit) =>
      !isExact(unit) &&
      !unit.toLowerCase().startsWith(q) &&
      unit.toLowerCase().includes(q),
  );
  return [...prefix, ...inside].slice(0, limit);
}
