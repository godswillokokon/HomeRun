import type { Item } from '@/types/models';

export function normalizeItemName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function tokens(value: string): string[] {
  return normalizeItemName(value)
    .split(' ')
    .filter((part) => part.length > 0);
}

function scoreMatch(query: string, candidate: string): number {
  const q = normalizeItemName(query);
  const c = normalizeItemName(candidate);
  if (!q || !c) {
    return 0;
  }
  if (q === c) {
    return 100;
  }
  if (c.includes(q) || q.includes(c)) {
    return 80;
  }

  const qTokens = tokens(q);
  const cTokens = new Set(tokens(c));
  const overlap = qTokens.filter((token) => cTokens.has(token)).length;
  if (overlap === 0) {
    return 0;
  }
  return Math.round((overlap / Math.max(qTokens.length, 1)) * 60);
}

export function suggestItemMatches(
  query: string,
  items: Item[],
  limit = 5,
): Item[] {
  const normalized = normalizeItemName(query);
  if (normalized.length < 2) {
    return [];
  }

  return items
    .map((item) => {
      const nameScore = scoreMatch(normalized, item.name);
      const aliasScore = item.aliases.reduce(
        (best, alias) => Math.max(best, scoreMatch(normalized, alias)),
        0,
      );
      return { item, score: Math.max(nameScore, aliasScore) };
    })
    .filter((entry) => entry.score >= 40)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((entry) => entry.item);
}
