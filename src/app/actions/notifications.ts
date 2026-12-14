"use server";

import { revalidatePath } from "next/cache";
import { markAllNotificationsRead, markNotificationRead, refreshAlerts } from "@/lib/server/services/notifications.ts";
import { formId, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function markReadAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant();
  return runAction(async () => {
    await markNotificationRead(ctx, formId(fd));
    revalidatePath("/app", "layout");
  });
}

export async function markAllReadAction(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant();
  return runAction(async () => {
    await markAllNotificationsRead(ctx);
    revalidatePath("/app", "layout");
    return { ok: true, message: "Toutes les notifications sont marquées comme lues." };
  });
}

export async function refreshAlertsAction(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant();
  return runAction(async () => {
    const created = await refreshAlerts(ctx.companyId);
    revalidatePath("/app", "layout");
    return { ok: true, message: created ? `${created} nouvelle(s) alerte(s).` : "Aucune nouvelle alerte." };
  });
}
