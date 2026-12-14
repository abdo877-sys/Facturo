import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../../src/lib/domain/validation.ts";
import {
  clientSchema,
  documentSchema,
  productSchema,
  settingsSchema,
  signupSchema,
  paymentSchema,
  employeeSchema,
} from "../../src/lib/domain/schemas.ts";
import {
  hashPassword,
  verifyPassword,
  generateToken,
  hashToken,
  isRateLimited,
  passwordPolicyError,
  generateTemporaryPassword,
} from "../../src/lib/domain/security.ts";
import { computeAlerts } from "../../src/lib/domain/reminders.ts";
import { buildMonthlySeries, niceTicks, percentChange } from "../../src/lib/domain/dashboard.ts";

test("validation d'un client : champs vides convertis en null, e-mail normalisé", () => {
  const r = parse(clientSchema, { name: "  Boulangerie Al Nour ", email: "Contact@AlNour.DJ", phone: "" });
  assert.ok(r.success);
  if (!r.success) return;
  assert.equal(r.data.name, "Boulangerie Al Nour");
  assert.equal(r.data.email, "contact@alnour.dj");
  assert.equal(r.data.phone, null);
  assert.equal(r.data.type, "COMPANY");
});

test("validation d'un client : messages d'erreur en français", () => {
  const r = parse(clientSchema, { name: "", email: "pas-un-email" });
  assert.ok(!r.success);
  if (r.success) return;
  assert.equal(r.errors.name, "Le nom est obligatoire.");
  assert.equal(r.errors.email, "L'adresse e-mail n'est pas valide.");
});

test("validation d'un produit : montants, TVA et case à cocher", () => {
  const r = parse(productSchema, {
    name: "Ciment 50 kg",
    unitPrice: "1 850",
    purchasePrice: "1500",
    taxRate: "10",
    trackStock: "on",
    lowStockThreshold: "20",
    initialStock: "100",
  });
  assert.ok(r.success);
  if (!r.success) return;
  assert.equal(r.data.unitPrice, 185000);
  assert.equal(r.data.trackStock, true);
  const bad = parse(productSchema, { name: "X", unitPrice: "-5", purchasePrice: "0", taxRate: "150" });
  assert.ok(!bad.success);
  if (bad.success) return;
  assert.ok(bad.errors.unitPrice);
  assert.ok(bad.errors.taxRate);
});

test("validation d'un document : lignes JSON et erreurs par ligne", () => {
  const ok = parse(documentSchema, {
    clientId: "c1",
    issueDate: "2026-12-13",
    secondaryDate: "",
    lines: JSON.stringify([{ description: "Consultation", quantity: "2", unitPrice: "15000", taxRate: "10" }]),
  });
  assert.ok(ok.success);
  if (ok.success) {
    assert.equal(ok.data.lines[0].unitPrice, 1500000);
    assert.equal(ok.data.lines[0].discountPercent, 0);
    assert.equal(ok.data.secondaryDate, null);
  }
  const bad = parse(documentSchema, {
    clientId: "c1",
    issueDate: "2026-13-45",
    lines: [{ description: "", quantity: "0", unitPrice: "abc" }],
  });
  assert.ok(!bad.success);
  if (bad.success) return;
  assert.ok(bad.errors.issueDate);
  assert.ok(bad.errors["lines.0.description"]);
  assert.ok(bad.errors["lines.0.quantity"]);
  assert.ok(bad.errors["lines.0.unitPrice"]);
  const empty = parse(documentSchema, { clientId: "c1", issueDate: "2026-12-13", lines: [] });
  assert.ok(!empty.success);
});

test("validation : identifiants et injections refusés", () => {
  const r = parse(paymentSchema, { invoiceId: "x' OR 1=1 --", amount: "10", date: "2026-12-13", method: "CASH" });
  assert.ok(!r.success);
  const m = parse(paymentSchema, { invoiceId: "inv1", amount: "10", date: "2026-12-13", method: "BITCOIN" });
  assert.ok(!m.success);
});

test("validation des paramètres et de l'inscription", () => {
  const s = parse(settingsSchema, {
    name: "Facturo SARL",
    currency: "XYZ",
    defaultTaxRate: "10",
    paymentTermsDays: "30",
    quoteValidityDays: "30",
    invoicePrefix: "FAC",
    quotePrefix: "DEV",
    primaryColor: "#1C47F5",
  });
  assert.ok(!s.success);
  if (!s.success) assert.ok(s.errors.currency);
  const u = parse(signupSchema, { companyName: "A", name: "B", email: "a@b.dj", password: "court" });
  assert.ok(!u.success);
});

test("validation d'un employé : permissions inconnues refusées", () => {
  const r = parse(employeeSchema, { name: "Amina", email: "amina@x.dj", role: "CUSTOM", permissions: ["invoices.view", "root"] });
  assert.ok(!r.success);
  const owner = parse(employeeSchema, { name: "Amina", email: "amina@x.dj", role: "OWNER", permissions: [] });
  assert.ok(!owner.success, "on ne peut pas créer un second propriétaire");
});

test("hachage des mots de passe (scrypt)", async () => {
  const hash = await hashPassword("Djibouti2026");
  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.ok(await verifyPassword("Djibouti2026", hash));
  assert.ok(!(await verifyPassword("djibouti2026", hash)));
  assert.ok(!(await verifyPassword("x", "format-invalide")));
  assert.notEqual(await hashPassword("Djibouti2026"), hash, "sel aléatoire");
});

test("jetons et limitation des tentatives", () => {
  const t = generateToken();
  assert.ok(t.length >= 43);
  assert.equal(hashToken(t), hashToken(t));
  assert.notEqual(hashToken(t), t);
  const now = new Date("2026-12-13T10:00:00Z");
  const recent = Array.from({ length: 5 }, (_, i) => new Date(now.getTime() - i * 60_000));
  assert.ok(isRateLimited(recent, now));
  const old = Array.from({ length: 5 }, () => new Date(now.getTime() - 60 * 60_000));
  assert.ok(!isRateLimited(old, now));
  assert.equal(passwordPolicyError("abc"), "Le mot de passe doit contenir au moins 8 caractères.");
  assert.ok(passwordPolicyError("abcdefgh"));
  assert.equal(passwordPolicyError("abcdefg1"), null);
  assert.equal(passwordPolicyError(generateTemporaryPassword()), null);
});

test("alertes : factures en retard, stock bas, abonnement", () => {
  const alerts = computeAlerts({
    today: "2026-12-13",
    currency: "DJF",
    invoices: [
      { id: "i1", number: "FAC-2026-0001", clientName: "Client A", dueDate: "2026-12-01", status: "ISSUED", balanceCents: 500000 },
      { id: "i2", number: "FAC-2026-0002", clientName: "Client B", dueDate: "2026-12-15", status: "PARTIALLY_PAID", balanceCents: 100 },
      { id: "i3", number: "FAC-2026-0003", clientName: "Client C", dueDate: "2026-12-01", status: "PAID", balanceCents: 0 },
    ],
    products: [
      { id: "p1", name: "Riz 25 kg", trackStock: true, stockQty: 3, lowStockThreshold: 10 },
      { id: "p2", name: "Sucre", trackStock: true, stockQty: 50, lowStockThreshold: 10 },
      { id: "p3", name: "Huile", trackStock: true, stockQty: 0, lowStockThreshold: 5 },
    ],
    quotes: [{ id: "q1", number: "DEV-2026-0001", clientName: "Client D", validUntil: "2026-12-14", status: "SENT" }],
    subscription: { currentPeriodEnd: "2026-12-18", status: "ACTIVE" },
  });
  const keys = alerts.map((a) => a.key);
  assert.ok(keys.includes("invoice-overdue:i1:7"));
  assert.ok(keys.includes("invoice-due-soon:i2"));
  assert.ok(!keys.some((k) => k.includes("i3")));
  assert.ok(keys.includes("low-stock:p1:low:2026-12"));
  assert.ok(keys.includes("low-stock:p3:out:2026-12"));
  assert.ok(!keys.some((k) => k.includes("p2")));
  assert.ok(keys.includes("quote-expiring:q1"));
  assert.ok(keys.some((k) => k.startsWith("subscription:")));
  assert.match(alerts.find((a) => a.key === "invoice-overdue:i1:7")!.message, /5\s000\sDJF, échue depuis 12 jours/);
});

test("tableau de bord : séries mensuelles et graduations", () => {
  const series = buildMonthlySeries(
    {
      invoices: [
        { date: "2026-12-02", amountCents: 100000 },
        { date: "2026-11-15", amountCents: 50000 },
        { date: "2025-01-01", amountCents: 999999 }, // hors période
      ],
      payments: [{ date: "2026-12-05", amountCents: 80000 }],
      expenses: [{ date: "2026-12-10", amountCents: 30000 }],
    },
    "2026-12-13",
    12,
  );
  assert.equal(series.length, 12);
  const dec = series[11];
  assert.equal(dec.key, "2026-12");
  assert.equal(dec.revenueCents, 100000);
  assert.equal(dec.collectedCents, 80000);
  assert.equal(dec.profitCents, 70000);
  assert.equal(series[10].revenueCents, 50000);
  assert.deepEqual(niceTicks(0), [0]);
  assert.deepEqual(niceTicks(95000, 4), [0, 25000, 50000, 75000, 100000]);
  assert.equal(percentChange(150, 100), 50);
  assert.equal(percentChange(10, 0), null);
});
