import type { Cents } from "./money.ts";

/* ---------- Factures ---------- */

/** Statut stocké en base. */
export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
/** Statut affiché (ajoute « en retard », calculé à partir de l'échéance). */
export type InvoiceDisplayStatus = InvoiceStatus | "OVERDUE";

export const INVOICE_STATUS_LABELS: Record<InvoiceDisplayStatus, string> = {
  DRAFT: "Brouillon",
  ISSUED: "Émise",
  PARTIALLY_PAID: "Partiellement payée",
  PAID: "Payée",
  CANCELLED: "Annulée",
  OVERDUE: "En retard",
};

/** Statut après un paiement (ou la suppression d'un paiement). */
export function paymentStatusFor(totalCents: Cents, paidCents: Cents): "ISSUED" | "PARTIALLY_PAID" | "PAID" {
  if (paidCents <= 0) return "ISSUED";
  if (paidCents >= totalCents) return "PAID";
  return "PARTIALLY_PAID";
}

export function displayInvoiceStatus(
  status: InvoiceStatus,
  dueDateIso: string | null,
  todayIso: string,
): InvoiceDisplayStatus {
  if ((status === "ISSUED" || status === "PARTIALLY_PAID") && dueDateIso && dueDateIso < todayIso) return "OVERDUE";
  return status;
}

export const invoiceRules = {
  canEdit: (s: InvoiceStatus) => s === "DRAFT",
  canDelete: (s: InvoiceStatus) => s === "DRAFT",
  canIssue: (s: InvoiceStatus) => s === "DRAFT",
  canReceivePayment: (s: InvoiceStatus) => s === "ISSUED" || s === "PARTIALLY_PAID",
  /** Une facture émise ne peut être annulée que si aucun paiement n'a été enregistré. */
  canCancel: (s: InvoiceStatus, paidCents: Cents) => (s === "ISSUED" || s === "PARTIALLY_PAID") && paidCents === 0,
};

/** Vérifie qu'un paiement est acceptable. Retourne un message d'erreur ou null. */
export function validatePaymentAmount(amountCents: Cents, totalCents: Cents, alreadyPaidCents: Cents): string | null {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return "Le montant doit être supérieur à zéro.";
  const balance = totalCents - alreadyPaidCents;
  if (balance <= 0) return "Cette facture est déjà entièrement payée.";
  if (amountCents > balance) return "Le montant dépasse le reste à payer.";
  return null;
}

/* ---------- Devis ---------- */

export type QuoteStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "CONVERTED";

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  DRAFT: "Brouillon",
  SENT: "Envoyé",
  ACCEPTED: "Accepté",
  REJECTED: "Refusé",
  EXPIRED: "Expiré",
  CONVERTED: "Converti en facture",
};

const QUOTE_TRANSITIONS: Record<QuoteStatus, QuoteStatus[]> = {
  DRAFT: ["SENT", "ACCEPTED", "REJECTED"],
  SENT: ["ACCEPTED", "REJECTED", "EXPIRED", "DRAFT"],
  ACCEPTED: ["CONVERTED", "SENT"],
  REJECTED: ["DRAFT"],
  EXPIRED: ["DRAFT", "SENT"],
  CONVERTED: [],
};

export function canTransitionQuote(from: QuoteStatus, to: QuoteStatus): boolean {
  return QUOTE_TRANSITIONS[from].includes(to);
}

export const quoteRules = {
  canEdit: (s: QuoteStatus) => s === "DRAFT" || s === "SENT" || s === "REJECTED" || s === "EXPIRED",
  canDelete: (s: QuoteStatus) => s !== "CONVERTED",
  canConvert: (s: QuoteStatus) => s === "DRAFT" || s === "SENT" || s === "ACCEPTED",
};

/* ---------- Paiements ---------- */

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY" | "CHEQUE" | "CARD" | "OTHER";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Espèces",
  BANK_TRANSFER: "Virement bancaire",
  MOBILE_MONEY: "Mobile money (D-Money, Waafi…)",
  CHEQUE: "Chèque",
  CARD: "Carte bancaire",
  OTHER: "Autre",
};
