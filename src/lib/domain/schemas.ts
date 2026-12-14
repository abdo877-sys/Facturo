import { v, type Infer } from "./validation.ts";
import { CURRENCIES } from "./currencies.ts";
import { PERMISSIONS } from "./permissions.ts";

/* ---------- Authentification ---------- */

export const signupSchema = v.object({
  companyName: v.text({ max: 120, label: "Le nom de l'entreprise" }),
  name: v.text({ max: 100, label: "Votre nom" }),
  email: v.email(),
  password: v.text({ min: 8, max: 128, label: "Le mot de passe" }),
});

export const loginSchema = v.object({
  email: v.email(),
  password: v.text({ max: 128, label: "Le mot de passe" }),
});

export const forgotPasswordSchema = v.object({ email: v.email() });

export const resetPasswordSchema = v.object({
  token: v.text({ max: 200, label: "Le lien" }),
  password: v.text({ min: 8, max: 128, label: "Le mot de passe" }),
  confirm: v.text({ max: 128, label: "La confirmation" }),
});

export const changePasswordSchema = v.object({
  currentPassword: v.text({ max: 128, label: "Le mot de passe actuel" }),
  password: v.text({ min: 8, max: 128, label: "Le nouveau mot de passe" }),
  confirm: v.text({ max: 128, label: "La confirmation" }),
});

/* ---------- Clients ---------- */

export const clientSchema = v.object({
  type: v.oneOf(["COMPANY", "INDIVIDUAL"] as const, { defaultValue: "COMPANY" }),
  name: v.text({ max: 150, label: "Le nom" }),
  contactName: v.optionalText({ max: 120 }),
  email: v.optionalEmail(),
  phone: v.optionalText({ max: 40, label: "Le téléphone" }),
  address: v.optionalText({ max: 300, label: "L'adresse" }),
  city: v.optionalText({ max: 100 }),
  taxId: v.optionalText({ max: 50, label: "Le NIF" }),
  notes: v.optionalText({ max: 2000 }),
});
export type ClientInput = Infer<typeof clientSchema>;

/* ---------- Produits et services ---------- */

export const productSchema = v.object({
  type: v.oneOf(["PRODUCT", "SERVICE"] as const, { defaultValue: "PRODUCT" }),
  name: v.text({ max: 150, label: "Le nom" }),
  sku: v.optionalText({ max: 50, label: "La référence" }),
  description: v.optionalText({ max: 1000 }),
  unit: v.optionalText({ max: 20, label: "L'unité" }),
  unitPrice: v.money({ label: "Le prix de vente" }),
  purchasePrice: v.money({ label: "Le prix d'achat" }),
  taxRate: v.number({ min: 0, max: 100, decimals: 2, label: "Le taux de TVA", defaultValue: 0 }),
  trackStock: v.bool(),
  lowStockThreshold: v.number({ min: 0, max: 1_000_000, decimals: 3, label: "Le seuil d'alerte", defaultValue: 0 }),
  initialStock: v.number({ min: 0, max: 100_000_000, decimals: 3, label: "Le stock initial", defaultValue: 0 }),
});
export type ProductInput = Infer<typeof productSchema>;

/* ---------- Devis et factures ---------- */

export const documentLineSchema = v.object({
  productId: v.optionalId(),
  description: v.text({ max: 500, label: "La désignation" }),
  quantity: v.number({ min: 0.001, max: 1_000_000, decimals: 3, label: "La quantité" }),
  unitPrice: v.money({ label: "Le prix unitaire" }),
  discountPercent: v.number({ min: 0, max: 100, decimals: 2, label: "La remise", defaultValue: 0 }),
  taxRate: v.number({ min: 0, max: 100, decimals: 2, label: "La TVA", defaultValue: 0 }),
});
export type DocumentLineInput = Infer<typeof documentLineSchema>;

export const documentSchema = v.object({
  clientId: v.id({ label: "Le client" }),
  issueDate: v.date({ label: "La date d'émission" }),
  secondaryDate: v.optionalDate({ label: "L'échéance" }), // échéance (facture) ou validité (devis)
  notes: v.optionalText({ max: 2000, label: "Les notes" }),
  terms: v.optionalText({ max: 2000, label: "Les conditions" }),
  lines: v.array(documentLineSchema, { min: 1, max: 200, label: "Les lignes" }),
});
export type DocumentInput = Infer<typeof documentSchema>;

/* ---------- Paiements ---------- */

export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE", "CARD", "OTHER"] as const;

export const paymentSchema = v.object({
  invoiceId: v.id({ label: "La facture" }),
  amount: v.money({ label: "Le montant", allowZero: false }),
  date: v.date({ label: "La date du paiement" }),
  method: v.oneOf(PAYMENT_METHODS, { label: "Le mode de paiement" }),
  reference: v.optionalText({ max: 100, label: "La référence" }),
  notes: v.optionalText({ max: 500 }),
});

/* ---------- Dépenses ---------- */

export const EXPENSE_CATEGORIES = [
  "ACHATS",
  "LOYER",
  "SALAIRES",
  "TRANSPORT",
  "ELECTRICITE_EAU",
  "TELECOM",
  "FOURNITURES",
  "MARKETING",
  "IMPOTS_TAXES",
  "AUTRE",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  ACHATS: "Achats de marchandises",
  LOYER: "Loyer",
  SALAIRES: "Salaires",
  TRANSPORT: "Transport et carburant",
  ELECTRICITE_EAU: "Électricité et eau",
  TELECOM: "Téléphone et internet",
  FOURNITURES: "Fournitures",
  MARKETING: "Marketing",
  IMPOTS_TAXES: "Impôts et taxes",
  AUTRE: "Autre",
};

export const expenseSchema = v.object({
  category: v.oneOf(EXPENSE_CATEGORIES, { label: "La catégorie" }),
  description: v.text({ max: 300, label: "La description" }),
  supplier: v.optionalText({ max: 150, label: "Le fournisseur" }),
  amount: v.money({ label: "Le montant", allowZero: false }),
  date: v.date({ label: "La date" }),
  paymentMethod: v.oneOf(PAYMENT_METHODS, { label: "Le mode de paiement", defaultValue: "CASH" }),
  reference: v.optionalText({ max: 100 }),
});

/* ---------- Stock ---------- */

export const stockMovementSchema = v.object({
  productId: v.id({ label: "Le produit" }),
  type: v.oneOf(["IN", "OUT", "ADJUSTMENT"] as const, { label: "Le type de mouvement" }),
  quantity: v.number({ min: 0, max: 100_000_000, decimals: 3, label: "La quantité" }),
  reason: v.optionalText({ max: 300, label: "Le motif" }),
});

/* ---------- Employés ---------- */

export const employeeSchema = v.object({
  name: v.text({ max: 100, label: "Le nom" }),
  email: v.email(),
  role: v.oneOf(["ADMIN", "ACCOUNTANT", "SALES", "STOCK_KEEPER", "CUSTOM"] as const, { label: "Le rôle" }),
  permissions: v.array(v.oneOf(PERMISSIONS, { label: "La permission" }), { max: PERMISSIONS.length }),
});

export const memberUpdateSchema = v.object({
  memberId: v.id(),
  role: v.oneOf(["ADMIN", "ACCOUNTANT", "SALES", "STOCK_KEEPER", "CUSTOM"] as const, { label: "Le rôle" }),
  permissions: v.array(v.oneOf(PERMISSIONS, { label: "La permission" }), { max: PERMISSIONS.length }),
  active: v.bool(),
});

/* ---------- Paramètres ---------- */

export const settingsSchema = v.object({
  name: v.text({ max: 120, label: "Le nom de l'entreprise" }),
  legalName: v.optionalText({ max: 150 }),
  email: v.optionalEmail(),
  phone: v.optionalText({ max: 40 }),
  address: v.optionalText({ max: 300 }),
  city: v.optionalText({ max: 100 }),
  country: v.optionalText({ max: 100 }),
  taxId: v.optionalText({ max: 50, label: "Le NIF" }),
  tradeRegister: v.optionalText({ max: 50, label: "Le RCS" }),
  currency: v.oneOf(CURRENCIES.map((c) => c.code), { label: "La devise" }),
  defaultTaxRate: v.number({ min: 0, max: 100, decimals: 2, label: "Le taux de TVA par défaut" }),
  paymentTermsDays: v.number({ min: 0, max: 365, decimals: 0, label: "Le délai de paiement" }),
  quoteValidityDays: v.number({ min: 1, max: 365, decimals: 0, label: "La validité des devis" }),
  invoicePrefix: v.text({ max: 8, label: "Le préfixe des factures" }),
  quotePrefix: v.text({ max: 8, label: "Le préfixe des devis" }),
  primaryColor: v.color(),
  invoiceFooter: v.optionalText({ max: 500 }),
  defaultTerms: v.optionalText({ max: 2000 }),
  bankDetails: v.optionalText({ max: 500 }),
});
export type SettingsInput = Infer<typeof settingsSchema>;

/* ---------- Administration ---------- */

export const adminSubscriptionSchema = v.object({
  companyId: v.id(),
  planId: v.id({ label: "La formule" }),
  status: v.oneOf(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELLED", "SUSPENDED"] as const, { label: "Le statut" }),
  currentPeriodEnd: v.date({ label: "La fin de période" }),
});

export const adminSubscriptionPaymentSchema = v.object({
  companyId: v.id(),
  amount: v.money({ label: "Le montant", allowZero: false }),
  months: v.number({ min: 1, max: 36, decimals: 0, label: "Le nombre de mois" }),
  method: v.oneOf(PAYMENT_METHODS, { label: "Le mode de paiement" }),
  reference: v.optionalText({ max: 100 }),
  paidAt: v.date({ label: "La date" }),
});

export const adminPlanSchema = v.object({
  planId: v.id(),
  name: v.text({ max: 60, label: "Le nom" }),
  description: v.optionalText({ max: 300 }),
  priceMonthly: v.money({ label: "Le prix mensuel" }),
  maxUsers: v.optionalInt({ min: 1, max: 10000, label: "Le nombre d'utilisateurs" }),
  maxInvoicesPerMonth: v.optionalInt({ min: 1, max: 1_000_000, label: "Le nombre de factures" }),
  maxProducts: v.optionalInt({ min: 1, max: 1_000_000, label: "Le nombre de produits" }),
  stockModule: v.bool(),
  emailReminders: v.bool(),
});
