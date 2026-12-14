import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createCompany, db, documentInput, rejectsWith, resetDatabase, sampleClient, sampleProduct } from "./helpers.ts";
import { deleteClient, getClient, listClients, updateClient } from "../../src/lib/server/services/clients.ts";
import { createInvoice, getInvoice, issueInvoice, listInvoices, createQuote, getQuote } from "../../src/lib/server/services/documents.ts";
import { recordPayment } from "../../src/lib/server/services/payments.ts";
import { adjustStock } from "../../src/lib/server/services/stock.ts";
import { buildDocumentPdf } from "../../src/lib/server/services/pdf.ts";
import { getDashboard } from "../../src/lib/server/services/dashboard.ts";
import { createExpense, getExpense } from "../../src/lib/server/services/expenses.ts";
import { todayISO } from "../../src/lib/domain/dates.ts";

before(resetDatabase);
after(() => db.$disconnect());

test("une entreprise ne peut ni lire ni modifier les données d'une autre", async () => {
  const a = await createCompany("Entreprise A");
  const b = await createCompany("Entreprise B");

  const clientA = await sampleClient(a.ctx, "Client secret de A");
  const productA = await sampleProduct(a.ctx);
  const invoiceA = await createInvoice(a.ctx, documentInput(clientA.id, [{ productId: productA.id, description: "Clim", quantity: 1, unitPrice: 100_000_00 }]));
  await issueInvoice(a.ctx, invoiceA.id);
  const quoteA = await createQuote(a.ctx, documentInput(clientA.id, [{ quantity: 1, unitPrice: 5_000_00 }]));
  const expenseA = await createExpense(a.ctx, {
    category: "LOYER", description: "Loyer A", supplier: null, amount: 100_000_00, date: todayISO(), paymentMethod: "CASH", reference: null,
  });

  // Lecture directe par identifiant
  await rejectsWith(getClient(b.ctx, clientA.id), "NOT_FOUND");
  await rejectsWith(getInvoice(b.ctx, invoiceA.id), "NOT_FOUND");
  await rejectsWith(getQuote(b.ctx, quoteA.id), "NOT_FOUND");
  await rejectsWith(getExpense(b.ctx, expenseA.id), "NOT_FOUND");
  await rejectsWith(buildDocumentPdf(b.ctx, "INVOICE", invoiceA.id), "NOT_FOUND");

  // Écritures
  await rejectsWith(updateClient(b.ctx, clientA.id, { type: "COMPANY", name: "Piraté", contactName: null, email: null, phone: null, address: null, city: null, taxId: null, notes: null }), "NOT_FOUND");
  await rejectsWith(deleteClient(b.ctx, clientA.id), "NOT_FOUND");
  await rejectsWith(recordPayment(b.ctx, { invoiceId: invoiceA.id, amount: 1_00, date: todayISO(), method: "CASH", reference: null, notes: null }), "NOT_FOUND");
  await rejectsWith(adjustStock(b.ctx, { productId: productA.id, type: "OUT", quantity: 1, reason: null }), "NOT_FOUND");

  // Utiliser le client ou le produit de A dans un document de B
  await rejectsWith(createInvoice(b.ctx, documentInput(clientA.id, [{ quantity: 1, unitPrice: 1_00 }])), "VALIDATION");
  const clientB = await sampleClient(b.ctx);
  await rejectsWith(
    createInvoice(b.ctx, documentInput(clientB.id, [{ productId: productA.id, description: "x", quantity: 1, unitPrice: 1_00 }])),
    "VALIDATION",
  );

  // Listes et tableau de bord
  const listB = await listClients(b.ctx);
  assert.deepEqual(listB.items.map((c: { name: string }) => c.name), ["Client test"]);
  const invoicesB = await listInvoices(b.ctx);
  assert.equal(invoicesB.total, 0);
  const dashB = await getDashboard(b.ctx);
  assert.equal(dashB.kpis.revenue.cents, 0);
  assert.equal(dashB.kpis.expenses.cents, 0);

  // Rien n'a été modifié chez A
  const stillA = await getClient(a.ctx, clientA.id);
  assert.equal(stillA.client.name, "Client secret de A");
  const productAfter = await db.product.findUniqueOrThrow({ where: { id: productA.id } });
  assert.equal(Number(productAfter.stockQty), 9); // 10 - 1 vendu par A uniquement
});

test("la base refuse une référence croisée même si l'application était contournée", async () => {
  const a = await createCompany("Entreprise C");
  const b = await createCompany("Entreprise D");
  const clientA = await sampleClient(a.ctx);
  // Insertion SQL directe (comme le ferait un bug applicatif) : la clé étrangère composite (companyId, clientId) la rejette.
  await assert.rejects(
    db.$executeRaw`INSERT INTO "Quote" ("id", "companyId", "clientId", "number", "status", "issueDate", "subtotal", "taxTotal", "total", "updatedAt")
      VALUES ('quote-croisee', ${b.companyId}, ${clientA.id}, 'DEV-X', 'DRAFT', CURRENT_DATE, 0, 0, 0, now())`,
    /foreign key|clé étrangère|Foreign key/i,
  );
});
