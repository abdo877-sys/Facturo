import Link from "next/link";
import { requirePlatformAdminSession } from "@/lib/server/session.ts";
import { adminListCompanies, adminStats } from "@/lib/server/services/billing.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { Money, PageHeader, Panel, SearchForm } from "@/components/ui.tsx";
import { SubscriptionBadge } from "./admin-ui.tsx";

export const metadata = { title: "Entreprises" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requirePlatformAdminSession();
  const actor = { id: session.user.id, isPlatformAdmin: session.user.isPlatformAdmin };
  const { q } = await searchParams;
  const [stats, companies] = await Promise.all([adminStats(actor), adminListCompanies(actor, q?.trim() || undefined)]);

  return (
    <>
      <PageHeader title="Entreprises clientes" description="Suivez les abonnements et enregistrez les règlements reçus hors ligne." />
      <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-salt-200 bg-salt-200 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Entreprises", value: String(stats.companies) },
          { label: "En essai", value: String(stats.byStatus.TRIALING ?? 0) },
          { label: "Abonnements actifs", value: String(stats.byStatus.ACTIVE ?? 0) },
          { label: "Utilisateurs", value: String(stats.users) },
        ].map((k) => (
          <div key={k.label} className="bg-white px-5 py-4">
            <p className="text-sm text-port-600">{k.label}</p>
            <p className="num mt-1 text-2xl font-bold text-port-950">{k.value}</p>
          </div>
        ))}
        <div className="bg-white px-5 py-4">
          <p className="text-sm text-port-600">Revenu mensuel récurrent</p>
          <p className="mt-1 text-2xl font-bold text-port-950"><Money cents={stats.mrrCents} currency="DJF" /></p>
        </div>
      </section>

      <Panel title="Liste" actions={<SearchForm defaultValue={q} placeholder="Nom ou e-mail" />} bodyClassName="">
        {companies.length === 0 ? (
          <p className="px-5 py-6 text-sm text-port-600">Aucune entreprise ne correspond.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Entreprise</th><th>Formule</th><th>État</th><th>Fin de période</th><th className="text-right">Membres</th><th className="text-right">Factures</th><th>Inscrite le</th></tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.id} className="row-link">
                    <td>
                      <Link href={`/admin/entreprises/${c.id}`} className="font-semibold text-port-900 hover:text-brand-700">{c.name}</Link>
                      {c.email && <p className="text-xs text-port-600">{c.email}</p>}
                    </td>
                    <td>{c.planName}</td>
                    <td><SubscriptionBadge status={c.status} access={c.access} /></td>
                    <td className="num">{c.currentPeriodEnd ? formatDateFR(c.currentPeriodEnd) : "—"}</td>
                    <td className="num text-right">{c.members}</td>
                    <td className="num text-right">{c.invoices}</td>
                    <td className="text-port-600">{formatDateFR(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
