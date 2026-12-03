export type PricePoint = {
  unitPriceKobo: number;
  unit: string;
  at: number;
};

export type Category = {
  id: string;
  name: string;
  subLabel: string | null;
  createdAt: number;
  updatedAt: number;
};

export type Item = {
  id: string;
  name: string;
  aliases: string[];
  categoryId: string;
  categoryName: string;
  isStaple: boolean;
  lastUnitPriceKobo: number | null;
  lastQty: number | null;
  lastUnit: string | null;
  lastBoughtAt: number | null;
  priceHistory: PricePoint[];
  createdAt: number;
  updatedAt: number;
};

export type ReceiptLine = {
  itemId: string | null;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  unitPriceKobo: number;
  qty: number;
  unit: string;
  lineTotalKobo: number;
  isStaple: boolean;
};

export type Receipt = {
  id: string;
  localDate: string;
  purchasedAt: number;
  lines: ReceiptLine[];
  grandTotalKobo: number;
  createdAt: number;
  updatedAt: number;
};

export type EstimateLine = {
  itemId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unitPriceKobo: number;
  qty: number;
  unit: string;
  included: boolean;
};

export type Estimate = {
  lines: EstimateLine[];
  updatedAt: number;
};

export type BasketLineInput = {
  name: string;
  itemId: string | null;
  categoryId: string;
  categoryName: string;
  unitPriceKobo: number;
  qty: number;
  unit: string;
  isStaple: boolean;
};
