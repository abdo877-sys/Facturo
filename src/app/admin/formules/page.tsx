import { requirePlatformAdminSession } from "@/lib/server/session.ts";
import { adminListAllPlans } from "@/lib/server/services/billing.ts";
import { PageHeader, Panel } from "@/components/ui.tsx";
import { ActionForm, CheckboxField, Field, SubmitButton, TextArea } from "@/components/forms.tsx";
import { adminPlanAction } from "@/app/actions/admin.ts";

export const metadata = { title: "Formules" };

export default async function AdminPlansPage() {
  const session = await requirePlatformAdminSession();
  const plans = await adminListAllPlans({ id: session.user.id, isPlatformAdmin: session.user.isPlatformAdmin });
  return (
    <>
      <PageHeader title="Formules d'abonnement" description="Prix et limites appliqués aux entreprises. Laissez une limite vide pour « illimité »." />
      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((p) => (
          <Panel key={p.id} title={`${p.name} · ${p._count.subscriptions} entreprise(s)`}>
            <ActionForm action={adminPlanAction} className="space-y-3">
              <input type="hidden" name="planId" value={p.id} />
              <Field name="name" label="Nom" defaultValue={p.name} />
              <TextArea name="description" label="Description" defaultValue={p.description ?? ""} rows={2} />
              <Field name="priceMonthly" label="Prix mensuel (DJF)" inputMode="decimal" defaultValue={String(p.priceMonthlyCents / 100)} />
              <Field name="maxUsers" label="Utilisateurs max." inputMode="numeric" defaultValue={p.maxUsers?.toString() ?? ""} />
              <Field name="maxInvoicesPerMonth" label="Factures par mois max." inputMode="numeric" defaultValue={p.maxInvoicesPerMonth?.toString() ?? ""} />
              <Field name="maxProducts" label="Produits max." inputMode="numeric" defaultValue={p.maxProducts?.toString() ?? ""} />
              <CheckboxField name="stockModule" label="Gestion des stocks" defaultChecked={p.stockModule} />
              <CheckboxField name="emailReminders" label="Relances par e-mail" defaultChecked={p.emailReminders} />
              <SubmitButton className="btn-primary w-full">Enregistrer</SubmitButton>
            </ActionForm>
          </Panel>
        ))}
      </div>
    </>
  );
}
