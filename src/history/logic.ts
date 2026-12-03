import type { Item, PricePoint, Receipt } from '@/types/models';

export type CategoryRollup = {
  name: string;
  totalKobo: number;
};

export type MonthGroup = {
  key: string;
  label: string;
  grandTotalKobo: number;
  categoryTotals: CategoryRollup[];
  receipts: Receipt[];
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function monthKeyFromReceipt(receipt: Receipt): string {
  if (/^\d{4}-\d{2}/.test(receipt.localDate)) {
    return receipt.localDate.slice(0, 7);
  }
  const d = new Date(receipt.purchasedAt);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const name = MONTHS[(m ?? 1) - 1] ?? key;
  return `${name} ${y}`;
}

export function formatReceiptDate(receipt: Receipt): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(receipt.localDate)) {
    const [y, m, d] = receipt.localDate.split('-').map(Number);
    return `${SHORT_MONTHS[(m ?? 1) - 1] ?? ''} ${d}, ${y}`;
  }
  const date = new Date(receipt.purchasedAt);
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatPointDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function groupReceiptsByMonth(receipts: Receipt[]): MonthGroup[] {
  const byMonth = new Map<string, Receipt[]>();

  for (const receipt of receipts) {
    const key = monthKeyFromReceipt(receipt);
    const list = byMonth.get(key) ?? [];
    list.push(receipt);
    byMonth.set(key, list);
  }

  return Array.from(byMonth.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => b.purchasedAt - a.purchasedAt);
      const catTotals = new Map<string, CategoryRollup>();
      let grandTotalKobo = 0;

      for (const receipt of sorted) {
        grandTotalKobo += receipt.grandTotalKobo;
        for (const line of receipt.lines) {
          const name = line.categoryName?.trim() || 'Other';
          const norm = name.toLowerCase();
          const current = catTotals.get(norm);
          if (current) {
            current.totalKobo += line.lineTotalKobo;
          } else {
            catTotals.set(norm, { name, totalKobo: line.lineTotalKobo });
          }
        }
      }

      const categoryTotals = Array.from(catTotals.values()).sort(
        (a, b) => b.totalKobo - a.totalKobo || a.name.localeCompare(b.name),
      );

      return {
        key,
        label: formatMonthLabel(key),
        grandTotalKobo,
        categoryTotals,
        receipts: sorted,
      };
    });
}

export type ItemTrend = {
  item: Item;
  points: PricePoint[];
  deltaKobo: number | null;
};

export function buildItemTrends(items: Item[]): ItemTrend[] {
  return items
    .filter((item) => item.priceHistory.length > 0)
    .map((item) => {
      const points = [...item.priceHistory]
        .sort((a, b) => b.at - a.at)
        .slice(0, 5);
      const deltaKobo =
        points.length >= 2
          ? points[0].unitPriceKobo - points[1].unitPriceKobo
          : null;
      return { item, points, deltaKobo };
    })
    .sort(
      (a, b) =>
        (b.points[0]?.at ?? 0) - (a.points[0]?.at ?? 0) ||
        b.item.createdAt - a.item.createdAt,
    );
}
