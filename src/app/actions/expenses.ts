"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { expenseSchema } from "@/lib/domain/schemas.ts";
import { createExpense, deleteExpense, updateExpense } from "@/lib/server/services/expenses.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function saveExpenseAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("expenses.manage");
  const parsed = parse(expenseSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  const isEdit = Boolean(fd.get("id"));
  const res = await runAction(async () => {
    if (isEdit) await updateExpense(ctx, formId(fd), parsed.data);
    else await createExpense(ctx, parsed.data);
  });
  if (!res?.ok) return res;
  revalidatePath("/app/depenses");
  redirect(`/app/depenses?mois=${parsed.data.date.slice(0, 7)}`);
}

export async function deleteExpenseAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("expenses.manage");
  return runAction(async () => {
    await deleteExpense(ctx, formId(fd));
    revalidatePath("/app/depenses");
    return { ok: true, message: "Dépense supprimée." };
  });
}
