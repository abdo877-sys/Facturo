/** Devises prises en charge. `decimals` = nombre de décimales affichées (ISO 4217). */
export type CurrencyInfo = { code: string; label: string; decimals: number };

export const CURRENCIES: readonly CurrencyInfo[] = [
  { code: "DJF", label: "Franc djiboutien (DJF)", decimals: 0 },
  { code: "USD", label: "Dollar américain (USD)", decimals: 2 },
  { code: "EUR", label: "Euro (EUR)", decimals: 2 },
  { code: "ETB", label: "Birr éthiopien (ETB)", decimals: 2 },
  { code: "AED", label: "Dirham des Émirats (AED)", decimals: 2 },
  { code: "SAR", label: "Riyal saoudien (SAR)", decimals: 2 },
  { code: "KES", label: "Shilling kényan (KES)", decimals: 2 },
  { code: "SOS", label: "Shilling somalien (SOS)", decimals: 2 },
  { code: "CNY", label: "Yuan chinois (CNY)", decimals: 2 },
];

export const DEFAULT_CURRENCY = "DJF";

export function getCurrency(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function isSupportedCurrency(code: string): boolean {
  return CURRENCIES.some((c) => c.code === code);
}
