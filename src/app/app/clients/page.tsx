import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listClients } from "@/lib/server/services/clients.ts";
import { EmptyState, FilterTabs, Notice, PageHeader, Pagination, SearchForm } from "@/components/ui.tsx";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("clients.view");
  const sp = await searchParams;
  const archived = sp.vue === "archives";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listClients(ctx, { q: sp.q, archived, page });
  const qs = (p: number) => `/app/clients?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(archived ? { vue: "archives" } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Clients"
        description="Vos clients, leurs coordonnées et ce qu'ils vous doivent."
        actions={ctx.permissions.has("clients.manage") && <Link className="btn-primary" href="/app/clients/nouveau">Nouveau client</Link>}
      />
      {sp.supprime && <div className="mb-4"><Notice tone="green">Client supprimé.</Notice></div>}
      <div className="panel">
        <FilterTabs
          active={archived ? "archives" : "actifs"}
          items={[
            { key: "actifs", label: "Actifs", href: "/app/clients" },
            { key: "archives", label: "Archivés", href: "/app/clients?vue=archives" },
          ]}
        />
        <div className="border-b border-salt-100 p-4">
          <SearchForm defaultValue={sp.q} placeholder="Nom, e-mail ou téléphone" hidden={archived ? { vue: "archives" } : undefined} />
        </div>
        {data.items.length === 0 ? (
          <EmptyState
            title={sp.q ? "Aucun client ne correspond à cette recherche" : "Aucun client"}
            text={sp.q ? "Vérifiez l'orthographe ou cherchez par téléphone." : "Ajoutez vos clients pour leur adresser devis et factures."}
            action={!sp.q && ctx.permissions.has("clients.manage") ? <Link className="btn-primary" href="/app/clients/nouveau">Ajouter un client</Link> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Nom</th><th>Contact</th><th>Téléphone</th><th>Ville</th></tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="row-link">
                    <td>
                      <Link className="font-semibold text-port-900 hover:text-brand-700" href={`/app/clients/${c.id}`}>{c.name}</Link>
                      {c.email && <p className="text-xs text-port-600">{c.email}</p>}
                    </td>
                    <td className="text-port-700">{c.contactName ?? "—"}</td>
                    <td className="num text-port-700">{c.phone ?? "—"}</td>
                    <td className="text-port-700">{c.city ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={qs} />
      </div>
    </>
  );
}
