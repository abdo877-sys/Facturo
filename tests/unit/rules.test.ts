import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paymentStatusFor,
  displayInvoiceStatus,
  invoiceRules,
  validatePaymentAmount,
  canTransitionQuote,
  quoteRules,
} from "../../src/lib/domain/status.ts";
import { effectivePermissions, can, ROLE_PERMISSIONS } from "../../src/lib/domain/permissions.ts";
import { accessLevel, checkLimit, DEFAULT_PLANS } from "../../src/lib/domain/plans.ts";
import { addDays, daysBetween, lastMonths, todayISO, isValidISODate, formatDateFR } from "../../src/lib/domain/dates.ts";

test("statut d'une facture selon les paiements", () => {
  assert.equal(paymentStatusFor(10000, 0), "ISSUED");
  assert.equal(paymentStatusFor(10000, 4000), "PARTIALLY_PAID");
  assert.equal(paymentStatusFor(10000, 10000), "PAID");
});

test("une facture émise non payée après l'échéance est en retard", () => {
  assert.equal(displayInvoiceStatus("ISSUED", "2026-12-01", "2026-12-13"), "OVERDUE");
  assert.equal(displayInvoiceStatus("PARTIALLY_PAID", "2026-12-01", "2026-12-13"), "OVERDUE");
  assert.equal(displayInvoiceStatus("ISSUED", "2026-12-13", "2026-12-13"), "ISSUED");
  assert.equal(displayInvoiceStatus("PAID", "2026-12-01", "2026-12-13"), "PAID");
  assert.equal(displayInvoiceStatus("DRAFT", "2026-12-01", "2026-12-13"), "DRAFT");
});

test("règles de modification des factures", () => {
  assert.ok(invoiceRules.canEdit("DRAFT"));
  assert.ok(!invoiceRules.canEdit("ISSUED"));
  assert.ok(!invoiceRules.canDelete("PAID"));
  assert.ok(invoiceRules.canCancel("ISSUED", 0));
  assert.ok(!invoiceRules.canCancel("PARTIALLY_PAID", 100));
  assert.ok(!invoiceRules.canReceivePayment("DRAFT"));
});

test("contrôle du montant d'un paiement", () => {
  assert.equal(validatePaymentAmount(5000, 10000, 0), null);
  assert.equal(validatePaymentAmount(10000, 10000, 0), null);
  assert.match(validatePaymentAmount(10001, 10000, 0)!, /dépasse/);
  assert.match(validatePaymentAmount(0, 10000, 0)!, /supérieur à zéro/);
  assert.match(validatePaymentAmount(1, 10000, 10000)!, /déjà entièrement/);
});

test("transitions des devis", () => {
  assert.ok(canTransitionQuote("DRAFT", "SENT"));
  assert.ok(canTransitionQuote("ACCEPTED", "CONVERTED"));
  assert.ok(!canTransitionQuote("CONVERTED", "DRAFT"));
  assert.ok(!canTransitionQuote("REJECTED", "CONVERTED"));
  assert.ok(quoteRules.canConvert("ACCEPTED"));
  assert.ok(!quoteRules.canConvert("CONVERTED"));
  assert.ok(!quoteRules.canDelete("CONVERTED"));
});

test("permissions par rôle", () => {
  const owner = effectivePermissions("OWNER");
  assert.ok(can(owner, "billing.manage"));
  const admin = effectivePermissions("ADMIN");
  assert.ok(!can(admin, "billing.manage"));
  assert.ok(can(admin, "employees.manage"));
  const stock = effectivePermissions("STOCK_KEEPER");
  assert.ok(can(stock, "stock.manage"));
  assert.ok(!can(stock, "invoices.view"));
  assert.ok(!can(stock, "reports.view"));
  for (const perms of Object.values(ROLE_PERMISSIONS)) assert.ok(perms.length > 0);
});

test("rôle personnalisé : permissions filtrées et « manage » implique « view »", () => {
  const p = effectivePermissions("CUSTOM", ["invoices.manage", "inexistante", "billing.manage"]);
  assert.ok(can(p, "invoices.manage"));
  assert.ok(can(p, "invoices.view"));
  assert.ok(can(p, "billing.manage"));
  assert.equal(p.size, 3);
});

test("niveau d'accès selon l'abonnement", () => {
  assert.equal(accessLevel({ status: "ACTIVE", currentPeriodEnd: "2026-12-31" }, "2026-12-13"), "full");
  assert.equal(accessLevel({ status: "TRIALING", currentPeriodEnd: "2026-12-13" }, "2026-12-13"), "full");
  assert.equal(accessLevel({ status: "ACTIVE", currentPeriodEnd: "2026-12-10" }, "2026-12-13"), "grace");
  assert.equal(accessLevel({ status: "PAST_DUE", currentPeriodEnd: "2026-11-01" }, "2026-12-13"), "readonly");
  assert.equal(accessLevel({ status: "SUSPENDED", currentPeriodEnd: "2027-01-31" }, "2026-12-13"), "readonly");
});

test("limites des formules", () => {
  const essentiel = DEFAULT_PLANS.find((p) => p.code === "ESSENTIEL")!;
  const entreprise = DEFAULT_PLANS.find((p) => p.code === "ENTREPRISE")!;
  assert.equal(checkLimit(essentiel, "users", 0), null);
  assert.match(checkLimit(essentiel, "users", 1)!, /limitée à 1 utilisateur/);
  assert.match(checkLimit(essentiel, "invoicesThisMonth", 30)!, /30 factures/);
  assert.equal(checkLimit(entreprise, "users", 500), null);
  assert.equal(DEFAULT_PLANS.length, 3);
});

test("utilitaires de dates", () => {
  assert.equal(addDays("2026-12-25", 10), "2027-01-04");
  assert.equal(daysBetween("2026-12-01", "2026-12-13"), 12);
  assert.deepEqual(lastMonths("2026-02-15", 3), ["2025-12", "2026-01", "2026-02"]);
  assert.equal(todayISO(new Date("2026-12-13T22:30:00Z")), "2026-12-14"); // UTC+3 à Djibouti
  assert.ok(!isValidISODate("2026-02-30"));
  assert.equal(formatDateFR("2026-12-13"), "13/12/2026");
});
