import { db } from "../db.ts";
import { notFound } from "../errors.ts";
import type { TenantContext } from "../context.ts";
import { getInvoice, getQuote, type DocumentView } from "./documents.ts";
import { computeDocument } from "../../domain/totals.ts";
import { renderDocumentPdf, pdfFileName, type DocumentPdfData } from "../../pdf/document-pdf.ts";

/** Construit le PDF d'une facture ou d'un devis de l'entreprise active. */
export async function buildDocumentPdf(ctx: TenantContext, kind: "INVOICE" | "QUOTE", id: string) {
  let doc: DocumentView;
  if (kind === "INVOICE") doc = (await getInvoice(ctx, id)).invoice; // vérifie invoices.view + appartenance
  else doc = await getQuote(ctx, id); // vérifie quotes.view + appartenance

  const company = await db.company.findUnique({ where: { id: ctx.companyId } });
  if (!company) throw notFound("Entreprise");

  const breakdown = computeDocument(
    doc.lines.map((l) => ({
      quantity: l.quantity,
      unitPriceCents: l.unitPriceCents,
      discountPercent: l.discountPercent,
      taxRate: l.taxRate,
    })),
  ).taxBreakdown;

  const watermark = doc.status === "DRAFT" ? "BROUILLON" : doc.status === "CANCELLED" ? "ANNULÉE" : null;

  const data: DocumentPdfData = {
    kind,
    number: doc.number,
    issueDate: doc.issueDate,
    secondaryDate: doc.secondaryDate,
    currency: company.currency,
    primaryColor: company.primaryColor,
    watermark,
    company: {
      name: company.name,
      legalName: company.legalName,
      address: company.address,
      city: company.city,
      country: company.country,
      phone: company.phone,
      email: company.email,
      taxId: company.taxId,
      tradeRegister: company.tradeRegister,
      bankDetails: company.bankDetails,
      footer: company.invoiceFooter,
      logo: company.logo ? new Uint8Array(company.logo) : null,
    },
    client: {
      name: doc.client.name,
      contactName: doc.client.contactName,
      address: doc.client.address,
      city: doc.client.city,
      phone: doc.client.phone,
      email: doc.client.email,
      taxId: doc.client.taxId,
    },
    lines: doc.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPriceCents: l.unitPriceCents,
      discountPercent: l.discountPercent,
      taxRate: l.taxRate,
      subtotalCents: l.subtotalCents,
    })),
    totals: {
      subtotalCents: doc.subtotalCents,
      discountCents: doc.discountCents,
      taxBreakdown: breakdown.map((b) => ({ rate: b.rate, taxCents: b.taxCents })),
      taxCents: doc.taxCents,
      totalCents: doc.totalCents,
      ...(kind === "INVOICE" && doc.status !== "DRAFT" && doc.status !== "CANCELLED"
        ? { paidCents: doc.paidCents, balanceCents: doc.balanceCents }
        : {}),
    },
    notes: doc.notes,
    terms: doc.terms,
  };

  return { bytes: renderDocumentPdf(data), fileName: pdfFileName(kind, doc.number) };
}
