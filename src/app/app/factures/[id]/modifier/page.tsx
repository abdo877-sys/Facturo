import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/server/session.ts";
import { getInvoice } from "@/lib/server/services/documents.ts";
import { editorOptions, orNotFound } from "@/lib/server/page-utils.ts";
import { PageHeader } from "@/components/ui.tsx";
import { DocumentEditor } from "@/components/document-editor.tsx";
import { saveInvoiceAction } from "@/app/actions/documents.ts";

export const metadata = { title: "Modifier la facture" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("invoices.manage");
  const { id } = await params;
  const { invoice: inv } = await orNotFound(getInvoice(ctx, id));
  if (inv.status !== "DRAFT") redirect(`/app/factures/${id}`);
  const { clients, products, defaults } = await editorOptions(ctx, "INVOICE");
  return (
    <>
      <PageHeader title="Modifier le brouillon" back={{ href: `/app/factures/${id}`, label: "Facture" }} />
      <DocumentEditor
        kind="INVOICE"
        id={inv.id}
        action={saveInvoiceAction}
        clients={clients.some((c) => c.id === inv.client.id) ? clients : [{ id: inv.client.id, name: inv.client.name }, ...clients]}
        products={products}
        currency={ctx.currency}
        defaultTaxRate={defaults.defaultTaxRate}
        cancelHref={`/app/factures/${id}`}
        defaults={{ clientId: inv.client.id, issueDate: inv.issueDate, secondaryDate: inv.secondaryDate, notes: inv.notes, terms: inv.terms, lines: inv.lines }}
      />
    </>
  );
}
