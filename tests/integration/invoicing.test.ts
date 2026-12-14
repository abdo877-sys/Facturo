import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createCompany, db, documentInput, rejectsWith, resetDatabase, sampleClient, sampleProduct } from "./helpers.ts";
import {
  cancelInvoice, convertQuoteToInvoice, createInvoice, createQuote, deleteInvoice, getInvoice, issueInvoice, setQuoteStatus, updateInvoice,
} from "../../src/lib/server/services/documents.ts";
import { deletePayment, recordPayment } from "../../src/lib/server/services/payments.ts";
import { buildDocumentPdf } from "../../src/lib/server/services/pdf.ts";
import { getDashboard } from "../../src/lib/server/services/dashboard.ts";
import { listNotifications, refreshAlerts } from "../../src/lib/server/services/notifications.ts";
import { addDays, todayISO } from "../../src/lib/domain/dates.ts";

before(resetDatabase);
after(() => db.$disconnect());

const stockOf = async (id: string) => Number((await db.product.findUniqueOrThrow({ where: { id } })).stockQty);

test("devis → facture → émission → paiements → annulation", async () => {
  const { ctx } = await createCompany("Horn Clim");
  const year = Number(todayISO().slice(0, 4));
  const client = await sampleClient(ctx);
  const product = await sampleProduct(ctx, { stock: 10, price: 100_000 });

  // Devis : 2 climatiseurs à 100 000 + pose 25 000, TVA 10 %
  const quote = await createQuote(ctx, documentInput(client.id, [
    { productId: product.id, description: "Climatiseur", quantity: 2, unitPrice: 100_000_00 },
    { description: "Pose", quantity: 1, unitPrice: 25_000_00 },
  ]));
  assert.equal(quote.number, `DEV-${year}-0001`);
  assert.equal(Number(quote.total), 247_500); // (200 000 + 25 000) × 1,10

  await rejectsWith(convertQuoteToInvoice(ctx, quote.id), "CONFLICT"); // un brouillon de devis ne se convertit pas
  await setQuoteStatus(ctx, quote.id, "SENT");
  await setQuoteStatus(ctx, quote.id, "ACCEPTED");
  const invoiceId = await convertQuoteToInvoice(ctx, quote.id);
  await rejectsWith(convertQuoteToInvoice(ctx, quote.id), "CONFLICT"); // pas de double conversion

  let { invoice } = await getInvoice(ctx, invoiceId);
  assert.equal(invoice.status, "DRAFT");
  assert.equal(invoice.number, null);
  assert.equal(invoice.totalCents, 247_500_00);
  assert.equal(await stockOf(product.id), 10); // un brouillon ne touche pas au stock

  // Émission : numéro définitif, stock décrémenté, document figé
  const { number } = await issueInvoice(ctx, invoiceId);
  assert.equal(number, `FAC-${year}-0001`);
  assert.equal(await stockOf(product.id), 8);
  await rejectsWith(issueInvoice(ctx, invoiceId), "CONFLICT");
  await rejectsWith(updateInvoice(ctx, invoiceId, documentInput(client.id, [{ quantity: 1, unitPrice: 1_00 }])), "CONFLICT");
  await rejectsWith(deleteInvoice(ctx, invoiceId), "CONFLICT");

  // Paiements
  await rejectsWith(recordPayment(ctx, { invoiceId, amount: 300_000_00, date: todayISO(), method: "CASH", reference: null, notes: null }), "VALIDATION");
  const p1 = await recordPayment(ctx, { invoiceId, amount: 100_000_00, date: todayISO(), method: "MOBILE_MONEY", reference: "DM-1", notes: null });
  ({ invoice } = await getInvoice(ctx, invoiceId));
  assert.equal(invoice.status, "PARTIALLY_PAID");
  assert.equal(invoice.balanceCents, 147_500_00);
  await rejectsWith(cancelInvoice(ctx, invoiceId), "CONFLICT"); // déjà encaissée en partie

  await recordPayment(ctx, { invoiceId, amount: 147_500_00, date: todayISO(), method: "BANK_TRANSFER", reference: null, notes: null });
  ({ invoice } = await getInvoice(ctx, invoiceId));
  assert.equal(invoice.status, "PAID");
  assert.equal(invoice.balanceCents, 0);

  // Le tableau de bord voit le chiffre d'affaires HT et l'encaissement
  const dash = await getDashboard(ctx);
  assert.equal(dash.kpis.revenue.cents, 225_000_00);
  assert.equal(dash.kpis.collected.cents, 247_500_00);

  // Retour arrière : suppression des paiements puis annulation → stock restitué
  await deletePayment(ctx, p1.paymentId);
  ({ invoice } = await getInvoice(ctx, invoiceId));
  assert.equal(invoice.status, "PARTIALLY_PAID");
  const remaining = await db.payment.findMany({ where: { invoiceId } });
  for (const p of remaining) await deletePayment(ctx, p.id);
  ({ invoice } = await getInvoice(ctx, invoiceId));
  assert.equal(invoice.status, "ISSUED");
  await cancelInvoice(ctx, invoiceId);
  assert.equal(await stockOf(product.id), 10);

  // La numérotation continue sans trou ni doublon
  const second = await createInvoice(ctx, documentInput(client.id, [{ quantity: 1, unitPrice: 10_000_00 }]));
  assert.equal((await issueInvoice(ctx, second.id)).number, `FAC-${year}-0002`);
});

test("émissions simultanées : numéros uniques et consécutifs", async () => {
  const { ctx } = await createCompany("Concurrence");
  const client = await sampleClient(ctx);
  const drafts = await Promise.all(
    Array.from({ length: 8 }, () => createInvoice(ctx, documentInput(client.id, [{ quantity: 1, unitPrice: 1_000_00 }]))),
  );
  const numbers = await Promise.all(drafts.map((d) => issueInvoice(ctx, d.id).then((r) => r.number)));
  const year = Number(todayISO().slice(0, 4));
  assert.deepEqual([...numbers].sort(), Array.from({ length: 8 }, (_, i) => `FAC-${year}-${String(i + 1).padStart(4, "0")}`));
});

test("PDF de facture et alertes de retard", async () => {
  const { ctx } = await createCompany("PDF et rappels");
  const client = await sampleClient(ctx);
  const past = addDays(todayISO(), -45);
  const inv = await createInvoice(ctx, { ...documentInput(client.id, [{ description: "Maintenance annuelle", quantity: 1, unitPrice: 50_000_00 }]), issueDate: past, secondaryDate: addDays(past, 30) });
  await issueInvoice(ctx, inv.id);

  const pdf = await buildDocumentPdf(ctx, "INVOICE", inv.id);
  assert.equal(Buffer.from(pdf.bytes.subarray(0, 5)).toString(), "%PDF-");
  assert.match(pdf.fileName, /^facture-FAC-\d{4}-0001\.pdf$/);

  await refreshAlerts(ctx.companyId);
  await refreshAlerts(ctx.companyId); // rejouable sans doublon
  const notes = await listNotifications(ctx);
  const overdue = notes.filter((n: { type: string }) => n.type === "INVOICE_OVERDUE");
  assert.equal(overdue.length, 1);
});
