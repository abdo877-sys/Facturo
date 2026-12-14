"use server";

import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { employeeSchema, memberUpdateSchema } from "@/lib/domain/schemas.ts";
import { addEmployee, removeMember, resetEmployeePassword, updateMember } from "@/lib/server/services/employees.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

export async function addEmployeeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("employees.manage");
  const parsed = parse(employeeSchema, formToObject(fd, ["permissions"]));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    const { temporaryPassword } = await addEmployee(ctx, { ...parsed.data, email: parsed.data.email.toLowerCase() });
    revalidatePath("/app/employes");
    return temporaryPassword
      ? {
          ok: true,
          message: `Compte créé pour ${parsed.data.email}. Transmettez-lui ce mot de passe temporaire : il devra le changer à sa première connexion. Il ne sera plus affiché.`,
          secret: temporaryPassword,
        }
      : { ok: true, message: `${parsed.data.email} avait déjà un compte Facturo : il a été ajouté à votre entreprise.` };
  });
}

export async function updateMemberAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("employees.manage");
  const parsed = parse(memberUpdateSchema, formToObject(fd, ["permissions"]));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    await updateMember(ctx, parsed.data);
    revalidatePath("/app/employes");
    return { ok: true, message: "Droits mis à jour." };
  });
}

export async function removeMemberAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("employees.manage");
  return runAction(async () => {
    await removeMember(ctx, formId(fd));
    revalidatePath("/app/employes");
    return { ok: true, message: "Membre retiré de l'entreprise." };
  });
}

export async function resetEmployeePasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("employees.manage");
  return runAction(async () => {
    const temporaryPassword = await resetEmployeePassword(ctx, formId(fd));
    return {
      ok: true,
      message: "Nouveau mot de passe temporaire (à transmettre à l'employé, il ne sera plus affiché) :",
      secret: temporaryPassword,
    };
  });
}
