import { db } from "../db.ts";
import { AppError } from "../errors.ts";
import { audit } from "../helpers.ts";
import type { TenantContext } from "../context.ts";
import {
  generateToken,
  hashPassword,
  hashToken,
  isRateLimited,
  passwordPolicyError,
  verifyPassword,
} from "../../domain/security.ts";
import { effectivePermissions, type Role } from "../../domain/permissions.ts";
import { accessLevel, TRIAL_DAYS, type SubscriptionStatus } from "../../domain/plans.ts";
import { addDays, dateToISO, isoToDate, todayISO } from "../../domain/dates.ts";

export const SESSION_COOKIE = "facturo_session";
export const SESSION_DAYS = 30;
const RESET_TOKEN_MINUTES = 60;

/* ---------------------------------------------------------------- Inscription */

export async function signup(input: { companyName: string; name: string; email: string; password: string }) {
  const policy = passwordPolicyError(input.password);
  if (policy) throw new AppError("VALIDATION", policy, { password: policy });

  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing)
    throw new AppError("CONFLICT", "Un compte existe déjà avec cette adresse e-mail.", {
      email: "Un compte existe déjà avec cette adresse e-mail.",
    });

  const plan = await db.plan.findFirst({ where: { code: "PRO" } }) ?? (await db.plan.findFirst({ orderBy: { sortOrder: "asc" } }));
  if (!plan) throw new Error("Aucune formule d'abonnement en base : lancez `npm run db:seed`.");

  const passwordHash = await hashPassword(input.password);
  const today = todayISO();

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email: input.email, name: input.name, passwordHash } });
    const company = await tx.company.create({ data: { name: input.companyName, email: input.email } });
    await tx.membership.create({ data: { userId: user.id, companyId: company.id, role: "OWNER" } });
    await tx.subscription.create({
      data: {
        companyId: company.id,
        planId: plan.id,
        status: "TRIALING",
        currentPeriodEnd: isoToDate(addDays(today, TRIAL_DAYS)),
      },
    });
    await audit(tx, { companyId: company.id, userId: user.id }, "signup", "Company", company.id);
    return { userId: user.id, companyId: company.id };
  });
}

/* ---------------------------------------------------------------- Connexion */

const GENERIC_LOGIN_ERROR = "Adresse e-mail ou mot de passe incorrect.";

export async function authenticate(email: string, password: string, ip: string | null) {
  const since = new Date(Date.now() - 15 * 60_000);
  const failures = await db.loginAttempt.findMany({
    where: { email, success: false, createdAt: { gt: since } },
    select: { createdAt: true },
  });
  if (isRateLimited(failures.map((f) => f.createdAt), new Date()))
    throw new AppError("FORBIDDEN", "Trop de tentatives de connexion. Réessayez dans 15 minutes.");

  const user = await db.user.findUnique({ where: { email } });
  // On vérifie un hash même si l'utilisateur n'existe pas, pour ne pas révéler son existence par le temps de réponse.
  const valid = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");

  await db.loginAttempt.create({ data: { email, ip, success: Boolean(user && valid) } });
  if (!user || !valid) throw new AppError("UNAUTHENTICATED", GENERIC_LOGIN_ERROR);

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return user;
}

export async function createSession(userId: string, meta: { userAgent?: string | null; ip?: string | null } = {}) {
  const membership = await db.membership.findFirst({
    where: { userId, active: true },
    orderBy: { createdAt: "asc" },
  });
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      companyId: membership?.companyId ?? null,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ip: meta.ip ?? null,
    },
  });
  return { token, expiresAt };
}

export async function resolveSession(token: string | undefined | null) {
  if (!token || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return session;
}

export async function deleteSession(token: string | undefined | null) {
  if (!token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Change l'entreprise active d'une session (si l'utilisateur en est bien membre actif). */
export async function switchCompany(sessionId: string, userId: string, companyId: string) {
  const m = await db.membership.findFirst({ where: { userId, companyId, active: true } });
  if (!m) throw new AppError("FORBIDDEN", "Vous n'êtes pas membre de cette entreprise.");
  await db.session.update({ where: { id: sessionId }, data: { companyId } });
}

/**
 * Construit le contexte « entreprise » d'un utilisateur connecté.
 * Retourne null si l'utilisateur n'a aucune entreprise active.
 */
export async function buildTenantContext(userId: string, preferredCompanyId: string | null): Promise<TenantContext | null> {
  const memberships = await db.membership.findMany({
    where: { userId, active: true },
    include: { company: { include: { subscription: { include: { plan: true } } } }, user: true },
    orderBy: { createdAt: "asc" },
  });
  const m = memberships.find((x) => x.companyId === preferredCompanyId) ?? memberships[0];
  if (!m) return null;

  const sub = m.company.subscription;
  const today = todayISO();
  const access = sub
    ? accessLevel({ status: sub.status as SubscriptionStatus, currentPeriodEnd: dateToISO(sub.currentPeriodEnd) }, today)
    : "readonly";
  const plan = sub?.plan;

  return {
    userId,
    userName: m.user.name,
    companyId: m.companyId,
    companyName: m.company.name,
    membershipId: m.id,
    role: m.role as Role,
    permissions: effectivePermissions(m.role as Role, m.permissions),
    currency: m.company.currency,
    access,
    // null = illimité pour une formule existante ; sans formule, l'entreprise est en lecture seule (limites à 0).
    plan: plan
      ? {
          code: plan.code,
          name: plan.name,
          maxUsers: plan.maxUsers,
          maxInvoicesPerMonth: plan.maxInvoicesPerMonth,
          maxProducts: plan.maxProducts,
          stockModule: plan.stockModule,
          emailReminders: plan.emailReminders,
        }
      : { code: "AUCUNE", name: "Aucune", maxUsers: 1, maxInvoicesPerMonth: 0, maxProducts: 0, stockModule: false, emailReminders: false },
  };
}

export async function listUserCompanies(userId: string) {
  const ms = await db.membership.findMany({
    where: { userId, active: true },
    include: { company: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  return ms.map((m) => ({ id: m.company.id, name: m.company.name }));
}

/* ---------------------------------------------------------------- Mot de passe */

/**
 * Crée un lien de réinitialisation. Retourne le jeton en clair (à envoyer par e-mail)
 * ou null si l'adresse est inconnue — l'appelant affiche le même message dans les deux cas.
 */
export async function requestPasswordReset(email: string): Promise<{ token: string; name: string } | null> {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) return null;
  const token = generateToken();
  await db.passwordResetToken.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
    },
  });
  return { token, name: user.name };
}

export async function resetPassword(token: string, password: string) {
  const policy = passwordPolicyError(password);
  if (policy) throw new AppError("VALIDATION", policy, { password: policy });
  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date())
    throw new AppError("VALIDATION", "Ce lien de réinitialisation est invalide ou a expiré. Faites une nouvelle demande.");
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: record.userId }, data: { passwordHash, mustChangePassword: false } });
    await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    // Déconnecte toutes les sessions existantes.
    await tx.session.deleteMany({ where: { userId: record.userId } });
    await audit(tx, { companyId: null, userId: record.userId }, "password_reset", "User", record.userId);
  });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string, keepSessionId?: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("UNAUTHENTICATED", "Session expirée.");
  if (!(await verifyPassword(currentPassword, user.passwordHash)))
    throw new AppError("VALIDATION", "Le mot de passe actuel est incorrect.", {
      currentPassword: "Le mot de passe actuel est incorrect.",
    });
  const policy = passwordPolicyError(newPassword);
  if (policy) throw new AppError("VALIDATION", policy, { password: policy });
  if (currentPassword === newPassword)
    throw new AppError("VALIDATION", "Choisissez un mot de passe différent de l'actuel.", {
      password: "Choisissez un mot de passe différent de l'actuel.",
    });
  const passwordHash = await hashPassword(newPassword);
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: false } }),
    db.session.deleteMany({ where: { userId, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) } }),
  ]);
}
