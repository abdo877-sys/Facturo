import { requireTenant } from "@/lib/server/session.ts";
import { editorOptions } from "@/lib/server/page-utils.ts";
import { PageHeader } from "@/components/ui.tsx";
import { DocumentEditor } from "@/components/document-editor.tsx";
import { saveInvoiceAction } from "@/app/actions/documents.ts";

export const metadata = { title: "Nouvelle facture" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("invoices.manage");
  const sp = await searchParams;
  const { clients, products, defaults } = await editorOptions(ctx, "INVOICE");
  return (
    <>
      <PageHeader
        title="Nouvelle facture"
        description="Enregistrez un brouillon pour le relire, ou émettez directement : le numéro est attribué à l'émission."
        back={{ href: "/app/factures", label: "Factures" }}
      />
      <DocumentEditor
        kind="INVOICE"
        action={saveInvoiceAction}
        clients={clients}
        products={products}
        currency={ctx.currency}
        defaultTaxRate={defaults.defaultTaxRate}
        cancelHref="/app/factures"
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
