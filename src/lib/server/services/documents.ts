import type { Prisma, Client } from "@prisma/client";
import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, fromIso, fromIsoOrNull, nextSequence, pageArgs, startOfMonthUTC, toCents, toDec, toIso, toNum, type Tx } from "../helpers.ts";
import { applyInvoiceStock } from "./stock.ts";
import type { DocumentInput, DocumentLineInput } from "../../domain/schemas.ts";
import { computeDocument, computeLine } from "../../domain/totals.ts";
import { addDays, todayISO } from "../../domain/dates.ts";
import { formatDocumentNumber } from "../../domain/numbering.ts";
import { checkLimit } from "../../domain/plans.ts";
import {
  canTransitionQuote,
  displayInvoiceStatus,
  invoiceRules,
  quoteRules,
  type InvoiceDisplayStatus,
  type InvoiceStatus,
  type QuoteStatus,
} from "../../domain/status.ts";

/* ------------------------------------------------------------------ Vues */

export type LineView = {
  id: string;
  productId: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  discountPercent: number;
  taxRate: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
};

export type DocumentView = {
  id: string;
  kind: "QUOTE" | "INVOICE";
  number: string | null;
  status: string;
  displayStatus: string;
  issueDate: string;
  secondaryDate: string | null; // échéance ou validité
  client: Pick<Client, "id" | "name" | "contactName" | "email" | "phone" | "address" | "city" | "taxId">;
  lines: LineView[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  notes: string | null;
  terms: string | null;
  linkedId: string | null; // facture issue du devis, ou devis d'origine de la facture
  linkedNumber: string | null;
  createdAt: Date;
};

type LineRow = {
  id: string;
  productId: string | null;
  description: string;
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  discountPercent: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  total: Prisma.Decimal;
};

function lineView(l: LineRow): LineView {
  return {
    id: l.id,
    productId: l.productId,
    description: l.description,
    quantity: toNum(l.quantity),
    unitPriceCents: toCents(l.unitPrice),
    discountPercent: toNum(l.discountPercent),
    taxRate: toNum(l.taxRate),
    subtotalCents: toCents(l.subtotal),
    taxCents: toCents(l.taxAmount),
    totalCents: toCents(l.total),
  };
}

const clientSelect = {
  id: true,
  name: true,
  contactName: true,
  email: true,
  phone: true,
  address: true,
  city: true,
  taxId: true,
} as const;

/* ------------------------------------------------------------------ Lignes */

/**
 * Vérifie que les produits référencés appartiennent à l'entreprise, calcule chaque ligne
 * et les totaux du document. Les totaux sont TOUJOURS recalculés côté serveur.
 */
async function prepareLines(tx: Tx, ctx: TenantContext, lines: DocumentLineInput[]) {
  const ids = [...new Set(lines.map((l) => l.productId).filter((x): x is string => Boolean(x)))];
  if (ids.length) {
    const found = await tx.product.findMany({ where: { companyId: ctx.companyId, id: { in: ids } }, select: { id: true } });
    if (found.length !== ids.length) throw new AppError("VALIDATION", "Un produit sélectionné est introuvable.");
  }
  const domainLines = lines.map((l) => ({
    quantity: l.quantity,
    unitPriceCents: l.unitPrice,
    discountPercent: l.discountPercent,
    taxRate: l.taxRate,
  }));
  const totals = computeDocument(domainLines);
  const data = lines.map((l, i) => {
    const t = computeLine(domainLines[i]);
    return {
      companyId: ctx.companyId,
      productId: l.productId,
      position: i,
      description: l.description,
      quantity: l.quantity,
      unitPrice: toDec(l.unitPrice),
      discountPercent: l.discountPercent,
      taxRate: l.taxRate,
      subtotal: toDec(t.subtotalCents),
      taxAmount: toDec(t.taxCents),
      total: toDec(t.totalCents),
    };
  });
  return {
    data,
    totals: {
      subtotal: toDec(totals.subtotalCents),
      discountTotal: toDec(totals.discountCents),
      taxTotal: toDec(totals.taxCents),
      total: toDec(totals.totalCents),
    },
  };
}

async function assertClient(tx: Tx, ctx: TenantContext, clientId: string) {
  const c = await tx.client.findFirst({ where: { id: clientId, companyId: ctx.companyId }, select: { id: true } });
  if (!c) throw new AppError("VALIDATION", "Client introuvable.", { clientId: "Choisissez un client." });
}

async function companySettings(tx: Tx, companyId: string) {
  return tx.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { invoicePrefix: true, quotePrefix: true, paymentTermsDays: true, quoteValidityDays: true },
  });
}

/* ================================================================== DEVIS */

export async function listQuotes(ctx: TenantContext, opts: { status?: string; q?: string; page?: number } = {}) {
  requirePermission(ctx, "quotes.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page);
  const statuses: QuoteStatus[] = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED", "CONVERTED"];
  const where: Prisma.QuoteWhereInput = {
    companyId: ctx.companyId,
    ...(opts.status && statuses.includes(opts.status as QuoteStatus) ? { status: opts.status as QuoteStatus } : {}),
    ...(opts.q
      ? {
          OR: [
            { number: { contains: opts.q, mode: "insensitive" } },
            { client: { name: { contains: opts.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.quote.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      skip,
      take,
      include: { client: { select: { name: true } } },
    }),
    db.quote.count({ where }),
  ]);
  return {
    items: rows.map((q) => ({
      id: q.id,
      number: q.number,
      status: q.status as QuoteStatus,
      clientName: q.client.name,
      issueDate: toIso(q.issueDate)!,
      validUntil: toIso(q.validUntil),
      totalCents: toCents(q.total),
    })),
    total,
    page,
    pageSize,
  };
}

export async function getQuote(ctx: TenantContext, id: string): Promise<DocumentView> {
  requirePermission(ctx, "quotes.view");
  const q = await db.quote.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      client: { select: clientSelect },
      lines: { orderBy: { position: "asc" } },
      invoice: { select: { id: true, number: true } },
    },
  });
  if (!q) throw notFound("Devis");
  const total = toCents(q.total);
  return {
    id: q.id,
    kind: "QUOTE",
    number: q.number,
    status: q.status,
    displayStatus: q.status,
    issueDate: toIso(q.issueDate)!,
    secondaryDate: toIso(q.validUntil),
    client: q.client,
    lines: q.lines.map(lineView),
    subtotalCents: toCents(q.subtotal),
    discountCents: toCents(q.discountTotal),
    taxCents: toCents(q.taxTotal),
    totalCents: total,
    paidCents: 0,
    balanceCents: total,
    notes: q.notes,
    terms: q.terms,
    linkedId: q.invoice?.id ?? null,
    linkedNumber: q.invoice?.number ?? (q.invoice ? "Brouillon" : null),
    createdAt: q.createdAt,
  };
}

export async function createQuote(ctx: TenantContext, input: DocumentInput) {
  requirePermission(ctx, "quotes.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    await assertClient(tx, ctx, input.clientId);
    const settings = await companySettings(tx, ctx.companyId);
    const { data, totals } = await prepareLines(tx, ctx, input.lines);
    const year = Number(input.issueDate.slice(0, 4));
    const seq = await nextSequence(tx, ctx.companyId, "QUOTE", year);
    const quote = await tx.quote.create({
      data: {
        companyId: ctx.companyId,
        clientId: input.clientId,
        number: formatDocumentNumber(settings.quotePrefix, year, seq),
        issueDate: fromIso(input.issueDate),
        validUntil: fromIso(input.secondaryDate ?? addDays(input.issueDate, settings.quoteValidityDays)),
        notes: input.notes,
        terms: input.terms,
        createdById: ctx.userId,
        ...totals,
      },
    });
    await tx.quoteLine.createMany({ data: data.map((l) => ({ ...l, quoteId: quote.id })) });
    return quote;
  });
}

export async function updateQuote(ctx: TenantContext, id: string, input: DocumentInput) {
  requirePermission(ctx, "quotes.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const q = await tx.quote.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!q) throw notFound("Devis");
    if (!quoteRules.canEdit(q.status as QuoteStatus)) throw new AppError("CONFLICT", "Ce devis ne peut plus être modifié.");
    await assertClient(tx, ctx, input.clientId);
    const { data, totals } = await prepareLines(tx, ctx, input.lines);
    await tx.quoteLine.deleteMany({ where: { companyId: ctx.companyId, quoteId: id } });
    await tx.quote.update({
      where: { id },
      data: {
        clientId: input.clientId,
        issueDate: fromIso(input.issueDate),
        validUntil: fromIsoOrNull(input.secondaryDate),
        notes: input.notes,
        terms: input.terms,
        ...totals,
      },
    });
    await tx.quoteLine.createMany({ data: data.map((l) => ({ ...l, quoteId: id })) });
  });
}

export async function deleteQuote(ctx: TenantContext, id: string) {
  requirePermission(ctx, "quotes.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const q = await tx.quote.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!q) throw notFound("Devis");
    if (!quoteRules.canDelete(q.status as QuoteStatus))
      throw new AppError("CONFLICT", "Un devis converti en facture ne peut pas être supprimé.");
    await tx.quote.deleteMany({ where: { id, companyId: ctx.companyId } });
    await audit(tx, ctx, "quote.delete", "Quote", id, q.number);
  });
}

export async function setQuoteStatus(ctx: TenantContext, id: string, to: QuoteStatus) {
  requirePermission(ctx, "quotes.manage");
  requireWritable(ctx);
  if (to === "CONVERTED") throw new AppError("VALIDATION", "Utilisez « Convertir en facture ».");
  const q = await db.quote.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!q) throw notFound("Devis");
  if (!canTransitionQuote(q.status as QuoteStatus, to))
    throw new AppError("CONFLICT", "Ce changement de statut n'est pas possible.");
  await db.quote.updateMany({ where: { id, companyId: ctx.companyId, status: q.status }, data: { status: to } });
}

/** Crée une facture brouillon à partir d'un devis. Retourne l'identifiant de la facture. */
export async function convertQuoteToInvoice(ctx: TenantContext, id: string): Promise<string> {
  requirePermission(ctx, "quotes.manage");
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    // Verrou : deux clics simultanés ne créent pas deux factures.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Quote" WHERE "id" = ${id} AND "companyId" = ${ctx.companyId} FOR UPDATE`;
    if (!locked.length) throw notFound("Devis");
    const q = await tx.quote.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { position: "asc" } } } });
    if (!quoteRules.canConvert(q.status as QuoteStatus) || q.invoiceId)
      throw new AppError("CONFLICT", "Ce devis a déjà été converti ou ne peut pas l'être.");
    await assertInvoiceQuota(tx, ctx);
    const settings = await companySettings(tx, ctx.companyId);
    const today = todayISO();
    const invoice = await tx.invoice.create({
      data: {
        companyId: ctx.companyId,
        clientId: q.clientId,
        status: "DRAFT",
        issueDate: fromIso(today),
        dueDate: fromIso(addDays(today, settings.paymentTermsDays)),
        subtotal: q.subtotal,
        discountTotal: q.discountTotal,
        taxTotal: q.taxTotal,
        total: q.total,
        notes: q.notes,
        terms: q.terms,
        createdById: ctx.userId,
      },
    });
    await tx.invoiceLine.createMany({
      data: q.lines.map((l) => ({
        companyId: ctx.companyId,
        invoiceId: invoice.id,
        productId: l.productId,
        position: l.position,
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        taxRate: l.taxRate,
        subtotal: l.subtotal,
        taxAmount: l.taxAmount,
        total: l.total,
      })),
    });
    await tx.quote.update({ where: { id }, data: { status: "CONVERTED", invoiceId: invoice.id } });
    await audit(tx, ctx, "quote.convert", "Quote", id, `${q.number} -> facture ${invoice.id}`);
    return invoice.id;
  });
}

/* ================================================================== FACTURES */

async function assertInvoiceQuota(tx: Tx, ctx: TenantContext) {
  if (ctx.plan.maxInvoicesPerMonth === null) return;
  const count = await tx.invoice.count({
    where: { companyId: ctx.companyId, createdAt: { gte: startOfMonthUTC(todayISO()) } },
  });
  const limit = checkLimit(ctx.plan, "invoicesThisMonth", count);
  if (limit) throw new AppError("LIMIT", limit);
}

export type InvoiceFilter = "ALL" | "DRAFT" | "UNPAID" | "OVERDUE" | "PAID" | "CANCELLED";

export async function listInvoices(
  ctx: TenantContext,
  opts: { filter?: InvoiceFilter; q?: string; clientId?: string; page?: number } = {},
) {
  requirePermission(ctx, "invoices.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page);
  const today = todayISO();
  const filter = opts.filter ?? "ALL";
  const statusWhere: Prisma.InvoiceWhereInput =
    filter === "DRAFT"
      ? { status: "DRAFT" }
      : filter === "UNPAID"
        ? { status: { in: ["ISSUED", "PARTIALLY_PAID"] } }
        : filter === "OVERDUE"
          ? { status: { in: ["ISSUED", "PARTIALLY_PAID"] }, dueDate: { lt: fromIso(today) } }
          : filter === "PAID"
            ? { status: "PAID" }
            : filter === "CANCELLED"
              ? { status: "CANCELLED" }
              : {};
  const where: Prisma.InvoiceWhereInput = {
    companyId: ctx.companyId,
    ...statusWhere,
    ...(opts.clientId ? { clientId: opts.clientId } : {}),
    ...(opts.q
      ? {
          OR: [
            { number: { contains: opts.q, mode: "insensitive" } },
            { client: { name: { contains: opts.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.invoice.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      skip,
      take,
      include: { client: { select: { name: true } } },
    }),
    db.invoice.count({ where }),
  ]);
  return {
    items: rows.map((i) => {
      const totalCents = toCents(i.total);
      const paidCents = toCents(i.amountPaid);
      return {
        id: i.id,
        number: i.number,
        status: i.status as InvoiceStatus,
        displayStatus: displayInvoiceStatus(i.status as InvoiceStatus, toIso(i.dueDate), today) as InvoiceDisplayStatus,
        clientName: i.client.name,
        issueDate: toIso(i.issueDate)!,
        dueDate: toIso(i.dueDate),
        totalCents,
        paidCents,
        balanceCents: i.status === "CANCELLED" || i.status === "DRAFT" ? 0 : totalCents - paidCents,
      };
    }),
    total,
    page,
    pageSize,
  };
}

export async function getInvoice(ctx: TenantContext, id: string) {
  requirePermission(ctx, "invoices.view");
  const i = await db.invoice.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      client: { select: clientSelect },
      lines: { orderBy: { position: "asc" } },
      payments: { orderBy: { date: "desc" }, include: { createdBy: { select: { name: true } } } },
      quote: { select: { id: true, number: true } },
    },
  });
  if (!i) throw notFound("Facture");
  const totalCents = toCents(i.total);
  const paidCents = toCents(i.amountPaid);
  const view: DocumentView = {
    id: i.id,
    kind: "INVOICE",
    number: i.number,
    status: i.status,
    displayStatus: displayInvoiceStatus(i.status as InvoiceStatus, toIso(i.dueDate), todayISO()),
    issueDate: toIso(i.issueDate)!,
    secondaryDate: toIso(i.dueDate),
    client: i.client,
    lines: i.lines.map(lineView),
    subtotalCents: toCents(i.subtotal),
    discountCents: toCents(i.discountTotal),
    taxCents: toCents(i.taxTotal),
    totalCents,
    paidCents,
    balanceCents: i.status === "CANCELLED" ? 0 : totalCents - paidCents,
    notes: i.notes,
    terms: i.terms,
    linkedId: i.quote?.id ?? null,
    linkedNumber: i.quote?.number ?? null,
    createdAt: i.createdAt,
  };
  const payments = i.payments.map((p) => ({
    id: p.id,
    amountCents: toCents(p.amount),
    date: toIso(p.date)!,
    method: p.method,
    reference: p.reference,
    notes: p.notes,
    createdBy: p.createdBy?.name ?? null,
  }));
  return { invoice: view, payments };
}

export async function createInvoice(ctx: TenantContext, input: DocumentInput) {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    await assertInvoiceQuota(tx, ctx);
    await assertClient(tx, ctx, input.clientId);
    const settings = await companySettings(tx, ctx.companyId);
    const { data, totals } = await prepareLines(tx, ctx, input.lines);
    const invoice = await tx.invoice.create({
      data: {
        companyId: ctx.companyId,
        clientId: input.clientId,
        status: "DRAFT",
        issueDate: fromIso(input.issueDate),
        dueDate: fromIso(input.secondaryDate ?? addDays(input.issueDate, settings.paymentTermsDays)),
        notes: input.notes,
        terms: input.terms,
        createdById: ctx.userId,
        ...totals,
      },
    });
    await tx.invoiceLine.createMany({ data: data.map((l) => ({ ...l, invoiceId: invoice.id })) });
    return invoice;
  });
}

export async function updateInvoice(ctx: TenantContext, id: string, input: DocumentInput) {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!inv) throw notFound("Facture");
    if (!invoiceRules.canEdit(inv.status as InvoiceStatus))
      throw new AppError("CONFLICT", "Une facture émise ne peut plus être modifiée. Annulez-la et créez-en une nouvelle.");
    await assertClient(tx, ctx, input.clientId);
    const { data, totals } = await prepareLines(tx, ctx, input.lines);
    await tx.invoiceLine.deleteMany({ where: { companyId: ctx.companyId, invoiceId: id } });
    await tx.invoice.update({
      where: { id },
      data: {
        clientId: input.clientId,
        issueDate: fromIso(input.issueDate),
        dueDate: fromIsoOrNull(input.secondaryDate),
        notes: input.notes,
        terms: input.terms,
        ...totals,
      },
    });
    await tx.invoiceLine.createMany({ data: data.map((l) => ({ ...l, invoiceId: id })) });
  });
}

export async function deleteInvoice(ctx: TenantContext, id: string) {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { id, companyId: ctx.companyId }, include: { quote: true } });
    if (!inv) throw notFound("Facture");
    if (!invoiceRules.canDelete(inv.status as InvoiceStatus))
      throw new AppError("CONFLICT", "Seules les factures brouillon peuvent être supprimées. Annulez plutôt cette facture.");
    if (inv.quote) await tx.quote.update({ where: { id: inv.quote.id }, data: { status: "ACCEPTED", invoiceId: null } });
    await tx.invoice.deleteMany({ where: { id, companyId: ctx.companyId } });
    await audit(tx, ctx, "invoice.delete", "Invoice", id);
  });
}

/** Émet une facture : attribue le numéro définitif, fige le document et sort les produits du stock. */
export async function issueInvoice(ctx: TenantContext, id: string) {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status"::text AS "status" FROM "Invoice" WHERE "id" = ${id} AND "companyId" = ${ctx.companyId} FOR UPDATE`;
    if (!locked.length) throw notFound("Facture");
    if (!invoiceRules.canIssue(locked[0].status as InvoiceStatus))
      throw new AppError("CONFLICT", "Cette facture a déjà été émise.");
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id } });
    const settings = await companySettings(tx, ctx.companyId);
    const year = inv.issueDate.getUTCFullYear();
    const seq = await nextSequence(tx, ctx.companyId, "INVOICE", year);
    const number = formatDocumentNumber(settings.invoicePrefix, year, seq);
    const status = toCents(inv.total) <= 0 ? "PAID" : "ISSUED";
    await tx.invoice.update({ where: { id }, data: { number, status, issuedAt: new Date() } });
    await applyInvoiceStock(tx, ctx, id, "SALE");
    await audit(tx, ctx, "invoice.issue", "Invoice", id, number);
    return { number };
  });
}

export async function cancelInvoice(ctx: TenantContext, id: string) {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ status: string; amountPaid: string }[]>`
      SELECT "status"::text AS "status", "amountPaid"::text AS "amountPaid" FROM "Invoice"
      WHERE "id" = ${id} AND "companyId" = ${ctx.companyId} FOR UPDATE`;
    if (!locked.length) throw notFound("Facture");
    const status = locked[0].status as InvoiceStatus;
    if (!invoiceRules.canCancel(status, toCents(locked[0].amountPaid)))
      throw new AppError(
        "CONFLICT",
        status === "DRAFT"
          ? "Un brouillon se supprime, il ne s'annule pas."
          : "Impossible d'annuler une facture qui a déjà reçu des paiements. Supprimez d'abord les paiements.",
      );
    await tx.invoice.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await applyInvoiceStock(tx, ctx, id, "RETURN");
    await audit(tx, ctx, "invoice.cancel", "Invoice", id);
  });
}

/** Valeurs par défaut pour un nouveau document (dates, conditions, TVA). */
export async function documentDefaults(ctx: TenantContext, kind: "QUOTE" | "INVOICE") {
  const c = await db.company.findUniqueOrThrow({
    where: { id: ctx.companyId },
    select: { paymentTermsDays: true, quoteValidityDays: true, defaultTerms: true, defaultTaxRate: true },
  });
  const today = todayISO();
  return {
    issueDate: today,
    secondaryDate: addDays(today, kind === "QUOTE" ? c.quoteValidityDays : c.paymentTermsDays),
    terms: c.defaultTerms,
    defaultTaxRate: toNum(c.defaultTaxRate),
  };
}
