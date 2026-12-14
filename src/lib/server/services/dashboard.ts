import { db } from "../db.ts";
import type { TenantContext } from "../context.ts";
import { toCents, toIso, toNum, startOfMonthUTC } from "../helpers.ts";
import { lastMonths, todayISO, isoToDate } from "../../domain/dates.ts";
import { buildMonthlySeries, percentChange, type MonthPoint } from "../../domain/dashboard.ts";
import { displayInvoiceStatus, type InvoiceStatus } from "../../domain/status.ts";
import { receivablesSummary } from "./payments.ts";

const REVENUE_STATUSES: InvoiceStatus[] = ["ISSUED", "PARTIALLY_PAID", "PAID"];

/**
 * Données du tableau de bord : chiffre d'affaires (factures émises, HT), encaissements, dépenses
 * et bénéfice (CA HT − dépenses) sur 12 mois glissants, plus les indicateurs du mois en cours.
 */
export async function getDashboard(ctx: TenantContext) {
  const today = todayISO();
  const months = lastMonths(today, 12);
  const start = isoToDate(`${months[0]}-01`);
  const monthStart = startOfMonthUTC(today);

  const [invoices, payments, expenses, recent, clientsCount, productsCount, lowStock] = await Promise.all([
    db.invoice.findMany({
      where: { companyId: ctx.companyId, status: { in: REVENUE_STATUSES }, issueDate: { gte: start } },
      select: { issueDate: true, subtotal: true, clientId: true, client: { select: { name: true } } },
    }),
    db.payment.findMany({ where: { companyId: ctx.companyId, date: { gte: start } }, select: { date: true, amount: true } }),
    db.expense.findMany({
      where: { companyId: ctx.companyId, date: { gte: start } },
      select: { date: true, amount: true, category: true },
    }),
    db.invoice.findMany({
      where: { companyId: ctx.companyId },
      orderBy: [{ createdAt: "desc" }],
      take: 6,
      include: { client: { select: { name: true } } },
    }),
    db.client.count({ where: { companyId: ctx.companyId, archived: false } }),
    db.product.count({ where: { companyId: ctx.companyId, archived: false } }),
    ctx.plan.stockModule
      ? db.product.findMany({
          where: { companyId: ctx.companyId, trackStock: true, archived: false, lowStockThreshold: { gt: 0 } },
          select: { id: true, name: true, stockQty: true, lowStockThreshold: true, unit: true },
          take: 500,
        })
      : Promise.resolve([]),
  ]);

  const series: MonthPoint[] = buildMonthlySeries(
    {
      invoices: invoices.map((i) => ({ date: toIso(i.issueDate)!, amountCents: toCents(i.subtotal) })),
      payments: payments.map((p) => ({ date: toIso(p.date)!, amountCents: toCents(p.amount) })),
      expenses: expenses.map((e) => ({ date: toIso(e.date)!, amountCents: toCents(e.amount) })),
    },
    today,
    12,
  );
  const current = series[series.length - 1];
  const previous = series[series.length - 2];

  const topMap = new Map<string, { name: string; revenueCents: number }>();
  for (const i of invoices) {
    const t = topMap.get(i.clientId) ?? { name: i.client.name, revenueCents: 0 };
    t.revenueCents += toCents(i.subtotal);
    topMap.set(i.clientId, t);
  }
  const topClients = [...topMap.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .slice(0, 5);

  const catMap = new Map<string, number>();
  for (const e of expenses) {
    if (e.date >= monthStart) catMap.set(e.category, (catMap.get(e.category) ?? 0) + toCents(e.amount));
  }
  const expensesByCategory = [...catMap.entries()]
    .map(([category, amountCents]) => ({ category, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const receivables = await receivablesSummary(ctx, today);

  return {
    today,
    series,
    kpis: {
      revenue: { cents: current.revenueCents, change: percentChange(current.revenueCents, previous.revenueCents) },
      collected: { cents: current.collectedCents, change: percentChange(current.collectedCents, previous.collectedCents) },
      expenses: { cents: current.expensesCents, change: percentChange(current.expensesCents, previous.expensesCents) },
      profit: { cents: current.profitCents, change: percentChange(current.profitCents, previous.profitCents) },
      yearRevenueCents: series.reduce((s, p) => s + p.revenueCents, 0),
      yearProfitCents: series.reduce((s, p) => s + p.profitCents, 0),
    },
    receivables: { dueCents: receivables.dueCents, overdueCents: receivables.overdueCents, clients: receivables.clients.slice(0, 5) },
    topClients,
    expensesByCategory,
    recentInvoices: recent.map((i) => ({
      id: i.id,
      number: i.number,
      clientName: i.client.name,
      totalCents: toCents(i.total),
      displayStatus: displayInvoiceStatus(i.status as InvoiceStatus, toIso(i.dueDate), today),
      issueDate: toIso(i.issueDate)!,
    })),
    counts: {
      clients: clientsCount,
      products: productsCount,
      lowStock: lowStock.filter((p) => toNum(p.stockQty) <= toNum(p.lowStockThreshold)).length,
    },
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
