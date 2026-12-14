import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listMovements, stockOverview } from "@/lib/server/services/stock.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatQuantity } from "@/lib/domain/money.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { Badge, EmptyState, Money, Notice, PageHeader, Pagination, Panel } from "@/components/ui.tsx";
import { StockMovementForm } from "@/components/forms/stock-form.tsx";

export const metadata = { title: "Stock" };

const MOVE_LABELS: Record<string, { label: string; tone: "green" | "red" | "blue" | "amber" | "neutral" }> = {
  IN: { label: "Entrée", tone: "green" },
  OUT: { label: "Sortie", tone: "red" },
  ADJUSTMENT: { label: "Inventaire", tone: "blue" },
  SALE: { label: "Vente", tone: "neutral" },
  RETURN: { label: "Retour (facture annulée)", tone: "amber" },
};

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("stock.view");
  const sp = await searchParams;
  if (!ctx.plan.stockModule) {
    return (
      <>
        <PageHeader title="Stock" />
        <Notice tone="amber">La gestion des stocks est incluse dans les formules Pro et Entreprise.</Notice>
      </>
    );
  }
  const [overview, moves] = await Promise.all([stockOverview(ctx), listMovements(ctx, { page: pageParam(sp.page) })]);
  const canManage = ctx.permissions.has("stock.manage");
  const cur = ctx.currency;

  return (
    <>
      <PageHeader title="Stock" description="Quantités en stock, alertes de réapprovisionnement et historique des mouvements." />

      <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-salt-200 bg-salt-200 sm:grid-cols-3">
        <div className="bg-white px-5 py-4"><p className="text-sm text-port-600">Articles suivis</p><p className="num mt-1 text-2xl font-bold">{overview.products.length}</p></div>
        <div className="bg-white px-5 py-4"><p className="text-sm text-port-600">Valeur du stock (prix d'achat)</p><p className="mt-1 text-2xl font-bold"><Money cents={overview.valueCents} currency={cur} /></p></div>
        <div className="bg-white px-5 py-4"><p className="text-sm text-port-600">Sous le seuil d'alerte</p><p className={`num mt-1 text-2xl font-bold ${overview.lowCount ? "text-coral-600" : ""}`}>{overview.lowCount}</p></div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <Panel title="Articles" bodyClassName="">
            {overview.products.length === 0 ? (
              <EmptyState title="Aucun article suivi en stock" text="Activez « Suivre le stock » sur la fiche d'un produit." action={<Link className="btn-secondary" href="/app/produits">Voir les produits</Link>} />
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Article</th><th className="text-right">En stock</th><th className="text-right">Seuil</th><th className="text-right">Valeur</th></tr></thead>
                  <tbody>
                    {overview.products.map((p) => {
                      const out = p.stockQty <= 0;
                      const low = !out && p.lowStockThreshold > 0 && p.stockQty <= p.lowStockThreshold;
                      return (
                        <tr key={p.id}>
                          <td>
                            <p className="font-semibold">{p.name}</p>
                            {out ? <Badge tone="red">Rupture</Badge> : low ? <Badge tone="amber">Stock bas</Badge> : null}
                          </td>
                          <td className={`num text-right font-semibold ${out ? "text-coral-600" : low ? "text-amber-700" : ""}`}>{formatQuantity(p.stockQty)} {p.unit ?? ""}</td>
                          <td className="num text-right text-port-600">{p.lowStockThreshold ? formatQuantity(p.lowStockThreshold) : "—"}</td>
                          <td className="text-right"><Money cents={Math.round(Math.max(0, p.stockQty) * p.purchasePriceCents)} currency={cur} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Historique des mouvements" bodyClassName="">
            {moves.items.length === 0 ? (
              <EmptyState title="Aucun mouvement" />
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Date</th><th>Article</th><th>Type</th><th className="text-right">Quantité</th><th className="text-right">Stock après</th><th>Motif</th></tr></thead>
                  <tbody>
                    {moves.items.map((m) => {
                      const t = MOVE_LABELS[m.type] ?? { label: m.type, tone: "neutral" as const };
                      return (
                        <tr key={m.id}>
                          <td className="text-port-600">{formatDateFR(m.createdAt)}</td>
                          <td className="font-medium">{m.productName}</td>
                          <td><Badge tone={t.tone}>{t.label}</Badge></td>
                          <td className="num text-right">{m.quantity > 0 ? "+" : ""}{formatQuantity(m.quantity)}</td>
                          <td className="num text-right font-semibold">{formatQuantity(m.balanceAfter)}</td>
                          <td className="text-xs text-port-600">
                            {m.invoiceId ? <Link className="text-brand-700" href={`/app/factures/${m.invoiceId}`}>Voir la facture</Link> : m.reason ?? "—"}
                            {m.userName && <span className="block">par {m.userName}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination page={moves.page} pageSize={moves.pageSize} total={moves.total} href={(p) => `/app/stock?page=${p}`} />
          </Panel>
        </div>

        {canManage && overview.products.length > 0 && (
          <aside>
            <Panel title="Nouveau mouvement">
              <StockMovementForm products={overview.products.map((p) => ({ id: p.id, name: p.name, unit: p.unit }))} />
            </Panel>
          </aside>
        )}
      </div>
    </>
  );
}
