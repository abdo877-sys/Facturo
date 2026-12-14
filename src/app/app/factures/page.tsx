import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listInvoices, type InvoiceFilter } from "@/lib/server/services/documents.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { EmptyState, FilterTabs, InvoiceStatusBadge, Money, Notice, PageHeader, Pagination, SearchForm } from "@/components/ui.tsx";

export const metadata = { title: "Factures" };

const TABS: { key: InvoiceFilter; label: string }[] = [
  { key: "ALL", label: "Toutes" },
  { key: "DRAFT", label: "Brouillons" },
  { key: "UNPAID", label: "À encaisser" },
  { key: "OVERDUE", label: "En retard" },
  { key: "PAID", label: "Payées" },
  { key: "CANCELLED", label: "Annulées" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("invoices.view");
  const sp = await searchParams;
  const filter = (TABS.find((t) => t.key === sp.filtre)?.key ?? "ALL") as InvoiceFilter;
  const data = await listInvoices(ctx, { filter, q: sp.q, page: pageParam(sp.page) });
  const link = (params: Record<string, string>) => `/app/factures?${new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== "ALL"))}`;

  return (
    <>
      <PageHeader
        title="Factures"
        description="Les factures reçoivent leur numéro définitif au moment de l'émission, sans trou dans la numérotation."
        actions={ctx.permissions.has("invoices.manage") && <Link className="btn-primary" href="/app/factures/nouveau">Nouvelle facture</Link>}
      />
      {sp.supprime && <div className="mb-4"><Notice tone="green">Brouillon supprimé.</Notice></div>}
      <div className="panel">
        <FilterTabs active={filter} items={TABS.map((t) => ({ key: t.key, label: t.label, href: link({ filtre: t.key }) }))} />
        <div className="border-b border-salt-100 p-4">
          <SearchForm defaultValue={sp.q} placeholder="Numéro ou client" hidden={filter !== "ALL" ? { filtre: filter } : undefined} />
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            title="Aucune facture ici"
            text={filter === "OVERDUE" ? "Aucune facture en retard de paiement." : "Créez une facture ou convertissez un devis accepté."}
            action={ctx.permissions.has("invoices.manage") && filter === "ALL" ? <Link className="btn-primary" href="/app/factures/nouveau">Créer une facture</Link> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Numéro</th><th>Client</th><th>Date</th><th>Échéance</th><th>Statut</th><th className="text-right">Total TTC</th><th className="text-right">Reste dû</th></tr>
              </thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.id} className="row-link">
                    <td><Link href={`/app/factures/${i.id}`} className="font-semibold text-port-900 hover:text-brand-700">{i.number ?? "Brouillon"}</Link></td>
                    <td className="text-port-700">{i.clientName}</td>
                    <td className="text-port-600">{formatDateFR(i.issueDate)}</td>
                    <td className={i.displayStatus === "OVERDUE" ? "font-semibold text-coral-600" : "text-port-600"}>{formatDateFR(i.dueDate)}</td>
                    <td><InvoiceStatusBadge status={i.displayStatus} /></td>
                    <td className="text-right font-semibold"><Money cents={i.totalCents} currency={ctx.currency} /></td>
                    <td className="text-right">{i.balanceCents > 0 ? <Money cents={i.balanceCents} currency={ctx.currency} className="font-semibold" /> : <span className="text-port-600">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => link({ filtre: filter, q: sp.q ?? "", page: String(p) })} />
      </div>
    </>
  );
}
