import { lastMonths, monthKey, monthLabel } from "./dates.ts";
import type { Cents } from "./money.ts";

/**
 * Agrégations du tableau de bord.
 * - Chiffre d'affaires facturé : total HT des factures émises (hors brouillons et annulées), par date d'émission.
 * - Encaissements : paiements reçus, par date de paiement.
 * - Bénéfice : chiffre d'affaires HT facturé − dépenses (approche simplifiée, hors stock).
 */
export type MonthPoint = {
  key: string;
  label: string;
  revenueCents: Cents;
  collectedCents: Cents;
  expensesCents: Cents;
  profitCents: Cents;
};

export type DatedAmount = { date: string; amountCents: Cents };

export function buildMonthlySeries(
  input: { invoices: DatedAmount[]; payments: DatedAmount[]; expenses: DatedAmount[] },
  todayIso: string,
  months = 12,
): MonthPoint[] {
  const keys = lastMonths(todayIso, months);
  const index = new Map(keys.map((k, i) => [k, i]));
  const points: MonthPoint[] = keys.map((key) => ({
    key,
    label: monthLabel(key),
    revenueCents: 0,
    collectedCents: 0,
    expensesCents: 0,
    profitCents: 0,
  }));
  const add = (list: DatedAmount[], field: "revenueCents" | "collectedCents" | "expensesCents") => {
    for (const item of list) {
      const i = index.get(monthKey(item.date));
      if (i !== undefined) points[i][field] += item.amountCents;
    }
  };
  add(input.invoices, "revenueCents");
  add(input.payments, "collectedCents");
  add(input.expenses, "expensesCents");
  for (const p of points) p.profitCents = p.revenueCents - p.expensesCents;
  return points;
}

export function sumBy<T>(items: T[], f: (item: T) => number): number {
  return items.reduce((acc, item) => acc + f(item), 0);
}

/** Variation en pourcentage entre deux périodes (null si la période précédente est nulle). */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

/** Graduations « rondes » pour l'axe vertical d'un graphique (ex. 0, 50 000, 100 000…). */
export function niceTicks(maxValue: number, count = 4): number[] {
  if (maxValue <= 0) return [0];
  const rough = maxValue / count;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  const ticks: number[] = [];
  for (let t = 0; t <= maxValue + step * 0.0001; t += step) ticks.push(Math.round(t));
  if (ticks[ticks.length - 1] < maxValue) ticks.push(Math.round(ticks[ticks.length - 1] + step));
  return ticks;
}
