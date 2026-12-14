"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parse } from "@/lib/domain/validation.ts";
import { documentSchema } from "@/lib/domain/schemas.ts";
import type { QuoteStatus } from "@/lib/domain/status.ts";
import {
  cancelInvoice,
  convertQuoteToInvoice,
  createInvoice,
  createQuote,
  deleteInvoice,
  deleteQuote,
  issueInvoice,
  setQuoteStatus,
  updateInvoice,
  updateQuote,
} from "@/lib/server/services/documents.ts";
import { sendInvoiceReminder } from "@/lib/server/services/client-reminders.ts";
import { formId, formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { requireTenant } from "@/lib/server/session.ts";

/* ------------------------------------------------------------------ Devis */

export async function saveQuoteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("quotes.manage");
  const parsed = parse(documentSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  let id = fd.get("id") ? String(fd.get("id")) : null;
  const res = await runAction(async () => {
    if (id) await updateQuote(ctx, formId(fd), parsed.data);
    else id = (await createQuote(ctx, parsed.data)).id;
  });
  if (!res?.ok) return res;
  revalidatePath("/app/devis");
  redirect(`/app/devis/${id}`);
}

const QUOTE_TARGETS: QuoteStatus[] = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"];

export async function quoteStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("quotes.manage");
  const to = String(fd.get("status") ?? "") as QuoteStatus;
  if (!QUOTE_TARGETS.includes(to)) return { ok: false, message: "Statut invalide." };
  return runAction(async () => {
    await setQuoteStatus(ctx, formId(fd), to);
    revalidatePath("/app/devis");
    return { ok: true, message: "Statut du devis mis à jour." };
  });
}

export async function convertQuoteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  let invoiceId = "";
  const res = await runAction(async () => {
    invoiceId = await convertQuoteToInvoice(ctx, formId(fd));
  });
  if (!res?.ok) return res;
  revalidatePath("/app/devis");
  revalidatePath("/app/factures");
  redirect(`/app/factures/${invoiceId}?depuis-devis=1`);
}

export async function deleteQuoteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("quotes.manage");
  const res = await runAction(() => deleteQuote(ctx, formId(fd)));
  if (!res?.ok) return res;
  revalidatePath("/app/devis");
  redirect("/app/devis?supprime=1");
}

/* ------------------------------------------------------------------ Factures */

export async function saveInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  const parsed = parse(documentSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  let id = fd.get("id") ? String(fd.get("id")) : null;
  const issueNow = fd.get("intent") === "issue";
  const res = await runAction(async () => {
    let invoiceId: string;
    if (id) {
      invoiceId = formId(fd);
      await updateInvoice(ctx, invoiceId, parsed.data);
    } else {
      invoiceId = (await createInvoice(ctx, parsed.data)).id;
      id = invoiceId;
    }
    if (issueNow) await issueInvoice(ctx, invoiceId);
  });
  if (!res?.ok) {
    // La facture a pu être créée en brouillon avant l'échec de l'émission : on l'ouvre.
    if (id && issueNow) redirect(`/app/factures/${id}?emission-echouee=1`);
    return res;
  }
  revalidatePath("/app/factures");
  redirect(`/app/factures/${id}`);
}

export async function issueInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  return runAction(async () => {
    const { number } = await issueInvoice(ctx, formId(fd));
    revalidatePath("/app/factures");
    return { ok: true, message: `Facture émise sous le numéro ${number}.` };
  });
}

export async function cancelInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  return runAction(async () => {
    await cancelInvoice(ctx, formId(fd));
    revalidatePath("/app/factures");
    return { ok: true, message: "Facture annulée. Le stock a été réintégré." };
  });
}

export async function deleteInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  const res = await runAction(() => deleteInvoice(ctx, formId(fd)));
  if (!res?.ok) return res;
  revalidatePath("/app/factures");
  redirect("/app/factures?supprime=1");
}

export async function remindInvoiceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx } = await requireTenant("invoices.manage");
  return runAction(async () => {
    const { delivered, to } = await sendInvoiceReminder(ctx, formId(fd));
    return delivered
      ? { ok: true, message: `Rappel envoyé à ${to}.` }
      : {
          ok: true,
          message:
            "Aucun serveur d'envoi d'e-mails n'est configuré (SMTP) : le rappel n'a pas été envoyé, son contenu a été écrit dans le journal du serveur.",
        };
  });
}
