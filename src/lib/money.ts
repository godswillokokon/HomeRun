export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export function koboToNaira(kobo: number): number {
  return kobo / 100;
}

export function lineTotalKobo(unitPriceKobo: number, qty: number): number {
  return Math.round(unitPriceKobo * qty);
}
