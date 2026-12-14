import type { PaymentMethod } from "@prisma/client";
import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, fromIso, pageArgs, toCents, toDec, toIso, type Tx } from "../helpers.ts";
import { invoiceRules, paymentStatusFor, validatePaymentAmount, type InvoiceStatus } from "../../domain/status.ts";

async function lockInvoice(tx: Tx, ctx: TenantContext, invoiceId: string) {
  const rows = await tx.$queryRaw<{ status: string; total: string; amountPaid: string }[]>`
    SELECT "status"::text AS "status", "total"::text AS "total", "amountPaid"::text AS "amountPaid"
    FROM "Invoice" WHERE "id" = ${invoiceId} AND "companyId" = ${ctx.companyId} FOR UPDATE`;
  if (!rows.length) throw notFound("Facture");
  return { status: rows[0].status as InvoiceStatus, totalCents: toCents(rows[0].total), paidCents: toCents(rows[0].amountPaid) };
}

async function recomputeInvoice(tx: Tx, ctx: TenantContext, invoiceId: string, totalCents: number) {
  const agg = await tx.payment.aggregate({ where: { companyId: ctx.companyId, invoiceId }, _sum: { amount: true } });
  const paid = toCents(agg._sum.amount);
  await tx.invoice.update({
    where: { id: invoiceId },
    data: { amountPaid: toDec(paid), status: paymentStatusFor(totalCents, paid) },
  });
  return paid;
}

/** Enregistre un paiement (la facture est verrouillée pour éviter un double encaissement simultané). */
export async function recordPayment(
  ctx: TenantContext,
  input: { invoiceId: string; amount: number; date: string; method: PaymentMethod; reference: string | null; notes: string | null },
) {
  requirePermission(ctx, "payments.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    const inv = await lockInvoice(tx, ctx, input.invoiceId);
    if (!invoiceRules.canReceivePayment(inv.status))
      throw new AppError("CONFLICT", inv.status === "DRAFT" ? "Émettez la facture avant d'enregistrer un paiement." : "Cette facture ne peut pas recevoir de paiement.");
    const error = validatePaymentAmount(input.amount, inv.totalCents, inv.paidCents);
    if (error) throw new AppError("VALIDATION", error, { amount: error });
    const payment = await tx.payment.create({
      data: {
        companyId: ctx.companyId,
        invoiceId: input.invoiceId,
        amount: toDec(input.amount),
        date: fromIso(input.date),
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        createdById: ctx.userId,
      },
    });
    const paid = await recomputeInvoice(tx, ctx, input.invoiceId, inv.totalCents);
    await audit(tx, ctx, "payment.create", "Payment", payment.id, `${input.amount / 100}`);
    return { paymentId: payment.id, paidCents: paid };
  });
}

export async function deletePayment(ctx: TenantContext, paymentId: string) {
  requirePermission(ctx, "payments.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    const p = await tx.payment.findFirst({ where: { id: paymentId, companyId: ctx.companyId } });
    if (!p) throw notFound("Paiement");
    const inv = await lockInvoice(tx, ctx, p.invoiceId);
    if (inv.status === "CANCELLED") throw new AppError("CONFLICT", "La facture est annulée.");
    await tx.payment.deleteMany({ where: { id: paymentId, companyId: ctx.companyId } });
    await recomputeInvoice(tx, ctx, p.invoiceId, inv.totalCents);
    await audit(tx, ctx, "payment.delete", "Payment", paymentId, `${toCents(p.amount) / 100}`);
    return { invoiceId: p.invoiceId };
  });
}

export async function listPayments(ctx: TenantContext, opts: { page?: number } = {}) {
  requirePermission(ctx, "invoices.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page, 30);
  const where = { companyId: ctx.companyId };
  const [rows, total] = await Promise.all([
    db.payment.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip,
      take,
      include: { invoice: { select: { id: true, number: true, client: { select: { name: true } } } } },
    }),
    db.payment.count({ where }),
  ]);
  return {
    items: rows.map((p) => ({
      id: p.id,
      amountCents: toCents(p.amount),
      date: toIso(p.date)!,
      method: p.method,
      reference: p.reference,
      invoiceId: p.invoice.id,
      invoiceNumber: p.invoice.number,
      clientName: p.invoice.client.name,
    })),
    total,
    page,
    pageSize,
  };
}

/** Synthèse des impayés : total dû, total en retard, par client. */
export async function receivablesSummary(ctx: TenantContext, todayIso: string) {
  requirePermission(ctx, "invoices.view");
  const rows = await db.invoice.findMany({
    where: { companyId: ctx.companyId, status: { in: ["ISSUED", "PARTIALLY_PAID"] } },
    select: { id: true, number: true, total: true, amountPaid: true, dueDate: true, client: { select: { id: true, name: true } } },
    orderBy: { dueDate: "asc" },
    take: 2000,
  });
  let dueCents = 0;
  let overdueCents = 0;
  const byClient = new Map<string, { clientId: string; name: string; balanceCents: number; overdueCents: number; count: number }>();
  for (const r of rows) {
    const balance = toCents(r.total) - toCents(r.amountPaid);
    const overdue = r.dueDate && toIso(r.dueDate)! < todayIso ? balance : 0;
    dueCents += balance;
    overdueCents += overdue;
    const c = byClient.get(r.client.id) ?? { clientId: r.client.id, name: r.client.name, balanceCents: 0, overdueCents: 0, count: 0 };
    c.balanceCents += balance;
    c.overdueCents += overdue;
    c.count += 1;
    byClient.set(r.client.id, c);
  }
  return {
    dueCents,
    overdueCents,
    clients: [...byClient.values()].sort((a, b) => b.balanceCents - a.balanceCents),
  };
}
