import type { Prisma } from "@prisma/client";
import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, pageArgs, toCents } from "../helpers.ts";
import type { ClientInput } from "../../domain/schemas.ts";

export async function listClients(ctx: TenantContext, opts: { q?: string; archived?: boolean; page?: number } = {}) {
  requirePermission(ctx, "clients.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page);
  const where: Prisma.ClientWhereInput = {
    companyId: ctx.companyId,
    archived: opts.archived ?? false,
    ...(opts.q
      ? {
          OR: [
            { name: { contains: opts.q, mode: "insensitive" } },
            { email: { contains: opts.q, mode: "insensitive" } },
            { phone: { contains: opts.q } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.client.findMany({ where, orderBy: { name: "asc" }, skip, take }),
    db.client.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

/** Liste courte pour les sélecteurs (devis, factures). */
export async function clientOptions(ctx: TenantContext) {
  requirePermission(ctx, "clients.view");
  return db.client.findMany({
    where: { companyId: ctx.companyId, archived: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: 1000,
  });
}

export async function getClient(ctx: TenantContext, id: string) {
  requirePermission(ctx, "clients.view");
  const client = await db.client.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!client) throw notFound("Client");
  const invoices = await db.invoice.findMany({
    where: { companyId: ctx.companyId, clientId: id },
    orderBy: { issueDate: "desc" },
    take: 50,
    select: { id: true, number: true, status: true, issueDate: true, dueDate: true, total: true, amountPaid: true },
  });
  const active = invoices.filter((i) => i.status !== "DRAFT" && i.status !== "CANCELLED");
  const invoicedCents = active.reduce((s, i) => s + toCents(i.total), 0);
  const paidCents = active.reduce((s, i) => s + toCents(i.amountPaid), 0);
  return { client, invoices, stats: { invoicedCents, paidCents, balanceCents: invoicedCents - paidCents } };
}

export async function createClient(ctx: TenantContext, input: ClientInput) {
  requirePermission(ctx, "clients.manage");
  requireWritable(ctx);
  const client = await db.client.create({ data: { ...input, companyId: ctx.companyId } });
  return client;
}

export async function updateClient(ctx: TenantContext, id: string, input: ClientInput) {
  requirePermission(ctx, "clients.manage");
  requireWritable(ctx);
  // updateMany avec filtre companyId : impossible de modifier le client d'une autre entreprise.
  const res = await db.client.updateMany({ where: { id, companyId: ctx.companyId }, data: input });
  if (res.count === 0) throw notFound("Client");
}

export async function setClientArchived(ctx: TenantContext, id: string, archived: boolean) {
  requirePermission(ctx, "clients.manage");
  requireWritable(ctx);
  const res = await db.client.updateMany({ where: { id, companyId: ctx.companyId }, data: { archived } });
  if (res.count === 0) throw notFound("Client");
}

export async function deleteClient(ctx: TenantContext, id: string) {
  requirePermission(ctx, "clients.manage");
  requireWritable(ctx);
  const client = await db.client.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!client) throw notFound("Client");
  const [quotes, invoices] = await Promise.all([
    db.quote.count({ where: { companyId: ctx.companyId, clientId: id } }),
    db.invoice.count({ where: { companyId: ctx.companyId, clientId: id } }),
  ]);
  if (quotes + invoices > 0)
    throw new AppError("CONFLICT", "Ce client a des devis ou des factures : archivez-le plutôt que de le supprimer.");
  await db.$transaction(async (tx) => {
    await tx.client.deleteMany({ where: { id, companyId: ctx.companyId } });
    await audit(tx, ctx, "client.delete", "Client", id, client.name);
  });
}
