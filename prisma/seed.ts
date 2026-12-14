/**
 * Données initiales de Facturo.
 *
 *   npm run db:seed                → formules + administrateur plateforme + entreprise de démonstration
 *   SEED_DEMO=false npm run db:seed → formules + administrateur uniquement (production)
 *
 * Les données de démonstration passent par les mêmes services que l'application
 * (numérotation, totaux, stock, paiements), ce qui garantit des chiffres cohérents.
 * Le script est rejouable : les formules sont mises à jour, l'entreprise de démo n'est créée qu'une fois.
 */
import { db } from "../src/lib/server/db.ts";
import { DEFAULT_PLANS } from "../src/lib/domain/plans.ts";
import { hashPassword } from "../src/lib/domain/security.ts";
import { addDays, todayISO } from "../src/lib/domain/dates.ts";
import { toDec, fromIso } from "../src/lib/server/helpers.ts";
import { signup, buildTenantContext } from "../src/lib/server/services/auth.ts";
import { createClient } from "../src/lib/server/services/clients.ts";
import { createProduct } from "../src/lib/server/services/products.ts";
import { convertQuoteToInvoice, createInvoice, createQuote, issueInvoice, setQuoteStatus } from "../src/lib/server/services/documents.ts";
import { recordPayment } from "../src/lib/server/services/payments.ts";
import { createExpense } from "../src/lib/server/services/expenses.ts";
import { refreshAlerts } from "../src/lib/server/services/notifications.ts";
import type { TenantContext } from "../src/lib/server/context.ts";

export const DEMO = {
  ownerEmail: "demo@facturo.dj",
  ownerPassword: "Demo2026!",
  accountantEmail: "comptable@facturo.dj",
  accountantPassword: "Compta2026!",
  companyName: "Horn Clim Services",
};

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || "admin@facturo.dj").toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "Admin2026!"; // vide = mot de passe par défaut

async function seedPlans() {
  for (const [i, p] of DEFAULT_PLANS.entries()) {
    const data = {
      name: p.name,
      description: p.description,
      priceMonthly: toDec(p.priceMonthlyCents),
      maxUsers: p.maxUsers,
      maxInvoicesPerMonth: p.maxInvoicesPerMonth,
      maxProducts: p.maxProducts,
      stockModule: p.stockModule,
      emailReminders: p.emailReminders,
      sortOrder: i,
    };
    // Une formule existante garde le prix et les limites réglés depuis l'administration.
    await db.plan.upsert({ where: { code: p.code }, create: { code: p.code, ...data }, update: {} });
  }
  console.log(`✓ ${DEFAULT_PLANS.length} formules`);
}

async function seedAdmin() {
  const existing = await db.user.findUnique({ where: { email: ADMIN_EMAIL } });
  if (existing) {
    if (!existing.isPlatformAdmin) await db.user.update({ where: { id: existing.id }, data: { isPlatformAdmin: true } });
    console.log(`✓ administrateur plateforme déjà présent : ${ADMIN_EMAIL}`);
    return;
  }
  await db.user.create({
    data: {
      email: ADMIN_EMAIL,
      name: "Administrateur Facturo",
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      isPlatformAdmin: true,
      mustChangePassword: !process.env.SEED_ADMIN_PASSWORD, // mot de passe par défaut → à changer à la première connexion
    },
  });
  console.log(`✓ administrateur plateforme : ${ADMIN_EMAIL}`);
}

const money = (djf: number) => djf * 100; // DJF → centimes

async function seedDemo() {
  if (await db.user.findUnique({ where: { email: DEMO.ownerEmail } })) {
    console.log(`✓ entreprise de démonstration déjà présente (${DEMO.ownerEmail})`);
    return;
  }
  const today = todayISO();
  const { userId, companyId } = await signup({
    companyName: DEMO.companyName,
    name: "Amina Hassan",
    email: DEMO.ownerEmail,
    password: DEMO.ownerPassword,
  });

  // Entreprise de démo : formule Entreprise active pour 1 an (toutes les fonctions visibles).
  const entreprise = await db.plan.findUniqueOrThrow({ where: { code: "ENTREPRISE" } });
  await db.subscription.update({
    where: { companyId },
    data: { planId: entreprise.id, status: "ACTIVE", currentPeriodEnd: fromIso(addDays(today, 365)) },
  });
  await db.company.update({
    where: { id: companyId },
    data: {
      legalName: "Horn Clim Services SARL",
      phone: "+253 21 35 00 00",
      address: "Avenue Nasser, Plateau du Serpent",
      city: "Djibouti",
      taxId: "0012345678",
      tradeRegister: "RCS DJ 2019 B 1234",
      defaultTaxRate: 10,
      bankDetails: "Banque : BCIMR · Compte : 00012 345678 90\nD-Money : 77 00 00 00",
      defaultTerms: "Paiement à 30 jours. Pénalités de retard : 1,5 % par mois.",
      invoiceFooter: "Merci pour votre confiance.",
    },
  });

  const ctx = (await buildTenantContext(userId, companyId)) as TenantContext;

  // Comptable (mot de passe connu pour la démo, pas de changement forcé).
  const accountant = await db.user.create({
    data: { email: DEMO.accountantEmail, name: "Omar Ali", passwordHash: await hashPassword(DEMO.accountantPassword) },
  });
  await db.membership.create({ data: { userId: accountant.id, companyId, role: "ACCOUNTANT" } });

  /* Clients */
  const clientsData = [
    { name: "Hôtel Ambouli", contactName: "Fatouma Said", email: "achats@hotel-ambouli.example", phone: "+253 21 34 00 01", city: "Djibouti" },
    { name: "Port Autonome – Services généraux", contactName: "Abdi Farah", email: "sg@port.example", phone: "+253 21 35 10 20", city: "Djibouti" },
    { name: "Clinique Al Rahma", contactName: "Dr Ifrah Moussa", email: "direction@alrahma.example", phone: "+253 21 33 44 55", city: "Djibouti" },
    { name: "Restaurant Le Golfe", contactName: "Houssein Ahmed", phone: "+253 77 81 22 33", city: "Djibouti" },
    { name: "Ministère de l'Éducation – Lycée de Balbala", contactName: "Service intendance", city: "Balbala" },
    { name: "Mme Kadra Youssouf", type: "INDIVIDUAL" as const, phone: "+253 77 45 67 89", city: "Djibouti" },
  ];
  const clients: string[] = [];
  for (const c of clientsData) {
    const created = await createClient(ctx, {
      type: c.type ?? "COMPANY",
      name: c.name,
      contactName: c.contactName ?? null,
      email: c.email ?? null,
      phone: c.phone ?? null,
      address: null,
      city: c.city ?? null,
      taxId: null,
      notes: null,
    });
    clients.push(created.id);
  }

  /* Produits et services */
  const productsData = [
    { type: "SERVICE" as const, name: "Entretien climatiseur split", unit: "unité", unitPrice: 9000, purchasePrice: 0 },
    { type: "SERVICE" as const, name: "Installation climatiseur split", unit: "unité", unitPrice: 25000, purchasePrice: 0 },
    { type: "SERVICE" as const, name: "Déplacement technicien", unit: "forfait", unitPrice: 5000, purchasePrice: 0 },
    { type: "PRODUCT" as const, name: "Climatiseur split 12 000 BTU", sku: "CLIM-12K", unit: "unité", unitPrice: 145000, purchasePrice: 98000, stock: 34, low: 4 },
    { type: "PRODUCT" as const, name: "Climatiseur split 18 000 BTU", sku: "CLIM-18K", unit: "unité", unitPrice: 195000, purchasePrice: 132000, stock: 9, low: 3 },
    { type: "PRODUCT" as const, name: "Recharge gaz R410A", sku: "GAZ-R410", unit: "kg", unitPrice: 15000, purchasePrice: 7000, stock: 40, low: 10 },
    { type: "PRODUCT" as const, name: "Filtre de rechange", sku: "FIL-STD", unit: "unité", unitPrice: 3500, purchasePrice: 1200, stock: 6, low: 10 },
  ];
  const products: { id: string; name: string; unitPrice: number }[] = [];
  for (const p of productsData) {
    const created = await createProduct(ctx, {
      type: p.type,
      name: p.name,
      sku: p.sku ?? null,
      description: null,
      unit: p.unit,
      unitPrice: money(p.unitPrice),
      purchasePrice: money(p.purchasePrice),
      taxRate: 10,
      trackStock: p.type === "PRODUCT",
      lowStockThreshold: p.low ?? 0,
      initialStock: p.stock ?? 0,
    });
    products.push({ id: created.id, name: p.name, unitPrice: money(p.unitPrice) });
  }
  const line = (i: number, quantity: number) => ({
    productId: products[i].id,
    description: products[i].name,
    quantity,
    unitPrice: products[i].unitPrice,
    discountPercent: 0,
    taxRate: 10,
  });

  /* Factures réparties sur les 11 derniers mois (pour le graphique) */
  const plan: { monthsAgo: number; client: number; lines: ReturnType<typeof line>[]; pay: "full" | "partial" | "none" }[] = [];
  for (let m = 11; m >= 1; m--) {
    plan.push({ monthsAgo: m, client: m % clients.length, lines: [line(0, 4 + (m % 5)), line(2, 1)], pay: "full" });
    plan.push({ monthsAgo: m, client: (m + 2) % clients.length, lines: [line(3, 1 + (m % 3)), line(1, 1 + (m % 2))], pay: "full" });
  }
  // Mois en cours et retards
  plan.push({ monthsAgo: 0, client: 0, lines: [line(0, 6), line(5, 2), line(2, 1)], pay: "partial" });
  plan.push({ monthsAgo: 0, client: 2, lines: [line(4, 2), line(1, 2)], pay: "none" });
  plan.push({ monthsAgo: 2, client: 1, lines: [line(3, 3), line(1, 3)], pay: "partial" }); // en retard, partiellement payée
  plan.push({ monthsAgo: 1, client: 3, lines: [line(0, 2), line(6, 4)], pay: "none" }); // en retard

  const dated = plan
    .map((p, i) => ({ ...p, issueDate: p.monthsAgo === 0 ? addDays(today, -5 + (i % 3)) : addDays(today, -30 * p.monthsAgo - 3 - (i % 4)) }))
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate)); // numéros dans l'ordre chronologique
  let issued = 0;
  for (const p of dated) {
    const issueDate = p.issueDate;
    const inv = await createInvoice(ctx, {
      clientId: clients[p.client],
      issueDate,
      secondaryDate: addDays(issueDate, 30),
      notes: null,
      terms: "Paiement à 30 jours.",
      lines: p.lines,
    });
    await issueInvoice(ctx, inv.id);
    issued++;
    const full = await db.invoice.findUniqueOrThrow({ where: { id: inv.id }, select: { total: true } });
    const totalCents = Math.round(Number(full.total.toString()) * 100);
    if (p.pay !== "none") {
      const amount = p.pay === "full" ? totalCents : Math.round(totalCents * 0.4);
      await recordPayment(ctx, {
        invoiceId: inv.id,
        amount,
        date: addDays(issueDate, 12 + (p.monthsAgo % 10)) > today ? today : addDays(issueDate, 12 + (p.monthsAgo % 10)),
        method: p.monthsAgo % 2 ? "BANK_TRANSFER" : "MOBILE_MONEY",
        reference: p.monthsAgo % 2 ? `VIR-${1000 + issued}` : `DMONEY-${5000 + issued}`,
        notes: null,
      });
    }
  }

  // Un brouillon
  await createInvoice(ctx, {
    clientId: clients[5],
    issueDate: today,
    secondaryDate: addDays(today, 30),
    notes: "Intervention à domicile, quartier Haramous.",
    terms: null,
    lines: [line(1, 1), line(2, 1)],
  });

  /* Devis */
  const q1 = await createQuote(ctx, {
    clientId: clients[4],
    issueDate: addDays(today, -10),
    secondaryDate: addDays(today, 20),
    notes: "Équipement de 6 salles de classe.",
    terms: null,
    lines: [line(4, 6), line(1, 6)],
  });
  await setQuoteStatus(ctx, q1.id, "SENT");
  const q2 = await createQuote(ctx, {
    clientId: clients[2],
    issueDate: addDays(today, -20),
    secondaryDate: addDays(today, 10),
    notes: null,
    terms: null,
    lines: [line(0, 12), line(5, 6)],
  });
  await setQuoteStatus(ctx, q2.id, "SENT");
  await setQuoteStatus(ctx, q2.id, "ACCEPTED");
  const fromQuote = await convertQuoteToInvoice(ctx, q2.id); // brouillon issu du devis accepté
  void fromQuote;
  await createQuote(ctx, {
    clientId: clients[3],
    issueDate: today,
    secondaryDate: addDays(today, 30),
    notes: null,
    terms: null,
    lines: [line(3, 2)],
  });

  /* Dépenses mensuelles */
  for (let m = 11; m >= 0; m--) {
    const d = addDays(today, -30 * m - 1);
    await createExpense(ctx, { category: "LOYER", description: "Loyer local Plateau du Serpent", supplier: "SCI Nasser", amount: money(180000), date: d, paymentMethod: "BANK_TRANSFER", reference: null });
    await createExpense(ctx, { category: "SALAIRES", description: "Salaires techniciens", supplier: null, amount: money(420000), date: d, paymentMethod: "BANK_TRANSFER", reference: null });
    await createExpense(ctx, { category: "ELECTRICITE_EAU", description: "Facture EDD", supplier: "EDD", amount: money(38000 + (m % 4) * 6000), date: addDays(d, -3), paymentMethod: "MOBILE_MONEY", reference: null });
    await createExpense(ctx, { category: "TRANSPORT", description: "Carburant véhicules", supplier: "Total Djibouti", amount: money(45000 + (m % 3) * 5000), date: addDays(d, -8), paymentMethod: "CASH", reference: null });
    if (m % 3 === 0)
      await createExpense(ctx, { category: "ACHATS", description: "Réassort climatiseurs et pièces", supplier: "Gulf Cooling Trading (Dubaï)", amount: money(650000), date: addDays(d, -12), paymentMethod: "BANK_TRANSFER", reference: null });
  }

  await refreshAlerts(companyId, today);
  console.log(`✓ entreprise de démonstration « ${DEMO.companyName} » : ${clients.length} clients, ${products.length} produits, ${issued} factures émises`);
}

async function main() {
  await seedPlans();
  await seedAdmin();
  if (process.env.SEED_DEMO !== "false") await seedDemo();
  console.log("\nComptes :");
  if (process.env.SEED_DEMO !== "false") {
    console.log(`  Démo (propriétaire) : ${DEMO.ownerEmail} / ${DEMO.ownerPassword}`);
    console.log(`  Démo (comptable)    : ${DEMO.accountantEmail} / ${DEMO.accountantPassword}`);
  }
  console.log(`  Administrateur      : ${ADMIN_EMAIL}${process.env.SEED_ADMIN_PASSWORD ? " (mot de passe défini par SEED_ADMIN_PASSWORD)" : ` / ${ADMIN_PASSWORD} (à changer à la première connexion)`}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
