import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/server/session.ts";
import { getQuote } from "@/lib/server/services/documents.ts";
import { editorOptions, orNotFound } from "@/lib/server/page-utils.ts";
import { quoteRules, type QuoteStatus } from "@/lib/domain/status.ts";
import { PageHeader } from "@/components/ui.tsx";
import { DocumentEditor } from "@/components/document-editor.tsx";
import { saveQuoteAction } from "@/app/actions/documents.ts";

export const metadata = { title: "Modifier le devis" };

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("quotes.manage");
  const { id } = await params;
  const q = await orNotFound(getQuote(ctx, id));
  if (!quoteRules.canEdit(q.status as QuoteStatus)) redirect(`/app/devis/${id}`);
  const { clients, products, defaults } = await editorOptions(ctx, "QUOTE");
  return (
    <>
      <PageHeader title={`Modifier le devis ${q.number}`} back={{ href: `/app/devis/${id}`, label: q.number ?? "Devis" }} />
      <DocumentEditor
        kind="QUOTE"
        id={q.id}
        action={saveQuoteAction}
        clients={clients.some((c) => c.id === q.client.id) ? clients : [{ id: q.client.id, name: q.client.name }, ...clients]}
        products={products}
        currency={ctx.currency}
        defaultTaxRate={defaults.defaultTaxRate}
        cancelHref={`/app/devis/${id}`}
        defaults={{ clientId: q.client.id, issueDate: q.issueDate, secondaryDate: q.secondaryDate, notes: q.notes, terms: q.terms, lines: q.lines }}
      />
    </>
  );
}
