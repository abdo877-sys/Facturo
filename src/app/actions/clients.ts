"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { clientSchema } from "@/lib/domain/schemas.ts";
import { createClient, deleteClient, setClientArchived, updateClient } from "@/lib/server/services/clients.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function saveClientAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("clients.manage");
  const parsed = parse(clientSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  let id = typeof fd.get("id") === "string" && fd.get("id") ? String(fd.get("id")) : null;
  const res = await runAction(async () => {
    if (id) await updateClient(ctx, formId(fd), parsed.data);
    else id = (await createClient(ctx, parsed.data)).id;
  });
  if (!res?.ok) return res;
  revalidatePath("/app/clients");
  redirect(`/app/clients/${id}`);
}

export async function archiveClientAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("clients.manage");
  return runAction(async () => {
    const archived = fd.get("archived") === "1";
    await setClientArchived(ctx, formId(fd), archived);
    revalidatePath("/app/clients");
    return { ok: true, message: archived ? "Client archivé." : "Client réactivé." };
  });
}

export async function deleteClientAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("clients.manage");
  const res = await runAction(() => deleteClient(ctx, formId(fd)));
  if (!res?.ok) return res;
  revalidatePath("/app/clients");
  redirect("/app/clients?supprime=1");
}
