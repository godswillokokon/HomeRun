import { koboToNaira } from '@/lib/money';

export function formatNaira(amount: number): string {
  const rounded = Math.round(amount);
  return `₦${rounded.toLocaleString('en-NG')}`;
}

export function formatKobo(kobo: number): string {
  return formatNaira(koboToNaira(kobo));
}
