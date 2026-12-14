import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listQuotes } from "@/lib/server/services/documents.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { EmptyState, FilterTabs, Money, Notice, PageHeader, Pagination, QuoteStatusBadge, SearchForm } from "@/components/ui.tsx";

export const metadata = { title: "Devis" };

const TABS = [
  { key: "", label: "Tous" },
  { key: "DRAFT", label: "Brouillons" },
  { key: "SENT", label: "Envoyés" },
  { key: "ACCEPTED", label: "Acceptés" },
  { key: "CONVERTED", label: "Convertis" },
  { key: "REJECTED", label: "Refusés" },
];

export default async function QuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("quotes.view");
  const sp = await searchParams;
  const status = sp.statut ?? "";
  const data = await listQuotes(ctx, { status: status || undefined, q: sp.q, page: pageParam(sp.page) });
  const link = (params: Record<string, string>) => `/app/devis?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`;

  return (
    <>
      <PageHeader
        title="Devis"
        description="Proposez vos prix, suivez les réponses et transformez les devis acceptés en factures."
        actions={ctx.permissions.has("quotes.manage") && <Link className="btn-primary" href="/app/devis/nouveau">Nouveau devis</Link>}
      />
      {sp.supprime && <div className="mb-4"><Notice tone="green">Devis supprimé.</Notice></div>}
      <div className="panel">
        <FilterTabs active={status} items={TABS.map((t) => ({ key: t.key, label: t.label, href: link({ statut: t.key }) }))} />
        <div className="border-b border-salt-100 p-4">
          <SearchForm defaultValue={sp.q} placeholder="Numéro ou client" hidden={status ? { statut: status } : undefined} />
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            title="Aucun devis"
            text="Un devis se crée en quelques lignes et se convertit en facture en un clic."
            action={ctx.permissions.has("quotes.manage") ? <Link className="btn-primary" href="/app/devis/nouveau">Créer un devis</Link> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Numéro</th><th>Client</th><th>Date</th><th>Validité</th><th>Statut</th><th className="text-right">Total TTC</th></tr>
              </thead>
              <tbody>
                {data.items.map((q) => (
                  <tr key={q.id} className="row-link">
                    <td><Link href={`/app/devis/${q.id}`} className="font-semibold text-port-900 hover:text-brand-700">{q.number}</Link></td>
                    <td className="text-port-700">{q.clientName}</td>
                    <td className="text-port-600">{formatDateFR(q.issueDate)}</td>
                    <td className="text-port-600">{formatDateFR(q.validUntil)}</td>
                    <td><QuoteStatusBadge status={q.status} /></td>
                    <td className="text-right font-semibold"><Money cents={q.totalCents} currency={ctx.currency} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => link({ statut: status, q: sp.q ?? "", page: String(p) })} />
      </div>
    </>
  );
}
