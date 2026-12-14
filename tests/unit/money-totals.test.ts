import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseMoney,
  decimalToCents,
  centsToDecimalString,
  formatMoney,
  centsToInputValue,
} from "../../src/lib/domain/money.ts";
import { computeLine, computeDocument } from "../../src/lib/domain/totals.ts";
import { formatDocumentNumber, sanitizePrefix } from "../../src/lib/domain/numbering.ts";

test("parseMoney accepte les formats usuels", () => {
  assert.equal(parseMoney("1500"), 150000);
  assert.equal(parseMoney("1 500,50"), 150050);
  assert.equal(parseMoney("1500.5"), 150050);
  assert.equal(parseMoney("0,05"), 5);
  assert.equal(parseMoney("12 000 DJF"), 1200000);
  assert.equal(parseMoney(12.34), 1234);
  assert.equal(parseMoney("-20"), -2000);
});

test("parseMoney refuse les saisies invalides", () => {
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney("abc"), null);
  assert.equal(parseMoney("1.234"), null); // 3 décimales
  assert.equal(parseMoney("1,2,3"), null);
  assert.equal(parseMoney(Number.NaN), null);
  assert.equal(parseMoney(null), null);
});

test("conversion Decimal <-> centimes", () => {
  assert.equal(decimalToCents("1234.5"), 123450);
  assert.equal(decimalToCents("1234.50"), 123450);
  assert.equal(decimalToCents("0"), 0);
  assert.equal(decimalToCents({ toString: () => "99.99" }), 9999);
  assert.equal(decimalToCents(null), 0);
  assert.equal(centsToDecimalString(123450), "1234.50");
  assert.equal(centsToDecimalString(5), "0.05");
  assert.equal(centsToDecimalString(-150), "-1.50");
});

test("formatMoney respecte les décimales de la devise", () => {
  assert.equal(formatMoney(150000, "DJF", { pdfSafe: true }), "1 500 DJF");
  assert.equal(formatMoney(123456, "EUR", { pdfSafe: true }), "1 234,56 EUR");
  assert.equal(formatMoney(5, "USD", { pdfSafe: true }), "0,05 USD");
  assert.ok(!formatMoney(150000, "DJF").includes(" "), "pas d'espace sécable à l'écran");
  assert.equal(centsToInputValue(150000, "DJF"), "1500");
  assert.equal(centsToInputValue(150050, "EUR"), "1500.50");
});

test("calcul d'une ligne avec remise et TVA", () => {
  // 3 × 1 000 DJF, remise 10 %, TVA 10 %
  const t = computeLine({ quantity: 3, unitPriceCents: 100000, discountPercent: 10, taxRate: 10 });
  assert.deepEqual(t, { subtotalCents: 270000, discountCents: 30000, taxCents: 27000, totalCents: 297000 });
});

test("calcul exact avec quantités décimales et arrondi au centime", () => {
  const t = computeLine({ quantity: 1.5, unitPriceCents: 333, discountPercent: 0, taxRate: 10 });
  // 1,5 × 3,33 = 4,995 -> 5,00 ; TVA 0,50
  assert.equal(t.subtotalCents, 500);
  assert.equal(t.taxCents, 50);
  const big = computeLine({ quantity: 999999, unitPriceCents: 999999999, discountPercent: 33.33, taxRate: 10 });
  assert.ok(Number.isSafeInteger(big.totalCents));
});

test("totaux d'un document et ventilation de la TVA", () => {
  const totals = computeDocument([
    { quantity: 2, unitPriceCents: 500000, discountPercent: 0, taxRate: 10 },
    { quantity: 1, unitPriceCents: 300000, discountPercent: 50, taxRate: 10 },
    { quantity: 4, unitPriceCents: 25000, discountPercent: 0, taxRate: 0 },
  ]);
  assert.equal(totals.subtotalCents, 1000000 + 150000 + 100000);
  assert.equal(totals.discountCents, 150000);
  assert.equal(totals.taxCents, 115000);
  assert.equal(totals.totalCents, 1250000 + 115000);
  assert.deepEqual(totals.taxBreakdown, [{ rate: 10, baseCents: 1150000, taxCents: 115000 }]);
});

test("document vide", () => {
  assert.deepEqual(computeDocument([]), {
    subtotalCents: 0,
    discountCents: 0,
    taxCents: 0,
    totalCents: 0,
    taxBreakdown: [],
  });
});

test("numérotation des documents", () => {
  assert.equal(formatDocumentNumber("FAC", 2026, 1), "FAC-2026-0001");
  assert.equal(formatDocumentNumber("DEV", 2026, 12345), "DEV-2026-12345");
  assert.throws(() => formatDocumentNumber("FAC", 2026, 0));
  assert.equal(sanitizePrefix(" fa-c ", "FAC"), "FAC");
  assert.equal(sanitizePrefix("***", "FAC"), "FAC");
});
