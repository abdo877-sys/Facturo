import { db } from "../db.ts";
import { AppError, notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit } from "../helpers.ts";
import { generateTemporaryPassword, hashPassword } from "../../domain/security.ts";
import { checkLimit } from "../../domain/plans.ts";
import { effectivePermissions, type Permission, type Role } from "../../domain/permissions.ts";

export async function listMembers(ctx: TenantContext) {
  requirePermission(ctx, "employees.manage");
  const rows = await db.membership.findMany({
    where: { companyId: ctx.companyId },
    include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true, mustChangePassword: true } } },
    orderBy: [{ active: "desc" }, { createdAt: "asc" }],
  });
  return rows.map((m) => ({
    id: m.id,
    userId: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role as Role,
    permissions: [...effectivePermissions(m.role as Role, m.permissions)],
    customPermissions: m.permissions,
    active: m.active,
    lastLoginAt: m.user.lastLoginAt,
    pendingPasswordChange: m.user.mustChangePassword,
    isSelf: m.userId === ctx.userId,
  }));
}

/**
 * Ajoute un employé. S'il n'a pas encore de compte, un compte est créé avec un mot de passe
 * temporaire (retourné une seule fois pour être transmis à l'employé), à changer à la première connexion.
 */
export async function addEmployee(
  ctx: TenantContext,
  input: { name: string; email: string; role: Exclude<Role, "OWNER">; permissions: Permission[] },
): Promise<{ temporaryPassword: string | null }> {
  requirePermission(ctx, "employees.manage");
  requireWritable(ctx);
  const activeCount = await db.membership.count({ where: { companyId: ctx.companyId, active: true } });
  const limit = checkLimit(ctx.plan, "users", activeCount);
  if (limit) throw new AppError("LIMIT", limit);

  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) {
    const already = await db.membership.findUnique({ where: { userId_companyId: { userId: existing.id, companyId: ctx.companyId } } });
    if (already) throw new AppError("CONFLICT", "Cette personne fait déjà partie de l'entreprise.", { email: "Déjà membre." });
  }
  const temporaryPassword = existing ? null : generateTemporaryPassword();
  const passwordHash = temporaryPassword ? await hashPassword(temporaryPassword) : null;

  await db.$transaction(async (tx) => {
    const user =
      existing ??
      (await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash: passwordHash!, mustChangePassword: true },
      }));
    const m = await tx.membership.create({
      data: {
        userId: user.id,
        companyId: ctx.companyId,
        role: input.role,
        permissions: input.role === "CUSTOM" ? input.permissions : [],
      },
    });
    await audit(tx, ctx, "employee.add", "Membership", m.id, `${input.email} (${input.role})`);
  });
  return { temporaryPassword };
}

export async function updateMember(
  ctx: TenantContext,
  input: { memberId: string; role: Exclude<Role, "OWNER">; permissions: Permission[]; active: boolean },
) {
  requirePermission(ctx, "employees.manage");
  requireWritable(ctx);
  const m = await db.membership.findFirst({ where: { id: input.memberId, companyId: ctx.companyId } });
  if (!m) throw notFound("Membre");
  if (m.role === "OWNER") throw new AppError("FORBIDDEN", "Le propriétaire de l'entreprise ne peut pas être modifié.");
  if (m.userId === ctx.userId) throw new AppError("FORBIDDEN", "Vous ne pouvez pas modifier vos propres droits.");
  if (input.active && !m.active) {
    const activeCount = await db.membership.count({ where: { companyId: ctx.companyId, active: true } });
    const limit = checkLimit(ctx.plan, "users", activeCount);
    if (limit) throw new AppError("LIMIT", limit);
  }
  await db.$transaction(async (tx) => {
    await tx.membership.update({
      where: { id: m.id },
      data: { role: input.role, permissions: input.role === "CUSTOM" ? input.permissions : [], active: input.active },
    });
    // Un membre désactivé perd immédiatement l'accès à cette entreprise.
    if (!input.active) await tx.session.deleteMany({ where: { userId: m.userId, companyId: ctx.companyId } });
    await audit(tx, ctx, "employee.update", "Membership", m.id, `${input.role} actif=${input.active}`);
  });
}

export async function removeMember(ctx: TenantContext, memberId: string) {
  requirePermission(ctx, "employees.manage");
  requireWritable(ctx);
  const m = await db.membership.findFirst({ where: { id: memberId, companyId: ctx.companyId } });
  if (!m) throw notFound("Membre");
  if (m.role === "OWNER") throw new AppError("FORBIDDEN", "Le propriétaire ne peut pas être retiré.");
  if (m.userId === ctx.userId) throw new AppError("FORBIDDEN", "Vous ne pouvez pas vous retirer vous-même.");
  await db.$transaction(async (tx) => {
    await tx.membership.delete({ where: { id: m.id } });
    await tx.session.deleteMany({ where: { userId: m.userId, companyId: ctx.companyId } });
    await audit(tx, ctx, "employee.remove", "Membership", m.id);
  });
}

/** Génère un nouveau mot de passe temporaire pour un employé qui ne s'est jamais connecté (ou l'a oublié). */
export async function resetEmployeePassword(ctx: TenantContext, memberId: string): Promise<string> {
  requirePermission(ctx, "employees.manage");
  requireWritable(ctx);
  const m = await db.membership.findFirst({ where: { id: memberId, companyId: ctx.companyId }, include: { user: true } });
  if (!m) throw notFound("Membre");
  if (m.role === "OWNER" || m.userId === ctx.userId) throw new AppError("FORBIDDEN", "Action non autorisée pour ce compte.");
  // Le compte ne doit appartenir qu'à cette entreprise : on ne touche pas au mot de passe d'un compte partagé.
  const others = await db.membership.count({ where: { userId: m.userId, companyId: { not: ctx.companyId } } });
  if (others > 0)
    throw new AppError("FORBIDDEN", "Ce compte est aussi utilisé dans une autre entreprise : la personne doit utiliser « Mot de passe oublié ».");
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: m.userId }, data: { passwordHash, mustChangePassword: true } });
    await tx.session.deleteMany({ where: { userId: m.userId } });
    await audit(tx, ctx, "employee.password_reset", "Membership", m.id);
  });
  return temporaryPassword;
}
