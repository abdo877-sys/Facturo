import { requirePlatformAdminSession } from "@/lib/server/session.ts";
import { adminGetCompany, adminListAllPlans } from "@/lib/server/services/billing.ts";
import { orNotFound } from "@/lib/server/page-utils.ts";
import { ROLE_LABELS, type Role } from "@/lib/domain/permissions.ts";
import { SUBSCRIPTION_STATUS_LABELS, type SubscriptionStatus } from "@/lib/domain/plans.ts";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/domain/status.ts";
import { formatDateFR, todayISO } from "@/lib/domain/dates.ts";
import { DefinitionList, Money, Notice, PageHeader, Panel } from "@/components/ui.tsx";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/forms.tsx";
import { adminPaymentAction, adminSubscriptionAction } from "@/app/actions/admin.ts";
import { SubscriptionBadge } from "../../admin-ui.tsx";

export const metadata = { title: "Entreprise" };

export default async function AdminCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePlatformAdminSession();
  const actor = { id: session.user.id, isPlatformAdmin: session.user.isPlatformAdmin };
  const { id } = await params;
  const [c, plans] = await Promise.all([orNotFound(adminGetCompany(actor, id)), adminListAllPlans(actor)]);
  const sub = c.subscription;
  const statuses = Object.keys(SUBSCRIPTION_STATUS_LABELS) as SubscriptionStatus[];

  return (
    <>
      <PageHeader title={c.name} back={{ href: "/admin", label: "Entreprises" }} description={`Inscrite le ${formatDateFR(c.createdAt)}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel title="Activité">
            <DefinitionList
              items={[
                { label: "E-mail", value: c.email ?? "—" },
                { label: "Téléphone", value: c.phone ?? "—" },
                { label: "Ville", value: c.city ?? "—" },
                { label: "Clients", value: String(c.counts.clients) },
                { label: "Produits", value: String(c.counts.products) },
                { label: "Devis", value: String(c.counts.quotes) },
                { label: "Factures", value: String(c.counts.invoices) },
              ]}
            />
            <p className="mt-4 text-xs text-port-600">
              Par confidentialité, l'administration ne donne pas accès aux clients, factures ou chiffres de l'entreprise : seulement à ces compteurs.
            </p>
          </Panel>

          <Panel title="Membres" bodyClassName="">
            <table className="table">
              <thead><tr><th>Nom</th><th>Rôle</th><th>Dernière connexion</th></tr></thead>
              <tbody>
                {c.members.map((m) => (
                  <tr key={m.id}>
                    <td><p className="font-medium">{m.name}</p><p className="text-xs text-port-600">{m.email}</p></td>
                    <td>{ROLE_LABELS[m.role as Role]}{!m.active && " (suspendu)"}</td>
                    <td className="text-port-600">{m.lastLoginAt ? formatDateFR(m.lastLoginAt) : "Jamais"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Règlements d'abonnement" bodyClassName="">
            {c.payments.length === 0 ? (
              <p className="px-5 py-6 text-sm text-port-600">Aucun règlement enregistré.</p>
            ) : (
              <table className="table">
                <thead><tr><th>Date</th><th>Mode</th><th>Référence</th><th className="text-right">Durée</th><th className="text-right">Montant</th><th>Saisi par</th></tr></thead>
                <tbody>
                  {c.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDateFR(p.paidAt)}</td>
                      <td>{PAYMENT_METHOD_LABELS[p.method as PaymentMethod]}</td>
                      <td className="text-port-600">{p.reference ?? "—"}</td>
                      <td className="num text-right">{p.months} mois</td>
                      <td className="text-right"><Money cents={p.amountCents} currency="DJF" /></td>
                      <td className="text-port-600">{p.recordedBy ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="Abonnement">
            {sub ? (
              <div className="mb-4 space-y-1 text-sm">
                <p className="flex items-center justify-between"><span className="font-semibold">{sub.planName}</span><SubscriptionBadge status={sub.status} /></p>
                <p className="text-port-600">Fin de période : {formatDateFR(sub.currentPeriodEnd)}</p>
              </div>
            ) : (
              <div className="mb-4"><Notice tone="amber">Cette entreprise n'a pas d'abonnement.</Notice></div>
            )}
            <ActionForm action={adminSubscriptionAction} className="space-y-3">
              <input type="hidden" name="companyId" value={c.id} />
              <SelectField name="planId" label="Formule" defaultValue={sub?.planId} options={plans.map((p) => ({ value: p.id, label: p.name }))} />
              <SelectField name="status" label="Statut" defaultValue={sub?.status ?? "ACTIVE"} options={statuses.map((s) => ({ value: s, label: SUBSCRIPTION_STATUS_LABELS[s] }))} />
              <Field name="currentPeriodEnd" label="Fin de période" type="date" defaultValue={sub?.currentPeriodEnd ?? todayISO()} />
              <SubmitButton className="btn-secondary w-full">Modifier l'abonnement</SubmitButton>
            </ActionForm>
          </Panel>

          {sub && (
            <Panel title="Enregistrer un règlement">
              <p className="hint mb-3">
                Saisissez un règlement reçu hors ligne. L'abonnement passe en actif et sa fin est prolongée de 30 jours par mois payé.
              </p>
              <ActionForm action={adminPaymentAction} className="space-y-3" resetOnSuccess>
                <input type="hidden" name="companyId" value={c.id} />
                <Field name="amount" label="Montant (DJF)" inputMode="decimal" defaultValue={String(sub.priceMonthlyCents / 100)} />
                <Field name="months" label="Nombre de mois" inputMode="numeric" defaultValue="1" />
                <SelectField name="method" label="Mode de paiement" defaultValue="BANK_TRANSFER" options={(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))} />
                <Field name="reference" label="Référence" placeholder="N° de virement, transaction D-Money…" />
                <Field name="paidAt" label="Date du règlement" type="date" defaultValue={todayISO()} />
                <SubmitButton className="btn-primary w-full">Enregistrer le règlement</SubmitButton>
              </ActionForm>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
