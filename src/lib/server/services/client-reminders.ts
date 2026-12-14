import { AppError } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { db } from "../db.ts";
import { getInvoice } from "./documents.ts";
import { buildDocumentPdf } from "./pdf.ts";
import { sendMail } from "../mailer.ts";
import { audit } from "../helpers.ts";
import { formatMoney } from "../../domain/money.ts";
import { formatDateFR } from "../../domain/dates.ts";

/**
 * Envoie au client un rappel de paiement par e-mail, avec la facture en PDF.
 * Disponible avec les formules qui incluent les rappels par e-mail.
 * Retourne delivered=false si aucun serveur SMTP n'est configuré (l'e-mail est alors écrit dans la console).
 */
export async function sendInvoiceReminder(ctx: TenantContext, invoiceId: string): Promise<{ delivered: boolean; to: string }> {
  requirePermission(ctx, "invoices.manage");
  requireWritable(ctx);
  if (!ctx.plan.emailReminders)
    throw new AppError("LIMIT", "Les rappels par e-mail ne sont pas inclus dans votre formule.");

  const { invoice } = await getInvoice(ctx, invoiceId);
  if (invoice.status !== "ISSUED" && invoice.status !== "PARTIALLY_PAID")
    throw new AppError("CONFLICT", "Seule une facture émise et non soldée peut faire l'objet d'un rappel.");
  const to = invoice.client.email;
  if (!to) throw new AppError("VALIDATION", "Ce client n'a pas d'adresse e-mail. Ajoutez-la dans sa fiche.");

  const company = await db.company.findUniqueOrThrow({
    where: { id: ctx.companyId },
    select: { name: true, email: true, phone: true, currency: true },
  });
  const { bytes, fileName } = await buildDocumentPdf(ctx, "INVOICE", invoiceId);
  const balance = formatMoney(invoice.balanceCents, company.currency);
  const due = invoice.secondaryDate ? formatDateFR(invoice.secondaryDate) : null;

  const text = [
    "Bonjour,",
    "",
    `Sauf erreur de notre part, la facture ${invoice.number} d'un montant restant de ${balance}${due ? `, échue le ${due},` : ""} n'a pas encore été entièrement réglée.`,
    "Vous la trouverez en pièce jointe. Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.",
    "",
    "Cordialement,",
    company.name,
    [company.phone, company.email].filter(Boolean).join(" · "),
  ].join("\n");

  const result = await sendMail({
    to,
    subject: `Rappel : facture ${invoice.number} — ${company.name}`,
    text,
    attachments: [{ filename: fileName, content: bytes, contentType: "application/pdf" }],
  });
  await audit(db, ctx, "invoice.reminder", "Invoice", invoiceId, result.delivered ? "envoyé" : "SMTP non configuré");
  return { delivered: result.delivered, to };
}
