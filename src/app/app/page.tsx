import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { getDashboard } from "@/lib/server/services/dashboard.ts";
import { refreshAlerts } from "@/lib/server/services/notifications.ts";
import { InvoiceStatusBadge, Money, Notice, PageHeader, Panel, EmptyState } from "@/components/ui.tsx";
import { BarList, MonthlyChart } from "@/components/charts.tsx";
import { formatDateFR, monthLongLabel } from "@/lib/domain/dates.ts";
import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@/lib/domain/schemas.ts";

export const metadata = { title: "Tableau de bord" };

function Change({ value, inverse }: { value: number | null; inverse?: boolean }) {
  if (value === null) return <span className="text-xs text-port-600">pas de comparaison</span>;
  const good = inverse ? value <= 0 : value >= 0;
  return (
    <span className={`num text-xs font-semibold ${good ? "text-lagoon-700" : "text-coral-600"}`}>
      {value > 0 ? "+" : ""}
      {String(value).replace(".", ",")} % par rapport au mois dernier
    </span>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant();
  const sp = await searchParams;
  const hello = `Bonjour ${ctx.userName.split(" ")[0]}`;

  if (!ctx.permissions.has("reports.view")) {
    return (
      <>
        <PageHeader title={hello} description={ctx.companyName} />
        {sp.refus && <div className="mb-4"><Notice tone="amber">Vous n'avez pas accès à cette page. Demandez au responsable de votre entreprise d'ajuster vos droits.</Notice></div>}
        <Panel title="Raccourcis">
          <div className="flex flex-wrap gap-2">
            {ctx.permissions.has("invoices.manage") && <Link className="btn-primary" href="/app/factures/nouveau">Nouvelle facture</Link>}
            {ctx.permissions.has("quotes.manage") && <Link className="btn-secondary" href="/app/devis/nouveau">Nouveau devis</Link>}
            {ctx.permissions.has("clients.manage") && <Link className="btn-secondary" href="/app/clients/nouveau">Nouveau client</Link>}
            {ctx.permissions.has("stock.view") && ctx.plan.stockModule && <Link className="btn-secondary" href="/app/stock">Voir le stock</Link>}
          </div>
        </Panel>
      </>
    );
  }

  await refreshAlerts(ctx.companyId).catch(() => 0);
  const d = await getDashboard(ctx);
  const cur = ctx.currency;
  const month = monthLongLabel(d.today.slice(0, 7));

  return (
    <>
      <PageHeader
        title={hello}
        description={`Voici l'activité de ${ctx.companyName} pour ${month}.`}
        actions={
          <>
            {ctx.permissions.has("quotes.manage") && <Link className="btn-secondary" href="/app/devis/nouveau">Nouveau devis</Link>}
            {ctx.permissions.has("invoices.manage") && <Link className="btn-primary" href="/app/factures/nouveau">Nouvelle facture</Link>}
          </>
        }
      />
      {sp.bienvenue && (
        <div className="mb-6">
          <Notice tone="green">
            Votre espace est prêt. Commencez par compléter les <Link className="font-semibold underline" href="/app/parametres">paramètres de l'entreprise</Link> (logo, NIF, coordonnées bancaires) : ils apparaissent sur vos factures.
          </Notice>
        </div>
      )}
      {sp.refus && <div className="mb-4"><Notice tone="amber">Vous n'avez pas accès à cette page.</Notice></div>}

      <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-salt-200 bg-salt-200 sm:grid-cols-2 lg:grid-cols-4" aria-label="Indicateurs du mois">
        {[
          { label: "Chiffre d'affaires HT", k: d.kpis.revenue, inverse: false },
          { label: "Encaissé", k: d.kpis.collected, inverse: false },
          { label: "Dépenses", k: d.kpis.expenses, inverse: true },
          { label: "Bénéfice", k: d.kpis.profit, inverse: false },
        ].map((x) => (
          <div key={x.label} className="bg-white px-5 py-4">
            <p className="text-sm text-port-600">{x.label}</p>
            <p className={`mt-1 text-2xl font-bold tracking-tight ${x.label === "Bénéfice" && x.k.cents < 0 ? "text-coral-600" : "text-port-950"}`}>
              <Money cents={x.k.cents} currency={cur} />
            </p>
            <Change value={x.k.change} inverse={x.inverse} />
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Les 12 derniers mois" className="lg:col-span-2">
          <MonthlyChart series={d.series} currency={cur} />
          <p className="mt-4 text-sm text-port-600">
            Sur 12 mois : <Money cents={d.kpis.yearRevenueCents} currency={cur} className="font-semibold text-port-900" /> de chiffre d'affaires HT et{" "}
            <Money cents={d.kpis.yearProfitCents} currency={cur} className="font-semibold text-port-900" /> de bénéfice.
          </p>
        </Panel>

        <Panel title="À encaisser" actions={<Link className="text-sm font-semibold text-brand-700" href="/app/paiements">Détail</Link>}>
          <p className="text-3xl font-bold tracking-tight text-port-950">
            <Money cents={d.receivables.dueCents} currency={cur} />
          </p>
          <p className="mt-1 text-sm text-port-600">
            dont <Money cents={d.receivables.overdueCents} currency={cur} className="font-semibold text-coral-600" /> en retard
          </p>
          {d.receivables.clients.length > 0 && (
            <ul className="mt-5 divide-y divide-salt-100 text-sm">
              {d.receivables.clients.map((c) => (
                <li key={c.clientId} className="flex justify-between gap-3 py-2">
                  <Link href={`/app/clients/${c.clientId}`} className="truncate text-port-800 hover:text-brand-700">{c.name}</Link>
                  <Money cents={c.balanceCents} currency={cur} className={c.overdueCents > 0 ? "font-semibold text-coral-600" : "font-semibold"} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Dernières factures" className="lg:col-span-2" bodyClassName="">
          {d.recentInvoices.length === 0 ? (
            <EmptyState title="Aucune facture pour l'instant" text="Créez votre première facture : elle sera numérotée automatiquement à l'émission." action={<Link className="btn-primary" href="/app/factures/nouveau">Créer une facture</Link>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Numéro</th><th>Client</th><th>Date</th><th>Statut</th><th className="text-right">Total TTC</th></tr>
                </thead>
                <tbody>
                  {d.recentInvoices.map((i) => (
                    <tr key={i.id} className="row-link">
                      <td><Link className="font-semibold text-port-900 hover:text-brand-700" href={`/app/factures/${i.id}`}>{i.number ?? "Brouillon"}</Link></td>
                      <td className="text-port-700">{i.clientName}</td>
                      <td className="text-port-600">{formatDateFR(i.issueDate)}</td>
                      <td><InvoiceStatusBadge status={i.displayStatus} /></td>
                      <td className="text-right font-semibold"><Money cents={i.totalCents} currency={cur} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Meilleurs clients (12 mois)">
            {d.topClients.length ? (
              <BarList items={d.topClients.map((c) => ({ label: c.name, cents: c.revenueCents }))} currency={cur} />
            ) : (
              <p className="text-sm text-port-600">Les clients apparaîtront ici dès vos premières factures émises.</p>
            )}
          </Panel>
          <Panel title={`Dépenses de ${month}`}>
            {d.expensesByCategory.length ? (
              <BarList
                color="bg-brand-300"
                items={d.expensesByCategory.map((e) => ({ label: EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category, cents: e.amountCents }))}
                currency={cur}
              />
            ) : (
              <p className="text-sm text-port-600">Aucune dépense enregistrée ce mois-ci.</p>
            )}
          </Panel>
          {ctx.plan.stockModule && d.counts.lowStock > 0 && (
            <Notice tone="amber">
              {d.counts.lowStock} article(s) sous le seuil d'alerte. <Link className="font-semibold underline" href="/app/stock">Voir le stock</Link>
            </Notice>
          )}
        </div>
      </div>
    </>
  );
}
