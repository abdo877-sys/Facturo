import type { Prisma, Product } from "@prisma/client";
import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, pageArgs, toCents, toDec, toNum } from "../helpers.ts";
import type { ProductInput } from "../../domain/schemas.ts";
import { checkLimit } from "../../domain/plans.ts";

export type ProductView = {
  id: string;
  type: "PRODUCT" | "SERVICE";
  name: string;
  sku: string | null;
  description: string | null;
  unit: string | null;
  unitPriceCents: number;
  purchasePriceCents: number;
  taxRate: number;
  trackStock: boolean;
  stockQty: number;
  lowStockThreshold: number;
  archived: boolean;
};

export function toProductView(p: Product): ProductView {
  return {
    id: p.id,
    type: p.type,
    name: p.name,
    sku: p.sku,
    description: p.description,
    unit: p.unit,
    unitPriceCents: toCents(p.unitPrice),
    purchasePriceCents: toCents(p.purchasePrice),
    taxRate: toNum(p.taxRate),
    trackStock: p.trackStock,
    stockQty: toNum(p.stockQty),
    lowStockThreshold: toNum(p.lowStockThreshold),
    archived: p.archived,
  };
}

export async function listProducts(
  ctx: TenantContext,
  opts: { q?: string; archived?: boolean; page?: number; type?: "PRODUCT" | "SERVICE" } = {},
) {
  requirePermission(ctx, "products.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page);
  const where: Prisma.ProductWhereInput = {
    companyId: ctx.companyId,
    archived: opts.archived ?? false,
    ...(opts.type ? { type: opts.type } : {}),
    ...(opts.q
      ? { OR: [{ name: { contains: opts.q, mode: "insensitive" } }, { sku: { contains: opts.q, mode: "insensitive" } }] }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.product.findMany({ where, orderBy: { name: "asc" }, skip, take }),
    db.product.count({ where }),
  ]);
  return { items: rows.map(toProductView), total, page, pageSize };
}

/** Catalogue pour l'éditeur de lignes des devis et factures. */
export async function productOptions(ctx: TenantContext) {
  requirePermission(ctx, "products.view");
  const rows = await db.product.findMany({
    where: { companyId: ctx.companyId, archived: false },
    orderBy: { name: "asc" },
    take: 2000,
  });
  return rows.map(toProductView);
}

export async function getProduct(ctx: TenantContext, id: string) {
  requirePermission(ctx, "products.view");
  const p = await db.product.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!p) throw notFound("Produit");
  return toProductView(p);
}

async function assertSkuFree(ctx: TenantContext, sku: string | null, exceptId?: string) {
  if (!sku) return;
  const other = await db.product.findFirst({
    where: { companyId: ctx.companyId, sku, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (other) throw new AppError("CONFLICT", "Cette référence est déjà utilisée.", { sku: "Cette référence est déjà utilisée." });
}

export async function createProduct(ctx: TenantContext, input: ProductInput) {
  requirePermission(ctx, "products.manage");
  requireWritable(ctx);
  const count = await db.product.count({ where: { companyId: ctx.companyId, archived: false } });
  const limit = checkLimit(ctx.plan, "products", count);
  if (limit) throw new AppError("LIMIT", limit);
  await assertSkuFree(ctx, input.sku);

  const trackStock = input.type === "PRODUCT" && input.trackStock && ctx.plan.stockModule;
  const initial = trackStock ? input.initialStock : 0;

  return db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        companyId: ctx.companyId,
        type: input.type,
        name: input.name,
        sku: input.sku,
        description: input.description,
        unit: input.unit,
        unitPrice: toDec(input.unitPrice),
        purchasePrice: toDec(input.purchasePrice),
        taxRate: input.taxRate,
        trackStock,
        stockQty: initial,
        lowStockThreshold: trackStock ? input.lowStockThreshold : 0,
      },
    });
    if (initial > 0) {
      await tx.stockMovement.create({
        data: {
          companyId: ctx.companyId,
          productId: product.id,
          type: "IN",
          quantity: initial,
          balanceAfter: initial,
          reason: "Stock initial",
          userId: ctx.userId,
        },
      });
    }
    return product;
  });
}

export async function updateProduct(ctx: TenantContext, id: string, input: ProductInput) {
  requirePermission(ctx, "products.manage");
  requireWritable(ctx);
  await assertSkuFree(ctx, input.sku, id);
  const trackStock = input.type === "PRODUCT" && input.trackStock && ctx.plan.stockModule;
  // La quantité en stock ne change que par des mouvements de stock (page Stock).
  const res = await db.product.updateMany({
    where: { id, companyId: ctx.companyId },
    data: {
      type: input.type,
      name: input.name,
      sku: input.sku,
      description: input.description,
      unit: input.unit,
      unitPrice: toDec(input.unitPrice),
      purchasePrice: toDec(input.purchasePrice),
      taxRate: input.taxRate,
      trackStock,
      lowStockThreshold: trackStock ? input.lowStockThreshold : 0,
    },
  });
  if (res.count === 0) throw notFound("Produit");
}

export async function setProductArchived(ctx: TenantContext, id: string, archived: boolean) {
  requirePermission(ctx, "products.manage");
  requireWritable(ctx);
  const res = await db.product.updateMany({ where: { id, companyId: ctx.companyId }, data: { archived } });
  if (res.count === 0) throw notFound("Produit");
}

export async function deleteProduct(ctx: TenantContext, id: string) {
  requirePermission(ctx, "products.manage");
  requireWritable(ctx);
  const p = await db.product.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!p) throw notFound("Produit");
  const used =
    (await db.invoiceLine.count({ where: { companyId: ctx.companyId, productId: id } })) +
    (await db.quoteLine.count({ where: { companyId: ctx.companyId, productId: id } }));
  if (used > 0)
    throw new AppError("CONFLICT", "Ce produit apparaît dans des devis ou factures : archivez-le plutôt que de le supprimer.");
  await db.$transaction(async (tx) => {
    await tx.product.deleteMany({ where: { id, companyId: ctx.companyId } });
    await audit(tx, ctx, "product.delete", "Product", id, p.name);
  });
}
