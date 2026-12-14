import { getCurrency } from "./currencies.ts";

/**
 * Tous les montants sont manipulés en « centimes » entiers (montant × 100),
 * quelle que soit la devise. En base, ils sont stockés en Decimal(14,2).
 * Cela évite toute erreur d'arrondi liée aux nombres flottants.
 */
export type Cents = number;

const MAX_SAFE_CENTS = 9_000_000_000_000_00; // 9 000 milliards : très au-delà des besoins

/**
 * Convertit une saisie utilisateur (« 1 500,50 », « 1500.5 », 1500) en centimes.
 * Retourne `null` si la saisie n'est pas un nombre valide.
 */
export function parseMoney(input: string | number | null | undefined): Cents | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  const cleaned = input
    .trim()
    .replace(/[\s  ]/g, "")
    .replace(/[A-Za-z€$]+$/g, "")
    .replace(/^[A-Za-z€$]+/g, "");
  if (cleaned === "") return null;
  // Accepte une virgule ou un point comme séparateur décimal.
  const normalized = cleaned.replace(",", ".");
  if (!/^-?\d+(\.\d{0,2})?$/.test(normalized)) return null;
  const negative = normalized.startsWith("-");
  const [intPart, decPart = ""] = normalized.replace("-", "").split(".");
  const cents = Number(intPart) * 100 + Number((decPart + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > MAX_SAFE_CENTS) return null;
  return negative ? -cents : cents;
}

/** Convertit une valeur Decimal de Prisma (ou une chaîne « 1234.50 ») en centimes. */
export function decimalToCents(value: { toString(): string } | string | number | null | undefined): Cents {
  if (value === null || value === undefined) return 0;
  const s = typeof value === "number" ? value.toFixed(2) : value.toString();
  const parsed = parseMoney(s.includes(".") ? s.replace(/(\.\d{2})\d+$/, "$1") : s);
  if (parsed === null) throw new Error(`Montant invalide : ${s}`);
  return parsed;
}

/** Convertit des centimes en chaîne décimale pour l'écriture en base (« 1234.50 »). */
export function centsToDecimalString(cents: Cents): string {
  if (!Number.isSafeInteger(cents)) throw new Error("Montant non entier");
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return negative ? `-${s}` : s;
}

/** Valeur numérique pour les champs de formulaire (« 1500 » ou « 1500.5 »). */
export function centsToInputValue(cents: Cents, currencyCode: string): string {
  const { decimals } = getCurrency(currencyCode);
  const value = cents / 100;
  return decimals === 0 && cents % 100 === 0 ? String(value) : value.toFixed(2);
}

/**
 * Formate un montant pour l'affichage : « 1 500 DJF », « 12,50 EUR ».
 * `pdfSafe` remplace les espaces insécables fines par des espaces simples
 * (les polices standard des PDF ne les connaissent pas).
 */
export function formatMoney(cents: Cents, currencyCode: string, options: { pdfSafe?: boolean } = {}): string {
  const { decimals } = getCurrency(currencyCode);
  const value = cents / 100;
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  const out = `${formatted} ${currencyCode}`;
  return options.pdfSafe ? out.replace(/[  ]/g, " ") : out.replace(" ", " ");
}

/** Formate un nombre (quantité) à la française, sans décimales inutiles. */
export function formatQuantity(qty: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(qty).replace(/[ ]/g, " ");
}
