"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { productSchema, stockMovementSchema } from "@/lib/domain/schemas.ts";
import { createProduct, deleteProduct, setProductArchived, updateProduct } from "@/lib/server/services/products.ts";
import { adjustStock } from "@/lib/server/services/stock.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function saveProductAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("products.manage");
  const parsed = parse(productSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  const isEdit = Boolean(fd.get("id"));
  const res = await runAction(async () => {
    if (isEdit) await updateProduct(ctx, formId(fd), parsed.data);
    else await createProduct(ctx, parsed.data);
  });
  if (!res?.ok) return res;
  revalidatePath("/app/produits");
  redirect(isEdit ? "/app/produits?modifie=1" : "/app/produits?cree=1");
}

export async function archiveProductAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("products.manage");
  return runAction(async () => {
    const archived = fd.get("archived") === "1";
    await setProductArchived(ctx, formId(fd), archived);
    revalidatePath("/app/produits");
    return { ok: true, message: archived ? "Article archivé." : "Article réactivé." };
  });
}

export async function deleteProductAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("products.manage");
  const res = await runAction(() => deleteProduct(ctx, formId(fd)));
  if (!res?.ok) return res;
  revalidatePath("/app/produits");
  redirect("/app/produits?supprime=1");
}

export async function stockMovementAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("stock.manage");
  const parsed = parse(stockMovementSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await adjustStock(ctx, parsed.data);
    revalidatePath("/app/stock");
    return { ok: true, message: "Mouvement de stock enregistré." };
  });
}
