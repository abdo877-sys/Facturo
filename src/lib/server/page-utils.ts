import { notFound } from "next/navigation";
import { isAppError } from "./errors.ts";
import type { TenantContext } from "./context.ts";
import { clientOptions } from "./services/clients.ts";
import { productOptions } from "./services/products.ts";
import { documentDefaults } from "./services/documents.ts";

/** Transforme une erreur « introuvable » d'un service en page 404 (y compris pour les données d'une autre entreprise). */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (e) {
    if (isAppError(e) && e.code === "NOT_FOUND") notFound();
    throw e;
  }
}

export function pageParam(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Données nécessaires à l'éditeur de devis et de factures. */
export async function editorOptions(ctx: TenantContext, kind: "QUOTE" | "INVOICE") {
  const [clients, products, defaults] = await Promise.all([
    ctx.permissions.has("clients.view") ? clientOptions(ctx) : Promise.resolve([]),
    ctx.permissions.has("products.view") ? productOptions(ctx) : Promise.resolve([]),
    documentDefaults(ctx, kind),
  ]);
  return {
    clients,
    products: products.map((p) => ({ id: p.id, name: p.name, unitPriceCents: p.unitPriceCents, taxRate: p.taxRate, unit: p.unit, type: p.type })),
    defaults,
  };
}
