import type { Permission, Role } from "../domain/permissions.ts";
import type { AccessLevel, PlanLimits } from "../domain/plans.ts";
import { AppError, forbidden } from "./errors.ts";

/**
 * Contexte d'une requête authentifiée : qui agit, pour quelle entreprise, avec quels droits.
 * Il est construit côté serveur à partir du cookie de session (jamais à partir des données du formulaire),
 * puis passé à tous les services : c'est la clé de l'isolation entre entreprises.
 */
export type TenantContext = {
  userId: string;
  userName: string;
  companyId: string;
  companyName: string;
  membershipId: string;
  role: Role;
  permissions: Set<Permission>;
  currency: string;
  access: AccessLevel;
  plan: PlanLimits & { code: string; name: string };
};

export function requirePermission(ctx: TenantContext, permission: Permission): void {
  if (!ctx.permissions.has(permission)) throw forbidden();
}

/** Bloque les écritures quand l'abonnement est expiré, résilié ou suspendu. */
export function requireWritable(ctx: TenantContext): void {
  if (ctx.access === "readonly")
    throw new AppError(
      "READONLY",
      "Votre abonnement n'est plus actif : l'application est en lecture seule. Renouvelez-le depuis la page Abonnement.",
    );
}

export function requireStockModule(ctx: TenantContext): void {
  if (!ctx.plan.stockModule)
    throw new AppError("LIMIT", "La gestion des stocks n'est pas incluse dans votre formule.");
}
