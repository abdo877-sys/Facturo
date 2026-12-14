import { requireTenant } from "@/lib/server/session.ts";
import { editorOptions } from "@/lib/server/page-utils.ts";
import { PageHeader } from "@/components/ui.tsx";
import { DocumentEditor } from "@/components/document-editor.tsx";
import { saveQuoteAction } from "@/app/actions/documents.ts";

export const metadata = { title: "Nouveau devis" };

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("quotes.manage");
  const sp = await searchParams;
  const { clients, products, defaults } = await editorOptions(ctx, "QUOTE");
  return (
    <>
      <PageHeader title="Nouveau devis" description="Le numéro est attribué à l'enregistrement." back={{ href: "/app/devis", label: "Devis" }} />
      <DocumentEditor
        kind="QUOTE"
        action={saveQuoteAction}
        clients={clients}
        products={products}
        currency={ctx.currency}
        defaultTaxRate={defaults.defaultTaxRate}
        cancelHref="/app/devis"
        defaults={{
          clientId: clients.some((c) => c.id === sp.client) ? sp.client! : "",
          issueDate: defaults.issueDate,
          secondaryDate: defaults.secondaryDate,
          notes: null,
          terms: defaults.terms,
          lines: [],
        }}
      />
    </>
  );
}
