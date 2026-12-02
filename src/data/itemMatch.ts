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

export type DuplicatePair = {
  first: Item;
  second: Item;
  score: number;
};

const DUPLICATE_THRESHOLD = 80;

function words(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((part) => part.length > 0);
}

function containsSequence(long: string[], short: string[]): boolean {
  for (let start = 0; start + short.length <= long.length; start += 1) {
    if (short.every((word, offset) => long[start + offset] === word)) {
      return true;
    }
  }
  return false;
}

function duplicateScore(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (x.length === 0 || y.length === 0) {
    return 0;
  }
  if (x.join(' ') === y.join(' ')) {
    return 100;
  }
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.join(' ').length >= 3 && containsSequence(long, short)) {
    return 80;
  }
  return 0;
}

export function pairKey(a: string, b: string): string {
  return [a, b].sort().join('__');
}

export function findDuplicatePairs(
  items: Item[],
  options: { limit?: number; dismissed?: Set<string> } = {},
): DuplicatePair[] {
  const { limit = 3, dismissed } = options;
  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const first = items[i];
      const second = items[j];
      if (dismissed?.has(pairKey(first.id, second.id))) {
        continue;
      }
      let best = 0;
      for (const left of [first.name, ...first.aliases]) {
        for (const right of [second.name, ...second.aliases]) {
          best = Math.max(best, duplicateScore(left, right));
        }
      }
      if (best >= DUPLICATE_THRESHOLD) {
        pairs.push({ first, second, score: best });
      }
    }
  }
  return pairs
    .sort(
      (a, b) =>
        b.score - a.score || a.first.name.localeCompare(b.first.name),
    )
    .slice(0, limit);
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
