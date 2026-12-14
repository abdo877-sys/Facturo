import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { getQuote } from "@/lib/server/services/documents.ts";
import { getCompanySettings } from "@/lib/server/services/settings.ts";
import { orNotFound } from "@/lib/server/page-utils.ts";
import { canTransitionQuote, quoteRules, QUOTE_STATUS_LABELS, type QuoteStatus } from "@/lib/domain/status.ts";
import { PageHeader, QuoteStatusBadge } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { DocumentPaper } from "@/components/document-paper.tsx";
import { convertQuoteAction, deleteQuoteAction, quoteStatusAction } from "@/app/actions/documents.ts";

const STATUS_ACTIONS: { to: QuoteStatus; label: string }[] = [
  { to: "SENT", label: "Marquer comme envoyé" },
  { to: "ACCEPTED", label: "Marquer comme accepté" },
  { to: "REJECTED", label: "Marquer comme refusé" },
  { to: "EXPIRED", label: "Marquer comme expiré" },
  { to: "DRAFT", label: "Repasser en brouillon" },
];

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("quotes.view");
  const { id } = await params;
  const [q, company] = await Promise.all([orNotFound(getQuote(ctx, id)), getCompanySettings(ctx)]);
  const status = q.status as QuoteStatus;
  const canManage = ctx.permissions.has("quotes.manage");

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">Devis {q.number} <QuoteStatusBadge status={q.status} /></span>}
        description={`Client : ${q.client.name}`}
        back={{ href: "/app/devis", label: "Devis" }}
        actions={
          <>
            <a className="btn-secondary" href={`/api/documents/devis/${q.id}/pdf`} target="_blank" rel="noopener">Télécharger le PDF</a>
            {canManage && quoteRules.canEdit(status) && <Link className="btn-secondary" href={`/app/devis/${q.id}/modifier`}>Modifier</Link>}
            {ctx.permissions.has("invoices.manage") && quoteRules.canConvert(status) && (
              <ActionButton action={convertQuoteAction} fields={{ id: q.id }} className="btn-primary" pendingText="Conversion…">
                Convertir en facture
              </ActionButton>
            )}
          </>
        }
      />

      {q.linkedId && (
        <p className="mb-4 rounded-lg border border-lagoon-100 bg-lagoon-50 px-4 py-3 text-sm text-lagoon-700">
          Ce devis a été converti en facture.{" "}
          <Link className="font-semibold underline" href={`/app/factures/${q.linkedId}`}>Ouvrir la facture {q.linkedNumber}</Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <DocumentPaper doc={q} company={company} currency={company.currency} />
        {canManage && (
          <aside className="space-y-4">
            <div className="panel p-4">
              <p className="mb-3 text-sm font-bold text-port-900">Suivi du devis</p>
              <p className="mb-3 text-sm text-port-600">Statut actuel : {QUOTE_STATUS_LABELS[status]}</p>
              <div className="flex flex-col gap-2">
                {STATUS_ACTIONS.filter((a) => canTransitionQuote(status, a.to)).map((a) => (
                  <ActionButton key={a.to} action={quoteStatusAction} fields={{ id: q.id, status: a.to }} className="btn-secondary w-full" block>
                    {a.label}
                  </ActionButton>
                ))}
              </div>
            </div>
            {quoteRules.canDelete(status) && (
              <ActionButton action={deleteQuoteAction} fields={{ id: q.id }} className="btn-danger w-full" block confirm={`Supprimer le devis ${q.number} ?`}>
                Supprimer le devis
              </ActionButton>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
