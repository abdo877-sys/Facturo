import type { Cents } from "./money.ts";

/**
 * Calcul des totaux d'un devis ou d'une facture.
 * Les calculs se font en entiers (BigInt) pour être exacts, puis sont arrondis
 * au centime le plus proche (arrondi « commercial », moitié vers le haut).
 */
export type LineInput = {
  quantity: number; // peut être décimale (ex. 1,5 heure), 3 décimales max
  unitPriceCents: Cents; // prix unitaire HT
  discountPercent: number; // 0 à 100, 2 décimales max
  taxRate: number; // en pourcentage, ex. 10 pour 10 %
};

export type LineTotals = {
  subtotalCents: Cents; // HT après remise
  discountCents: Cents;
  taxCents: Cents;
  totalCents: Cents; // TTC
};

export type DocumentTotals = {
  subtotalCents: Cents; // total HT
  discountCents: Cents; // total des remises
  taxCents: Cents;
  totalCents: Cents; // total TTC
  taxBreakdown: { rate: number; baseCents: Cents; taxCents: Cents }[];
};

function roundDiv(numerator: bigint, denominator: bigint): bigint {
  // Arrondi à l'entier le plus proche, moitié en s'éloignant de zéro.
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const q = (n * 2n + d) / (2n * d);
  return negative ? -q : q;
}

const toMilli = (q: number) => BigInt(Math.round(q * 1000));
const toBasisPoints = (p: number) => BigInt(Math.round(p * 100));

export function computeLine(line: LineInput): LineTotals {
  const qty = toMilli(line.quantity); // quantité × 1000
  const unit = BigInt(line.unitPriceCents);
  const discBp = toBasisPoints(line.discountPercent); // remise × 100 (points de base)
  const taxBp = toBasisPoints(line.taxRate);

  const gross = roundDiv(qty * unit, 1000n);
  const subtotal = roundDiv(qty * unit * (10000n - discBp), 1000n * 10000n);
  const discount = gross - subtotal;
  const tax = roundDiv(subtotal * taxBp, 10000n);

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal + tax),
  };
}

export function computeDocument(lines: LineInput[]): DocumentTotals {
  let subtotal = 0;
  let discount = 0;
  let tax = 0;
  const byRate = new Map<number, { baseCents: number; taxCents: number }>();
  for (const line of lines) {
    const t = computeLine(line);
    subtotal += t.subtotalCents;
    discount += t.discountCents;
    tax += t.taxCents;
    const entry = byRate.get(line.taxRate) ?? { baseCents: 0, taxCents: 0 };
    entry.baseCents += t.subtotalCents;
    entry.taxCents += t.taxCents;
    byRate.set(line.taxRate, entry);
  }
  const taxBreakdown = [...byRate.entries()]
    .filter(([rate]) => rate > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([rate, v]) => ({ rate, ...v }));
  return { subtotalCents: subtotal, discountCents: discount, taxCents: tax, totalCents: subtotal + tax, taxBreakdown };
}
