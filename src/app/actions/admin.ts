"use server";

import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { adminPlanSchema, adminSubscriptionPaymentSchema, adminSubscriptionSchema } from "@/lib/domain/schemas.ts";
import {
  adminRecordSubscriptionPayment,
  adminUpdatePlan,
  adminUpdateSubscription,
} from "@/lib/server/services/billing.ts";
import { formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requirePlatformAdminSession } from "@/lib/server/session.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";

async function actor() {
  const s = await requirePlatformAdminSession();
  return { id: s.user.id, isPlatformAdmin: s.user.isPlatformAdmin };
}

export async function adminSubscriptionAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor();
  const parsed = parse(adminSubscriptionSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await adminUpdateSubscription(a, parsed.data);
    revalidatePath(`/admin/entreprises/${parsed.data.companyId}`);
    return { ok: true, message: "Abonnement mis à jour." };
  });
}

export async function adminPaymentAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor();
  const parsed = parse(adminSubscriptionPaymentSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    const { currentPeriodEnd } = await adminRecordSubscriptionPayment(a, parsed.data);
    revalidatePath(`/admin/entreprises/${parsed.data.companyId}`);
    return { ok: true, message: `Paiement enregistré. L'abonnement est actif jusqu'au ${formatDateFR(currentPeriodEnd)}.` };
  });
}

export async function adminPlanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor();
  const parsed = parse(adminPlanSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await adminUpdatePlan(a, parsed.data);
    revalidatePath("/admin/formules");
    revalidatePath("/");
    return { ok: true, message: `Formule « ${parsed.data.name} » enregistrée.` };
  });
}
