import { db } from "../db.ts";
import type { TenantContext } from "../context.ts";
import { toCents, toIso, toNum } from "../helpers.ts";
import { computeAlerts } from "../../domain/reminders.ts";
import { addDays, dateToISO, isoToDate, todayISO } from "../../domain/dates.ts";

/**
 * Recalcule les alertes d'une entreprise et enregistre les nouvelles.
 * Idempotent : la contrainte unique (companyId, key) empêche les doublons.
 * Appelé à l'ouverture du tableau de bord et par la tâche planifiée /api/cron/rappels.
 */
export async function refreshAlerts(companyId: string, today = todayISO()): Promise<number> {
  const company = await db.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { currency: true, subscription: { select: { currentPeriodEnd: true, status: true } } },
  });
  const soon = isoToDate(addDays(today, 3));
  const [invoices, products, quotes] = await Promise.all([
    db.invoice.findMany({
      where: { companyId, status: { in: ["ISSUED", "PARTIALLY_PAID"] }, dueDate: { lte: soon } },
      select: { id: true, number: true, dueDate: true, status: true, total: true, amountPaid: true, client: { select: { name: true } } },
      take: 500,
    }),
    db.product.findMany({
      where: { companyId, trackStock: true, archived: false, lowStockThreshold: { gt: 0 } },
      select: { id: true, name: true, trackStock: true, stockQty: true, lowStockThreshold: true },
      take: 2000,
    }),
    db.quote.findMany({
      where: { companyId, status: { in: ["DRAFT", "SENT"] }, validUntil: { gte: isoToDate(today), lte: soon } },
      select: { id: true, number: true, validUntil: true, status: true, client: { select: { name: true } } },
      take: 500,
    }),
  ]);
  const alerts = computeAlerts({
    today,
    currency: company.currency,
    invoices: invoices.map((i) => ({
      id: i.id,
      number: i.number ?? "",
      clientName: i.client.name,
      dueDate: toIso(i.dueDate),
      status: i.status,
      balanceCents: toCents(i.total) - toCents(i.amountPaid),
    })),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      trackStock: p.trackStock,
      stockQty: toNum(p.stockQty),
      lowStockThreshold: toNum(p.lowStockThreshold),
    })),
    quotes: quotes.map((q) => ({
      id: q.id,
      number: q.number,
      clientName: q.client.name,
      validUntil: toIso(q.validUntil),
      status: q.status,
    })),
    subscription: company.subscription
      ? { currentPeriodEnd: dateToISO(company.subscription.currentPeriodEnd), status: company.subscription.status }
      : null,
  });
  if (!alerts.length) return 0;
  const res = await db.notification.createMany({
    data: alerts.map((a) => ({
      companyId,
      key: a.key,
      type: a.type,
      severity: a.severity,
      title: a.title,
      message: a.message,
      link: a.link,
    })),
    skipDuplicates: true,
  });
  return res.count;
}

/** Types d'alertes visibles selon les permissions du membre (un magasinier ne voit pas les impayés). */
function visibleTypes(ctx: TenantContext): string[] {
  const types: string[] = [];
  if (ctx.permissions.has("invoices.view")) types.push("INVOICE_OVERDUE", "INVOICE_DUE_SOON");
  if (ctx.permissions.has("stock.view")) types.push("LOW_STOCK");
  if (ctx.permissions.has("quotes.view")) types.push("QUOTE_EXPIRING");
  if (ctx.permissions.has("billing.manage") || ctx.permissions.has("settings.manage")) types.push("SUBSCRIPTION");
  return types;
}

export async function listNotifications(ctx: TenantContext, opts: { unreadOnly?: boolean } = {}) {
  return db.notification.findMany({
    where: { companyId: ctx.companyId, type: { in: visibleTypes(ctx) }, ...(opts.unreadOnly ? { readAt: null } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function unreadCount(ctx: TenantContext) {
  return db.notification.count({ where: { companyId: ctx.companyId, type: { in: visibleTypes(ctx) }, readAt: null } });
}

export async function markNotificationRead(ctx: TenantContext, id: string) {
  await db.notification.updateMany({ where: { id, companyId: ctx.companyId, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllNotificationsRead(ctx: TenantContext) {
  await db.notification.updateMany({
    where: { companyId: ctx.companyId, type: { in: visibleTypes(ctx) }, readAt: null },
    data: { readAt: new Date() },
  });
}

/** Pour la tâche planifiée : toutes les entreprises dont l'abonnement n'est pas suspendu. */
export async function refreshAllCompanies(): Promise<{ companies: number; created: number }> {
  const companies = await db.company.findMany({
    where: { subscription: { status: { not: "SUSPENDED" } } },
    select: { id: true },
  });
  let created = 0;
  for (const c of companies) created += await refreshAlerts(c.id);
  return { companies: companies.length, created };
}
