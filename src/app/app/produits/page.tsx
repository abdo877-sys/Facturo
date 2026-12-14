import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listProducts } from "@/lib/server/services/products.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatQuantity } from "@/lib/domain/money.ts";
import { Badge, EmptyState, FilterTabs, Money, Notice, PageHeader, Pagination, SearchForm } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { archiveProductAction, deleteProductAction } from "@/app/actions/products.ts";

export const metadata = { title: "Produits et services" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("products.view");
  const sp = await searchParams;
  const view = sp.vue === "services" ? "services" : sp.vue === "produits" ? "produits" : sp.vue === "archives" ? "archives" : "tous";
  const page = pageParam(sp.page);
  const data = await listProducts(ctx, {
    q: sp.q,
    page,
    archived: view === "archives",
    type: view === "services" ? "SERVICE" : view === "produits" ? "PRODUCT" : undefined,
  });
  const canManage = ctx.permissions.has("products.manage");
  const qs = (p: number) => `/app/produits?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), vue: view, page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Produits et services"
        description="Votre catalogue : il pré-remplit les lignes de vos devis et factures."
        actions={canManage && <Link className="btn-primary" href="/app/produits/nouveau">Nouvel article</Link>}
      />
      {sp.cree && <div className="mb-4"><Notice tone="green">Article créé.</Notice></div>}
      {sp.modifie && <div className="mb-4"><Notice tone="green">Article enregistré.</Notice></div>}
      {sp.supprime && <div className="mb-4"><Notice tone="green">Article supprimé.</Notice></div>}
      <div className="panel">
        <FilterTabs
          active={view}
          items={[
            { key: "tous", label: "Tous", href: "/app/produits" },
            { key: "produits", label: "Produits", href: "/app/produits?vue=produits" },
            { key: "services", label: "Services", href: "/app/produits?vue=services" },
            { key: "archives", label: "Archivés", href: "/app/produits?vue=archives" },
          ]}
        />
        <div className="border-b border-salt-100 p-4">
          <SearchForm defaultValue={sp.q} placeholder="Nom ou référence" hidden={{ vue: view }} />
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            title="Aucun article"
            text="Ajoutez les produits que vous vendez et les services que vous facturez."
            action={canManage ? <Link className="btn-primary" href="/app/produits/nouveau">Ajouter un article</Link> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Article</th><th>Type</th><th className="text-right">Prix HT</th><th className="text-right">TVA</th><th className="text-right">Stock</th>{canManage && <th className="text-right">Actions</th>}</tr>
              </thead>
              <tbody>
                {data.items.map((p) => {
                  const low = p.trackStock && p.lowStockThreshold > 0 && p.stockQty <= p.lowStockThreshold;
                  return (
                    <tr key={p.id}>
                      <td>
                        <p className="font-semibold text-port-900">{p.name}</p>
                        {p.sku && <p className="text-xs text-port-600">Réf. {p.sku}</p>}
                      </td>
                      <td>{p.type === "SERVICE" ? <Badge tone="blue">Service</Badge> : <Badge>Produit</Badge>}</td>
                      <td className="text-right font-semibold"><Money cents={p.unitPriceCents} currency={ctx.currency} /></td>
                      <td className="num text-right text-port-700">{String(p.taxRate).replace(".", ",")} %</td>
                      <td className={`num text-right ${low ? "font-semibold text-coral-600" : "text-port-700"}`}>
                        {p.trackStock ? `${formatQuantity(p.stockQty)} ${p.unit ?? ""}` : "—"}
                      </td>
                      {canManage && (
                        <td>
                          <div className="flex justify-end gap-1.5">
                            <Link className="btn-secondary btn-sm" href={`/app/produits/${p.id}/modifier`}>Modifier</Link>
                            <ActionButton className="btn-ghost btn-sm" action={archiveProductAction} fields={{ id: p.id, archived: p.archived ? "0" : "1" }}>
                              {p.archived ? "Réactiver" : "Archiver"}
                            </ActionButton>
                            {p.archived && (
                              <ActionButton className="btn-danger btn-sm" action={deleteProductAction} fields={{ id: p.id }} confirm={`Supprimer définitivement « ${p.name} » ?`}>
                                Supprimer
                              </ActionButton>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={qs} />
      </div>
    </>
  );
}
