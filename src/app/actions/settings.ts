"use server";

import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { settingsSchema } from "@/lib/domain/schemas.ts";
import { MAX_LOGO_BYTES, removeLogo, updateLogo, updateSettings } from "@/lib/server/services/settings.ts";
import { formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function saveSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("settings.manage");
  const parsed = parse(settingsSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await updateSettings(ctx, parsed.data);
    revalidatePath("/app", "layout");
    return { ok: true, message: "Paramètres enregistrés." };
  });
}

export async function uploadLogoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("settings.manage");
  const file = fd.get("logo");
  if (!(file instanceof File) || file.size === 0) return invalid({ logo: "Choisissez une image PNG ou JPEG." });
  if (file.size > MAX_LOGO_BYTES) return invalid({ logo: "L'image dépasse 300 Ko." });
  return runAction(async () => {
    await updateLogo(ctx, new Uint8Array(await file.arrayBuffer()));
    revalidatePath("/app/parametres");
    return { ok: true, message: "Logo mis à jour." };
  });
}

export async function removeLogoAction(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("settings.manage");
  return runAction(async () => {
    await removeLogo(ctx);
    revalidatePath("/app/parametres");
    return { ok: true, message: "Logo supprimé." };
  });
}
