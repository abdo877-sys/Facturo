import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, buildTenantContext, resolveSession } from "./services/auth.ts";
import type { Permission } from "../domain/permissions.ts";
import type { TenantContext } from "./context.ts";

/**
 * Accès à la session depuis les pages, les actions serveur et les routes API (spécifique à Next.js).
 * Le contexte entreprise est TOUJOURS déduit du cookie de session, jamais d'un paramètre envoyé par le navigateur.
 */

export const getSession = cache(async () => {
  const jar = await cookies();
  return resolveSession(jar.get(SESSION_COOKIE)?.value);
});

export type CurrentSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Utilisateur connecté, sinon redirection vers la page de connexion. */
export async function requireUser(): Promise<CurrentSession> {
  const s = await getSession();
  if (!s) redirect("/connexion");
  return s;
}

const getTenantFor = cache(async (userId: string, companyId: string | null) => buildTenantContext(userId, companyId));

/**
 * Utilisateur connecté + entreprise active (+ permission éventuelle).
 * - mot de passe temporaire → changement obligatoire ;
 * - aucune entreprise → console d'administration (administrateur plateforme) ou message d'erreur ;
 * - permission manquante → retour au tableau de bord avec un message.
 */
export async function requireTenant(permission?: Permission): Promise<{ session: CurrentSession; ctx: TenantContext }> {
  const session = await requireUser();
  if (session.user.mustChangePassword) redirect("/compte?obligatoire=1");
  const ctx = await getTenantFor(session.userId, session.companyId);
  if (!ctx) redirect(session.user.isPlatformAdmin ? "/admin" : "/connexion?erreur=aucune-entreprise");
  if (permission && !ctx.permissions.has(permission)) redirect("/app?refus=1");
  return { session, ctx };
}

/** Administrateur de la plateforme Facturo (interface /admin). */
export async function requirePlatformAdminSession(): Promise<CurrentSession> {
  const session = await requireUser();
  if (!session.user.isPlatformAdmin) redirect("/app");
  return session;
}

/** Variante pour les routes API : renvoie null au lieu de rediriger (la route répond alors 401). */
export async function tenantForApi(): Promise<TenantContext | null> {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) return null;
  return getTenantFor(session.userId, session.companyId);
}
