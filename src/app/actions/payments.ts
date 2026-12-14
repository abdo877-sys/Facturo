"use server";

import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { paymentSchema } from "@/lib/domain/schemas.ts";
import { deletePayment, recordPayment } from "@/lib/server/services/payments.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function recordPaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("payments.manage");
  const parsed = parse(paymentSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await recordPayment(ctx, parsed.data);
    revalidatePath(`/app/factures/${parsed.data.invoiceId}`);
    revalidatePath("/app/paiements");
    return { ok: true, message: "Paiement enregistré." };
  });
}

export async function deletePaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("payments.manage");
  return runAction(async () => {
    await deletePayment(ctx, formId(fd));
    revalidatePath("/app/factures");
    revalidatePath("/app/paiements");
    return { ok: true, message: "Paiement supprimé." };
  });
}
