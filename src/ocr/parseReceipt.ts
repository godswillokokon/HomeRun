import { suggestItemMatches } from '@/data';
import { newDraftLine, type DraftLine } from '@/basket/draft';
import type { Item } from '@/types/models';

const SKIP_PATTERN =
  /^(sub\s*total|subtotal|grand\s*total|total|vat|tax|change|cash|card|pos|transfer|balance|receipt|invoice|thank\s*you|tel|phone|date|time|qty|item|description|amount|price)\b/i;

const UNIT_PATTERN =
  /^(\d+(?:\.\d+)?)\s*(kg|g|liters|litres|l|ml|pcs|pack|packs|bag|bags|bottle|bottles|tin|tins|carton|cartons|sachet|sachets|bundle|bundles|loaf|loaves)$/i;

function parseNumber(raw: string): number | null {
  const cleaned = raw.replace(/[,₦\s]/g, '');
  if (!cleaned) {
    return null;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseSingleLine(raw: string): {
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
} | null {
  const line = raw.trim().replace(/\s+/g, ' ');
  if (line.length < 3 || SKIP_PATTERN.test(line)) {
    return null;
  }

  // Pattern A: "2 x Milk 1500" or "2x Milk ₦1,500"
  const prefixQty = line.match(
    /^(\d+(?:\.\d+)?)\s*[x×]\s+(.+?)\s+₦?([\d,]+(?:\.\d{1,2})?)$/i,
  );
  if (prefixQty) {
    const qty = parseNumber(prefixQty[1]);
    const name = prefixQty[2].trim();
    const amount = parseNumber(prefixQty[3]);
    if (qty && name && amount) {
      return { name, qty, unit: 'pcs', unitPrice: amount };
    }
  }

  // Pattern B: "Fuel 20 liters @ 1350" or "Fuel 20L 1350"
  const tokens = line.split(' ');
  const lastPrice = parseNumber(tokens[tokens.length - 1]);
  if (!lastPrice || tokens.length < 2) {
    return null;
  }

  const beforePrice = tokens.slice(0, -1);
  if (beforePrice[beforePrice.length - 1] === '@') {
    beforePrice.pop();
  }

  let qty = 1;
  let unit = '';

  if (beforePrice.length >= 2) {
    const last = beforePrice[beforePrice.length - 1];
    const prev = beforePrice[beforePrice.length - 2];
    const combined = `${prev} ${last}`;
    const unitMatch = combined.match(UNIT_PATTERN);
    if (unitMatch) {
      qty = parseNumber(unitMatch[1]) ?? 1;
      unit = unitMatch[2].toLowerCase();
      beforePrice.splice(-2, 2);
    } else {
      const singleUnit = last.match(UNIT_PATTERN);
      if (singleUnit) {
        qty = parseNumber(singleUnit[1]) ?? 1;
        unit = singleUnit[2].toLowerCase();
        beforePrice.pop();
      }
    }
  }

  const name = beforePrice.join(' ').replace(/[-:@]+$/, '').trim();
  if (!name || /^\d+$/.test(name)) {
    return null;
  }

  return {
    name,
    qty,
    unit: unit || 'pcs',
    unitPrice: lastPrice,
  };
}

export function parseReceiptLines(
  rawLines: string[],
  items: Item[],
  defaultCategoryId: string,
): DraftLine[] {
  const flattened = rawLines.flatMap((block) => block.split(/\r?\n/));
  const drafts: DraftLine[] = [];

  for (const raw of flattened) {
    const parsed = parseSingleLine(raw);
    if (!parsed) {
      continue;
    }
    const match = suggestItemMatches(parsed.name, items, 1)[0];
    const base = newDraftLine(match?.categoryId || defaultCategoryId);
    drafts.push({
      ...base,
      name: match?.name ?? parsed.name,
      itemId: match?.id ?? null,
      categoryId: match?.categoryId || defaultCategoryId,
      isStaple: match?.isStaple ?? false,
      unitPriceText: String(parsed.unitPrice),
      qtyText: String(parsed.qty),
      unit: parsed.unit || match?.lastUnit || 'pcs',
    });
  }

  return drafts;
}
