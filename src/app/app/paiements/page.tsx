import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listPayments, receivablesSummary } from "@/lib/server/services/payments.ts";
import { listInvoices } from "@/lib/server/services/documents.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatDateFR, todayISO } from "@/lib/domain/dates.ts";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/domain/status.ts";
import { EmptyState, InvoiceStatusBadge, Money, PageHeader, Pagination, Panel } from "@/components/ui.tsx";

export const metadata = { title: "Paiements et impayés" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("invoices.view");
  const sp = await searchParams;
  const today = todayISO();
  const [summary, unpaid, payments] = await Promise.all([
    receivablesSummary(ctx, today),
    listInvoices(ctx, { filter: "UNPAID", page: 1 }),
    listPayments(ctx, { page: pageParam(sp.page) }),
  ]);
  const cur = ctx.currency;
  const overdue = unpaid.items.filter((i) => i.displayStatus === "OVERDUE");

  return (
    <>
      <PageHeader title="Paiements et impayés" description="Ce que vos clients vous doivent, et ce qu'ils ont déjà réglé." />

      <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-salt-200 bg-salt-200 sm:grid-cols-3">
        <div className="bg-white px-5 py-4">
          <p className="text-sm text-port-600">Total à encaisser</p>
          <p className="mt-1 text-2xl font-bold"><Money cents={summary.dueCents} currency={cur} /></p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-sm text-port-600">Dont en retard</p>
          <p className="mt-1 text-2xl font-bold text-coral-600"><Money cents={summary.overdueCents} currency={cur} /></p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-sm text-port-600">Factures non soldées</p>
          <p className="num mt-1 text-2xl font-bold">{unpaid.total}{overdue.length ? <span className="ml-2 text-sm font-semibold text-coral-600">{overdue.length} en retard</span> : null}</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Impayés par client" bodyClassName="">
          {summary.clients.length === 0 ? (
            <EmptyState title="Aucun impayé" text="Toutes vos factures émises sont réglées." />
          ) : (
            <table className="table">
              <thead><tr><th>Client</th><th className="text-right">Factures</th><th className="text-right">En retard</th><th className="text-right">Reste dû</th></tr></thead>
              <tbody>
                {summary.clients.map((c) => (
                  <tr key={c.clientId}>
                    <td><Link className="font-semibold hover:text-brand-700" href={`/app/clients/${c.clientId}`}>{c.name}</Link></td>
                    <td className="num text-right">{c.count}</td>
                    <td className="text-right">{c.overdueCents ? <Money cents={c.overdueCents} currency={cur} className="text-coral-600" /> : "—"}</td>
                    <td className="text-right font-semibold"><Money cents={c.balanceCents} currency={cur} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Factures à encaisser" actions={<Link className="text-sm font-semibold text-brand-700" href="/app/factures?filtre=UNPAID">Tout voir</Link>} bodyClassName="">
          {unpaid.items.length === 0 ? (
            <EmptyState title="Rien à encaisser" />
          ) : (
            <table className="table">
              <thead><tr><th>Facture</th><th>Échéance</th><th>Statut</th><th className="text-right">Reste dû</th></tr></thead>
              <tbody>
                {unpaid.items.slice(0, 10).map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link className="font-semibold hover:text-brand-700" href={`/app/factures/${i.id}`}>{i.number}</Link>
                      <p className="text-xs text-port-600">{i.clientName}</p>
                    </td>
                    <td className="text-port-600">{formatDateFR(i.dueDate)}</td>
                    <td><InvoiceStatusBadge status={i.displayStatus} /></td>
                    <td className="text-right font-semibold"><Money cents={i.balanceCents} currency={cur} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Derniers paiements reçus" className="lg:col-span-2" bodyClassName="">
          {payments.items.length === 0 ? (
            <EmptyState title="Aucun paiement enregistré" text="Enregistrez un paiement depuis la page d'une facture émise." />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Date</th><th>Facture</th><th>Client</th><th>Mode</th><th>Référence</th><th className="text-right">Montant</th></tr></thead>
                <tbody>
                  {payments.items.map((p) => (
                    <tr key={p.id}>
                      <td className="text-port-600">{formatDateFR(p.date)}</td>
                      <td><Link className="font-semibold hover:text-brand-700" href={`/app/factures/${p.invoiceId}`}>{p.invoiceNumber}</Link></td>
                      <td className="text-port-700">{p.clientName}</td>
                      <td className="text-port-700">{PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}</td>
                      <td className="text-port-600">{p.reference ?? "—"}</td>
                      <td className="text-right font-semibold text-lagoon-700"><Money cents={p.amountCents} currency={cur} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={payments.page} pageSize={payments.pageSize} total={payments.total} href={(p) => `/app/paiements?page=${p}`} />
        </Panel>
      </div>
    </>
  );
}
