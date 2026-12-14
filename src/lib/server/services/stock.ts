import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireStockModule, requireWritable, type TenantContext } from "../context.ts";
import { pageArgs, toNum, type Tx } from "../helpers.ts";
import { toProductView } from "./products.ts";

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export async function stockOverview(ctx: TenantContext) {
  requirePermission(ctx, "stock.view");
  const rows = await db.product.findMany({
    where: { companyId: ctx.companyId, trackStock: true, archived: false },
    orderBy: { name: "asc" },
    take: 2000,
  });
  const products = rows.map(toProductView);
  const valueCents = products.reduce((s, p) => s + Math.round(Math.max(p.stockQty, 0) * p.purchasePriceCents), 0);
  const low = products.filter((p) => p.lowStockThreshold > 0 && p.stockQty <= p.lowStockThreshold);
  return { products, valueCents, lowCount: low.length };
}

export async function listMovements(ctx: TenantContext, opts: { productId?: string; page?: number } = {}) {
  requirePermission(ctx, "stock.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page, 30);
  const where = { companyId: ctx.companyId, ...(opts.productId ? { productId: opts.productId } : {}) };
  const [rows, total] = await Promise.all([
    db.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: { product: { select: { name: true, unit: true } }, user: { select: { name: true } } },
    }),
    db.stockMovement.count({ where }),
  ]);
  return {
    items: rows.map((m) => ({
      id: m.id,
      type: m.type,
      quantity: toNum(m.quantity),
      balanceAfter: toNum(m.balanceAfter),
      reason: m.reason,
      productName: m.product.name,
      unit: m.product.unit,
      userName: m.user?.name ?? null,
      invoiceId: m.invoiceId,
      createdAt: m.createdAt,
    })),
    total,
    page,
    pageSize,
  };
}

/**
 * Mouvement manuel : entrée (IN), sortie (OUT) ou inventaire (ADJUSTMENT = nouvelle quantité absolue).
 * La ligne produit est verrouillée (FOR UPDATE) pour éviter les écarts en cas de saisies simultanées.
 */
export async function adjustStock(
  ctx: TenantContext,
  input: { productId: string; type: "IN" | "OUT" | "ADJUSTMENT"; quantity: number; reason: string | null },
) {
  requirePermission(ctx, "stock.manage");
  requireWritable(ctx);
  requireStockModule(ctx);
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ stockQty: string; trackStock: boolean }[]>`
      SELECT "stockQty"::text AS "stockQty", "trackStock" FROM "Product"
      WHERE "id" = ${input.productId} AND "companyId" = ${ctx.companyId}
      FOR UPDATE`;
    if (locked.length === 0) throw notFound("Produit");
    if (!locked[0].trackStock) throw new AppError("VALIDATION", "Le suivi de stock n'est pas activé pour ce produit.");
    const current = Number(locked[0].stockQty);
    let delta: number;
    if (input.type === "IN") delta = input.quantity;
    else if (input.type === "OUT") delta = -input.quantity;
    else delta = input.quantity - current;
    if (input.type !== "ADJUSTMENT" && input.quantity <= 0)
      throw new AppError("VALIDATION", "La quantité doit être supérieure à zéro.", { quantity: "La quantité doit être supérieure à zéro." });
    const after = round3(current + delta);
    if (after < 0)
      throw new AppError("VALIDATION", `Stock insuffisant : il reste ${current} unité(s).`, {
        quantity: `Stock insuffisant : il reste ${current} unité(s).`,
      });
    await tx.product.update({ where: { id: input.productId }, data: { stockQty: after } });
    await tx.stockMovement.create({
      data: {
        companyId: ctx.companyId,
        productId: input.productId,
        type: input.type,
        quantity: round3(delta),
        balanceAfter: after,
        reason: input.reason,
        userId: ctx.userId,
      },
    });
    return { balanceAfter: after };
  });
}

/**
 * Sorties de stock à l'émission d'une facture (SALE) ou retours à son annulation (RETURN).
 * Seuls les produits dont le suivi de stock est activé sont concernés.
 * Une vente peut rendre le stock négatif (vente avant réception) : une alerte le signale.
 */
export async function applyInvoiceStock(
  tx: Tx,
  ctx: TenantContext,
  invoiceId: string,
  direction: "SALE" | "RETURN",
) {
  if (!ctx.plan.stockModule) return;
  const lines = await tx.invoiceLine.findMany({
    where: { companyId: ctx.companyId, invoiceId, productId: { not: null } },
    select: { productId: true, quantity: true },
  });
  const qtyByProduct = new Map<string, number>();
  for (const l of lines) qtyByProduct.set(l.productId!, (qtyByProduct.get(l.productId!) ?? 0) + toNum(l.quantity));

  // Ordre déterministe pour éviter les interblocages entre transactions concurrentes.
  for (const productId of [...qtyByProduct.keys()].sort()) {
    const qty = qtyByProduct.get(productId)!;
    const locked = await tx.$queryRaw<{ stockQty: string; trackStock: boolean }[]>`
      SELECT "stockQty"::text AS "stockQty", "trackStock" FROM "Product"
      WHERE "id" = ${productId} AND "companyId" = ${ctx.companyId}
      FOR UPDATE`;
    if (locked.length === 0 || !locked[0].trackStock) continue;
    const delta = direction === "SALE" ? -qty : qty;
    const after = round3(Number(locked[0].stockQty) + delta);
    await tx.product.update({ where: { id: productId }, data: { stockQty: after } });
    await tx.stockMovement.create({
      data: {
        companyId: ctx.companyId,
        productId,
        type: direction,
        quantity: round3(delta),
        balanceAfter: after,
        reason: direction === "SALE" ? "Vente (facture émise)" : "Retour (facture annulée)",
        invoiceId,
        userId: ctx.userId,
      },
    });
  }
}
