import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { getInvoice } from "@/lib/server/services/documents.ts";
import { getCompanySettings } from "@/lib/server/services/settings.ts";
import { orNotFound } from "@/lib/server/page-utils.ts";
import { invoiceRules, PAYMENT_METHOD_LABELS, type InvoiceStatus, type PaymentMethod } from "@/lib/domain/status.ts";
import { formatDateFR, todayISO } from "@/lib/domain/dates.ts";
import { InvoiceStatusBadge, Money, Notice, PageHeader } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { DocumentPaper } from "@/components/document-paper.tsx";
import { PaymentForm } from "@/components/forms/payment-form.tsx";
import { cancelInvoiceAction, deleteInvoiceAction, issueInvoiceAction, remindInvoiceAction } from "@/app/actions/documents.ts";
import { deletePaymentAction } from "@/app/actions/payments.ts";

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { ctx } = await requireTenant("invoices.view");
  const { id } = await params;
  const sp = await searchParams;
  const [{ invoice: inv, payments }, company] = await Promise.all([orNotFound(getInvoice(ctx, id)), getCompanySettings(ctx)]);
  const status = inv.status as InvoiceStatus;
  const canManage = ctx.permissions.has("invoices.manage");
  const canPay = ctx.permissions.has("payments.manage") && invoiceRules.canReceivePayment(status);
  const cur = company.currency;

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{inv.number ? `Facture ${inv.number}` : "Facture brouillon"} <InvoiceStatusBadge status={inv.displayStatus} /></span>}
        description={<>Client : <Link className="font-medium text-port-800 hover:text-brand-700" href={`/app/clients/${inv.client.id}`}>{inv.client.name}</Link></>}
        back={{ href: "/app/factures", label: "Factures" }}
        actions={
          <>
            <a className="btn-secondary" href={`/api/documents/factures/${inv.id}/pdf`} target="_blank" rel="noopener">Télécharger le PDF</a>
            {canManage && invoiceRules.canEdit(status) && <Link className="btn-secondary" href={`/app/factures/${inv.id}/modifier`}>Modifier</Link>}
            {canManage && invoiceRules.canIssue(status) && (
              <ActionButton
                action={issueInvoiceAction}
                fields={{ id: inv.id }}
                className="btn-primary"
                pendingText="Émission…"
                confirm="Émettre la facture ? Elle recevra un numéro définitif et ne pourra plus être modifiée."
              >
                Émettre la facture
              </ActionButton>
            )}
          </>
        }
      />

      {sp["depuis-devis"] && <div className="mb-4"><Notice tone="green">Facture créée à partir du devis {inv.linkedNumber}. Relisez-la puis émettez-la.</Notice></div>}
      {sp["emission-echouee"] && <div className="mb-4"><Notice tone="amber">La facture a été enregistrée en brouillon, mais son émission a échoué (par exemple : quota mensuel de votre formule atteint).</Notice></div>}
      {inv.linkedId && !sp["depuis-devis"] && (
        <p className="mb-4 text-sm text-port-600">
          Issue du devis <Link className="font-semibold text-brand-700" href={`/app/devis/${inv.linkedId}`}>{inv.linkedNumber}</Link>.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <DocumentPaper doc={inv} company={company} currency={cur} />

        <aside className="space-y-4">
          {status !== "DRAFT" && status !== "CANCELLED" && (
            <div className="panel p-4">
              <p className="text-sm text-port-600">Reste à payer</p>
              <p className={`text-2xl font-bold ${inv.balanceCents > 0 ? "text-port-950" : "text-lagoon-700"}`}>
                <Money cents={inv.balanceCents} currency={cur} />
              </p>
              <div className="mt-3 h-2 rounded-full bg-salt-100" aria-hidden>
                <div className="h-2 rounded-full bg-lagoon-500" style={{ width: `${inv.totalCents ? Math.min(100, (inv.paidCents / inv.totalCents) * 100) : 0}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-port-600">
                <Money cents={inv.paidCents} currency={cur} /> encaissés sur <Money cents={inv.totalCents} currency={cur} />
              </p>
            </div>
          )}

          {canPay && (
            <div className="panel p-4">
              <p className="mb-3 text-sm font-bold text-port-900">Enregistrer un paiement</p>
              <PaymentForm invoiceId={inv.id} balanceCents={inv.balanceCents} currency={cur} today={todayISO()} />
            </div>
          )}

          {payments.length > 0 && (
            <div className="panel">
              <p className="border-b border-salt-100 px-4 py-3 text-sm font-bold text-port-900">Paiements reçus</p>
              <ul className="divide-y divide-salt-100">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <Money cents={p.amountCents} currency={cur} className="font-semibold" />
                      <p className="text-xs text-port-600">
                        {formatDateFR(p.date)}, {PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}
                        {p.reference ? `, réf. ${p.reference}` : ""}
                      </p>
                    </div>
                    {ctx.permissions.has("payments.manage") && (
                      <ActionButton action={deletePaymentAction} fields={{ id: p.id }} className="btn-ghost btn-sm text-coral-600" confirm="Supprimer ce paiement ? Le reste à payer sera recalculé.">
                        Supprimer
                      </ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canManage && invoiceRules.canReceivePayment(status) && (
            <div className="panel p-4">
              <p className="mb-1 text-sm font-bold text-port-900">Relancer le client</p>
              {ctx.plan.emailReminders ? (
                <>
                  <p className="mb-3 text-xs text-port-600">
                    {inv.client.email ? `Un e-mail de rappel avec la facture en PDF sera envoyé à ${inv.client.email}.` : "Ajoutez l'adresse e-mail du client pour pouvoir le relancer."}
                  </p>
                  {inv.client.email && (
                    <ActionButton action={remindInvoiceAction} fields={{ id: inv.id }} className="btn-secondary w-full" block pendingText="Envoi…" confirm={`Envoyer un rappel de paiement à ${inv.client.email} ?`}>
                      Envoyer un rappel par e-mail
                    </ActionButton>
                  )}
                </>
              ) : (
                <p className="text-xs text-port-600">Les rappels par e-mail sont inclus dans les formules Pro et Entreprise.</p>
              )}
            </div>
          )}

          {canManage && (invoiceRules.canCancel(status, inv.paidCents) || invoiceRules.canDelete(status)) && (
            <div className="space-y-2">
              {invoiceRules.canCancel(status, inv.paidCents) && (
                <ActionButton
                  action={cancelInvoiceAction}
                  fields={{ id: inv.id }}
                  className="btn-danger w-full"
                  block
                  confirm="Annuler cette facture ? Son numéro reste réservé et le stock vendu est réintégré. Cette action est définitive."
                >
                  Annuler la facture
                </ActionButton>
              )}
              {invoiceRules.canDelete(status) && (
                <ActionButton action={deleteInvoiceAction} fields={{ id: inv.id }} className="btn-danger w-full" block confirm="Supprimer ce brouillon ?">
                  Supprimer le brouillon
                </ActionButton>
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
