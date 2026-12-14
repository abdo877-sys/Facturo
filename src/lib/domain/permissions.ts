/**
 * Rôles et permissions au sein d'une entreprise.
 * Chaque membre a un rôle ; le rôle CUSTOM utilise une liste de permissions choisie par le propriétaire.
 */
export const PERMISSIONS = [
  "clients.view",
  "clients.manage",
  "products.view",
  "products.manage",
  "quotes.view",
  "quotes.manage",
  "invoices.view",
  "invoices.manage",
  "payments.manage",
  "expenses.view",
  "expenses.manage",
  "stock.view",
  "stock.manage",
  "reports.view",
  "employees.manage",
  "settings.manage",
  "billing.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  "clients.view": "Voir les clients",
  "clients.manage": "Gérer les clients",
  "products.view": "Voir les produits et services",
  "products.manage": "Gérer les produits et services",
  "quotes.view": "Voir les devis",
  "quotes.manage": "Créer et modifier les devis",
  "invoices.view": "Voir les factures",
  "invoices.manage": "Créer et modifier les factures",
  "payments.manage": "Enregistrer les paiements",
  "expenses.view": "Voir les dépenses",
  "expenses.manage": "Gérer les dépenses",
  "stock.view": "Voir les stocks",
  "stock.manage": "Gérer les stocks",
  "reports.view": "Voir le tableau de bord financier",
  "employees.manage": "Gérer les employés",
  "settings.manage": "Modifier les paramètres de l'entreprise",
  "billing.manage": "Gérer l'abonnement",
};

export type Role = "OWNER" | "ADMIN" | "ACCOUNTANT" | "SALES" | "STOCK_KEEPER" | "CUSTOM";

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Propriétaire",
  ADMIN: "Administrateur",
  ACCOUNTANT: "Comptable",
  SALES: "Commercial",
  STOCK_KEEPER: "Magasinier",
  CUSTOM: "Personnalisé",
};

const ALL = [...PERMISSIONS] as Permission[];

export const ROLE_PERMISSIONS: Record<Exclude<Role, "CUSTOM">, Permission[]> = {
  OWNER: ALL,
  ADMIN: ALL.filter((p) => p !== "billing.manage"),
  ACCOUNTANT: [
    "clients.view",
    "products.view",
    "quotes.view",
    "invoices.view",
    "invoices.manage",
    "payments.manage",
    "expenses.view",
    "expenses.manage",
    "stock.view",
    "reports.view",
  ],
  SALES: [
    "clients.view",
    "clients.manage",
    "products.view",
    "quotes.view",
    "quotes.manage",
    "invoices.view",
    "invoices.manage",
    "payments.manage",
    "stock.view",
  ],
  STOCK_KEEPER: ["products.view", "products.manage", "stock.view", "stock.manage"],
};

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** Permissions effectives d'un membre. Une permission « manage » implique la permission « view » correspondante. */
export function effectivePermissions(role: Role, customPermissions: readonly string[] = []): Set<Permission> {
  const base = role === "CUSTOM" ? customPermissions.filter(isPermission) : ROLE_PERMISSIONS[role];
  const set = new Set<Permission>(base);
  for (const p of base) {
    if (p.endsWith(".manage")) {
      const view = p.replace(".manage", ".view");
      if (isPermission(view)) set.add(view);
    }
  }
  return set;
}

export function can(permissions: Set<Permission>, permission: Permission): boolean {
  return permissions.has(permission);
}

/** Rôles qu'un membre peut attribuer : personne ne peut créer un autre propriétaire. */
export function assignableRoles(): Role[] {
  return ["ADMIN", "ACCOUNTANT", "SALES", "STOCK_KEEPER", "CUSTOM"];
}
