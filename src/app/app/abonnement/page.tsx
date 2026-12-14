import { requireTenant } from "@/lib/server/session.ts";
import { getSubscriptionOverview, listPlans } from "@/lib/server/services/billing.ts";
import { SUBSCRIPTION_STATUS_LABELS, type SubscriptionStatus } from "@/lib/domain/plans.ts";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/domain/status.ts";
import { daysBetween, formatDateFR, todayISO } from "@/lib/domain/dates.ts";
import { Badge, Money, Notice, PageHeader, Panel } from "@/components/ui.tsx";

export const metadata = { title: "Abonnement" };

const limit = (n: number | null, unit: string) => (n == null ? `${unit} illimités` : `${n} ${unit}`);

export default async function SubscriptionPage() {
  const { ctx } = await requireTenant("billing.manage");
  const [overview, plans] = await Promise.all([getSubscriptionOverview(ctx), listPlans()]);
  const sub = overview.subscription;
  const remaining = sub ? daysBetween(todayISO(), sub.currentPeriodEnd) : 0;
  const statusTone = !sub ? "red" : sub.status === "ACTIVE" ? "green" : sub.status === "TRIALING" ? "blue" : sub.status === "PAST_DUE" ? "amber" : "red";

  return (
    <>
      <PageHeader title="Abonnement" description="Votre formule, votre consommation et l'historique de vos règlements." />

      <Notice tone="blue">
        Le paiement en ligne n'est pas encore disponible. Pour souscrire, changer de formule ou renouveler, réglez par virement,
        mobile money ou espèces auprès de l'équipe Facturo : votre règlement est enregistré par un administrateur et prolonge
        immédiatement votre abonnement.
      </Notice>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Formule actuelle" className="lg:col-span-1">
          {sub ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-2xl font-bold text-port-950">{sub.plan.name}</p>
                <Badge tone={statusTone}>{SUBSCRIPTION_STATUS_LABELS[sub.status as SubscriptionStatus]}</Badge>
              </div>
              <p className="text-port-700"><Money cents={sub.plan.priceMonthlyCents} currency="DJF" /> par mois</p>
              <p className="text-sm text-port-700">
                {remaining >= 0
                  ? `Période en cours jusqu'au ${formatDateFR(sub.currentPeriodEnd)} (${remaining} jour${remaining > 1 ? "s" : ""} restant${remaining > 1 ? "s" : ""}).`
                  : `Période terminée le ${formatDateFR(sub.currentPeriodEnd)}.`}
              </p>
            </div>
          ) : (
            <p className="text-sm text-port-700">Aucun abonnement. Contactez l'équipe Facturo.</p>
          )}
        </Panel>

        <Panel title="Consommation" className="lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-3">
            {[
              { label: "Utilisateurs actifs", value: overview.usage.users, max: ctx.plan.maxUsers },
              { label: "Factures ce mois-ci", value: overview.usage.invoicesThisMonth, max: ctx.plan.maxInvoicesPerMonth },
              { label: "Produits et services", value: overview.usage.products, max: ctx.plan.maxProducts },
            ].map((u) => {
              const pct = u.max ? Math.min(100, Math.round((u.value / u.max) * 100)) : 0;
              return (
                <div key={u.label}>
                  <dt className="text-sm text-port-600">{u.label}</dt>
                  <dd className="num mt-1 text-xl font-bold text-port-950">
                    {u.value}
                    <span className="text-sm font-medium text-port-600"> / {u.max ?? "illimité"}</span>
                  </dd>
                  {u.max != null && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-salt-100">
                      <div className={`h-full rounded-full ${pct >= 90 ? "bg-coral-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </dl>
        </Panel>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-port-950">Les formules</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const current = sub?.plan.id === p.id;
          return (
            <div key={p.id} className={`panel p-5 ${current ? "ring-2 ring-brand-500" : ""}`}>
              <div className="flex items-center justify-between">
                <p className="text-lg font-bold text-port-950">{p.name}</p>
                {current && <Badge tone="blue">Votre formule</Badge>}
              </div>
              {p.description && <p className="mt-1 text-sm text-port-600">{p.description}</p>}
              <p className="mt-4 text-2xl font-bold text-port-950"><Money cents={p.priceMonthlyCents} currency="DJF" /><span className="text-sm font-medium text-port-600"> / mois</span></p>
              <ul className="mt-4 space-y-1.5 text-sm text-port-800">
                <li>{limit(p.maxUsers, "utilisateur(s)")}</li>
                <li>{p.maxInvoicesPerMonth == null ? "Factures illimitées" : `${p.maxInvoicesPerMonth} factures par mois`}</li>
                <li>{limit(p.maxProducts, "produits")}</li>
                <li className={p.stockModule ? "" : "text-port-600 line-through"}>Gestion des stocks</li>
                <li className={p.emailReminders ? "" : "text-port-600 line-through"}>Relances clients par e-mail</li>
              </ul>
            </div>
          );
        })}
      </div>

      <Panel title="Règlements enregistrés" className="mt-8" bodyClassName="">
        {overview.payments.length === 0 ? (
          <p className="px-5 py-6 text-sm text-port-600">Aucun règlement enregistré pour l'instant.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Date</th><th>Mode</th><th>Référence</th><th className="text-right">Durée</th><th className="text-right">Montant</th></tr></thead>
              <tbody>
                {overview.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDateFR(p.paidAtIso)}</td>
                    <td>{PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}</td>
                    <td className="text-port-600">{p.reference ?? "—"}</td>
                    <td className="num text-right">{p.months} mois</td>
                    <td className="text-right"><Money cents={p.amountCents} currency="DJF" /></td>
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
