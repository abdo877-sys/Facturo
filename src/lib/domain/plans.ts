import { daysBetween } from "./dates.ts";

/**
 * Formules d'abonnement. Les valeurs ci-dessous servent à initialiser la base
 * (seed) ; l'administrateur de la plateforme peut ensuite modifier prix et limites.
 * `null` = illimité.
 */
export type PlanLimits = {
  maxUsers: number | null;
  maxInvoicesPerMonth: number | null;
  maxProducts: number | null;
  stockModule: boolean;
  emailReminders: boolean;
};

export type PlanDefinition = PlanLimits & {
  code: "ESSENTIEL" | "PRO" | "ENTREPRISE";
  name: string;
  description: string;
  priceMonthlyCents: number; // en DJF × 100
};

export const DEFAULT_PLANS: PlanDefinition[] = [
  {
    code: "ESSENTIEL",
    name: "Essentiel",
    description: "Pour les freelances et petits commerces qui démarrent.",
    priceMonthlyCents: 5_000_00,
    maxUsers: 1,
    maxInvoicesPerMonth: 30,
    maxProducts: 50,
    stockModule: false,
    emailReminders: false,
  },
  {
    code: "PRO",
    name: "Pro",
    description: "Pour les PME avec une petite équipe et un stock à suivre.",
    priceMonthlyCents: 15_000_00,
    maxUsers: 5,
    maxInvoicesPerMonth: null,
    maxProducts: 1000,
    stockModule: true,
    emailReminders: true,
  },
  {
    code: "ENTREPRISE",
    name: "Entreprise",
    description: "Pour les entreprises structurées, sans limite.",
    priceMonthlyCents: 35_000_00,
    maxUsers: null,
    maxInvoicesPerMonth: null,
    maxProducts: null,
    stockModule: true,
    emailReminders: true,
  },
];

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;

export type SubscriptionStatus = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "SUSPENDED";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  TRIALING: "Essai gratuit",
  ACTIVE: "Actif",
  PAST_DUE: "Paiement en attente",
  CANCELLED: "Résilié",
  SUSPENDED: "Suspendu",
};

export type AccessLevel = "full" | "grace" | "readonly";

/**
 * Niveau d'accès d'une entreprise selon son abonnement :
 * - full : tout est permis ;
 * - grace : période échue depuis moins de GRACE_DAYS jours, tout est permis avec un avertissement ;
 * - readonly : consultation seulement (abonnement expiré, résilié ou suspendu).
 */
export function accessLevel(
  sub: { status: SubscriptionStatus; currentPeriodEnd: string },
  todayIso: string,
): AccessLevel {
  if (sub.status === "SUSPENDED" || sub.status === "CANCELLED") return "readonly";
  if (todayIso <= sub.currentPeriodEnd) return "full";
  const late = daysBetween(sub.currentPeriodEnd, todayIso);
  return late <= GRACE_DAYS ? "grace" : "readonly";
}

export type LimitKind = "users" | "invoicesThisMonth" | "products";

/** Vérifie si une création supplémentaire dépasse la limite de la formule. Retourne un message d'erreur ou null. */
export function checkLimit(limits: PlanLimits, kind: LimitKind, currentCount: number): string | null {
  const max =
    kind === "users" ? limits.maxUsers : kind === "products" ? limits.maxProducts : limits.maxInvoicesPerMonth;
  if (max === null || currentCount < max) return null;
  const what =
    kind === "users"
      ? `${max} utilisateur(s)`
      : kind === "products"
        ? `${max} produits et services`
        : `${max} factures par mois`;
  return `Votre formule est limitée à ${what}. Passez à une formule supérieure pour continuer.`;
}
