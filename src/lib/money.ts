export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export function koboToNaira(kobo: number): number {
  return kobo / 100;
}

export function lineTotalKobo(unitPriceKobo: number, qty: number): number {
  return Math.round(unitPriceKobo * qty);
}

export function parsePositiveNumber(text: string): number | null {
  const cleaned = text.replace(/[,₦\s]/g, '');
  if (!cleaned) {
    return null;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}
