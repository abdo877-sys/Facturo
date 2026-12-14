import type { PaymentMethod, SubscriptionStatus } from "@prisma/client";
import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import type { TenantContext } from "../context.ts";
import { audit, fromIso, startOfMonthUTC, toCents, toDec, toIso } from "../helpers.ts";
import { addDays, todayISO } from "../../domain/dates.ts";
import { accessLevel } from "../../domain/plans.ts";

/**
 * Abonnements.
 * IMPORTANT : aucun paiement en ligne n'est branché. Les abonnements sont encaissés hors ligne
 * (virement, D-Money, Waafi, espèces…) puis enregistrés par l'administrateur de la plateforme,
 * ce qui prolonge la période de l'entreprise.
 */

export async function listPlans() {
  const plans = await db.plan.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return plans.map((p) => ({ ...p, priceMonthlyCents: toCents(p.priceMonthly) }));
}

export async function getSubscriptionOverview(ctx: TenantContext) {
  const sub = await db.subscription.findUnique({ where: { companyId: ctx.companyId }, include: { plan: true } });
  const [users, products, invoicesThisMonth, payments] = await Promise.all([
    db.membership.count({ where: { companyId: ctx.companyId, active: true } }),
    db.product.count({ where: { companyId: ctx.companyId, archived: false } }),
    db.invoice.count({ where: { companyId: ctx.companyId, createdAt: { gte: startOfMonthUTC(todayISO()) } } }),
    db.subscriptionPayment.findMany({ where: { companyId: ctx.companyId }, orderBy: { paidAt: "desc" }, take: 24 }),
  ]);
  return {
    subscription: sub
      ? {
          status: sub.status,
          currentPeriodEnd: toIso(sub.currentPeriodEnd)!,
          plan: { ...sub.plan, priceMonthlyCents: toCents(sub.plan.priceMonthly) },
        }
      : null,
    usage: { users, products, invoicesThisMonth },
    payments: payments.map((p) => ({ ...p, amountCents: toCents(p.amount), paidAtIso: toIso(p.paidAt)! })),
  };
}

/* ------------------------------------------------------------ Administration plateforme */

export function requirePlatformAdmin(user: { isPlatformAdmin: boolean } | null | undefined) {
  if (!user?.isPlatformAdmin) throw new AppError("FORBIDDEN", "Accès réservé aux administrateurs de la plateforme.");
}

type AdminActor = { id: string; isPlatformAdmin: boolean };

export async function adminStats(actor: AdminActor) {
  requirePlatformAdmin(actor);
  const today = todayISO();
  const subs = await db.subscription.findMany({ include: { plan: true } });
  let mrrCents = 0;
  const byStatus: Record<string, number> = {};
  for (const s of subs) {
    byStatus[s.status] = (byStatus[s.status] ?? 0) + 1;
    const level = accessLevel({ status: s.status, currentPeriodEnd: toIso(s.currentPeriodEnd)! }, today);
    if (s.status === "ACTIVE" && level !== "readonly") mrrCents += toCents(s.plan.priceMonthly);
  }
  const [companies, users, invoices] = await Promise.all([db.company.count(), db.user.count(), db.invoice.count()]);
  return { companies, users, invoices, mrrCents, byStatus };
}

export async function adminListCompanies(actor: AdminActor, q?: string) {
  requirePlatformAdmin(actor);
  const rows = await db.company.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {},
    include: {
      subscription: { include: { plan: true } },
      _count: { select: { memberships: true, invoices: true, clients: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const today = todayISO();
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email,
    createdAt: c.createdAt,
    planName: c.subscription?.plan.name ?? "—",
    status: c.subscription?.status ?? null,
    currentPeriodEnd: toIso(c.subscription?.currentPeriodEnd),
    access: c.subscription
      ? accessLevel({ status: c.subscription.status, currentPeriodEnd: toIso(c.subscription.currentPeriodEnd)! }, today)
      : "readonly",
    members: c._count.memberships,
    invoices: c._count.invoices,
    clients: c._count.clients,
  }));
}

export async function adminGetCompany(actor: AdminActor, companyId: string) {
  requirePlatformAdmin(actor);
  const c = await db.company.findUnique({
    where: { id: companyId },
    include: {
      subscription: { include: { plan: true } },
      subscriptionPayments: { orderBy: { paidAt: "desc" }, take: 50, include: { recordedBy: { select: { name: true } } } },
      memberships: { include: { user: { select: { name: true, email: true, lastLoginAt: true } } } },
      _count: { select: { invoices: true, clients: true, products: true, quotes: true } },
    },
  });
  if (!c) throw notFound("Entreprise");
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    city: c.city,
    createdAt: c.createdAt,
    counts: c._count,
    members: c.memberships.map((m) => ({ id: m.id, role: m.role, active: m.active, ...m.user })),
    subscription: c.subscription
      ? {
          planId: c.subscription.planId,
          planName: c.subscription.plan.name,
          status: c.subscription.status,
          currentPeriodEnd: toIso(c.subscription.currentPeriodEnd)!,
          priceMonthlyCents: toCents(c.subscription.plan.priceMonthly),
        }
      : null,
    payments: c.subscriptionPayments.map((p) => ({
      id: p.id,
      amountCents: toCents(p.amount),
      months: p.months,
      method: p.method,
      reference: p.reference,
      paidAt: toIso(p.paidAt)!,
      recordedBy: p.recordedBy?.name ?? null,
    })),
  };
}

export async function adminUpdateSubscription(
  actor: AdminActor,
  input: { companyId: string; planId: string; status: SubscriptionStatus; currentPeriodEnd: string },
) {
  requirePlatformAdmin(actor);
  const plan = await db.plan.findUnique({ where: { id: input.planId } });
  if (!plan) throw notFound("Formule");
  await db.$transaction(async (tx) => {
    await tx.subscription.upsert({
      where: { companyId: input.companyId },
      create: { companyId: input.companyId, planId: plan.id, status: input.status, currentPeriodEnd: fromIso(input.currentPeriodEnd) },
      update: { planId: plan.id, status: input.status, currentPeriodEnd: fromIso(input.currentPeriodEnd) },
    });
    await audit(tx, { companyId: input.companyId, userId: actor.id }, "admin.subscription.update", "Subscription", input.companyId,
      `${plan.code} ${input.status} ${input.currentPeriodEnd}`);
  });
}

/**
 * Enregistre un paiement d'abonnement reçu hors ligne et prolonge la période :
 * nouvelle fin = max(aujourd'hui, fin actuelle) + 30 jours × nombre de mois.
 */
export async function adminRecordSubscriptionPayment(
  actor: AdminActor,
  input: { companyId: string; amount: number; months: number; method: PaymentMethod; reference: string | null; paidAt: string },
) {
  requirePlatformAdmin(actor);
  return db.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { companyId: input.companyId } });
    if (!sub) throw notFound("Abonnement");
    const today = todayISO();
    const currentEnd = toIso(sub.currentPeriodEnd)!;
    const base = currentEnd > today ? currentEnd : today;
    const newEnd = addDays(base, 30 * input.months);
    await tx.subscriptionPayment.create({
      data: {
        companyId: input.companyId,
        amount: toDec(input.amount),
        months: input.months,
        method: input.method,
        reference: input.reference,
        paidAt: fromIso(input.paidAt),
        recordedById: actor.id,
      },
    });
    await tx.subscription.update({
      where: { companyId: input.companyId },
      data: { status: "ACTIVE", currentPeriodEnd: fromIso(newEnd) },
    });
    await audit(tx, { companyId: input.companyId, userId: actor.id }, "admin.subscription.payment", "Subscription", input.companyId,
      `${input.months} mois, fin ${newEnd}`);
    return { currentPeriodEnd: newEnd };
  });
}

export async function adminListAllPlans(actor: AdminActor) {
  requirePlatformAdmin(actor);
  const plans = await db.plan.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { subscriptions: true } } } });
  return plans.map((p) => ({ ...p, priceMonthlyCents: toCents(p.priceMonthly) }));
}

export async function adminUpdatePlan(
  actor: AdminActor,
  input: {
    planId: string;
    name: string;
    description: string | null;
    priceMonthly: number;
    maxUsers: number | null;
    maxInvoicesPerMonth: number | null;
    maxProducts: number | null;
    stockModule: boolean;
    emailReminders: boolean;
  },
) {
  requirePlatformAdmin(actor);
  const { planId, priceMonthly, ...rest } = input;
  const res = await db.plan.updateMany({ where: { id: planId }, data: { ...rest, priceMonthly: toDec(priceMonthly) } });
  if (res.count === 0) throw notFound("Formule");
}
