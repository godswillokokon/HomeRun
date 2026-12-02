import type { Item, PricePoint } from '@/types/models';

const MAX_PRICE_HISTORY = 5;

function pointKey(point: PricePoint): string {
  return `${point.at}|${point.unit}|${point.unitPriceKobo}`;
}

export function mergePriceHistory(
  a: PricePoint[],
  b: PricePoint[],
): PricePoint[] {
  const seen = new Set<string>();
  return [...a, ...b]
    .sort((x, y) => y.at - x.at)
    .filter((point) => {
      const key = pointKey(point);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, MAX_PRICE_HISTORY);
}

export function mergeItemFields(survivor: Item, source: Item, now: number): Item {
  const seen = new Set<string>([survivor.name.trim().toLowerCase()]);
  const aliases: string[] = [];
  const candidates = [...survivor.aliases, source.name, ...source.aliases];
  for (const value of candidates) {
    const trimmed = value.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) {
      continue;
    }
    seen.add(key);
    aliases.push(trimmed);
  }

  const sourceIsLatest =
    (source.lastBoughtAt ?? -1) > (survivor.lastBoughtAt ?? -1);
  const latest = sourceIsLatest ? source : survivor;

  return {
    ...survivor,
    aliases,
    isStaple: survivor.isStaple || source.isStaple,
    lastUnitPriceKobo: latest.lastUnitPriceKobo,
    lastQty: latest.lastQty,
    lastUnit: latest.lastUnit,
    lastBoughtAt: latest.lastBoughtAt,
    priceHistory: mergePriceHistory(survivor.priceHistory, source.priceHistory),
    createdAt: Math.min(survivor.createdAt, source.createdAt),
    updatedAt: now,
  };
}
