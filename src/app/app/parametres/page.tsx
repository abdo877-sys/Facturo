import { requireTenant } from "@/lib/server/session.ts";
import { getCompanySettings } from "@/lib/server/services/settings.ts";
import { CURRENCIES } from "@/lib/domain/currencies.ts";
import { PageHeader, Panel } from "@/components/ui.tsx";
import { ActionButton, ActionForm, Field, SelectField, SubmitButton, TextArea } from "@/components/forms.tsx";
import { removeLogoAction, saveSettingsAction, uploadLogoAction } from "@/app/actions/settings.ts";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const { ctx } = await requireTenant("settings.manage");
  const c = await getCompanySettings(ctx);

  return (
    <>
      <PageHeader title="Paramètres de l'entreprise" description="Ces informations apparaissent sur vos devis et factures." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ActionForm action={saveSettingsAction} className="space-y-6">
          <Panel title="Identité">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="name" label="Nom commercial" defaultValue={c.name} required className="sm:col-span-2" />
              <Field name="legalName" label="Raison sociale" defaultValue={c.legalName ?? ""} hint="Si différente du nom commercial." />
              <Field name="taxId" label="NIF" defaultValue={c.taxId ?? ""} />
              <Field name="tradeRegister" label="RCS" defaultValue={c.tradeRegister ?? ""} />
              <Field name="email" label="E-mail" type="email" defaultValue={c.email ?? ""} />
              <Field name="phone" label="Téléphone" defaultValue={c.phone ?? ""} placeholder="+253 77 00 00 00" />
              <Field name="address" label="Adresse" defaultValue={c.address ?? ""} className="sm:col-span-2" />
              <Field name="city" label="Ville" defaultValue={c.city ?? ""} placeholder="Djibouti" />
              <Field name="country" label="Pays" defaultValue={c.country ?? "Djibouti"} />
            </div>
          </Panel>

          <Panel title="Facturation">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField name="currency" label="Devise" defaultValue={c.currency} options={CURRENCIES.map((cur) => ({ value: cur.code, label: cur.label }))} hint="Utilisée pour les nouveaux documents. Les documents existants gardent leur devise." />
              <Field name="defaultTaxRate" label="TVA par défaut (%)" inputMode="decimal" defaultValue={String(c.defaultTaxRate)} hint="Mettez 0 si vous n'êtes pas assujetti." />
              <Field name="paymentTermsDays" label="Délai de paiement (jours)" inputMode="numeric" defaultValue={String(c.paymentTermsDays)} />
              <Field name="quoteValidityDays" label="Validité des devis (jours)" inputMode="numeric" defaultValue={String(c.quoteValidityDays)} />
              <Field name="invoicePrefix" label="Préfixe des factures" defaultValue={c.invoicePrefix} hint="Exemple : FAC donne FAC-2026-0001." />
              <Field name="quotePrefix" label="Préfixe des devis" defaultValue={c.quotePrefix} />
            </div>
          </Panel>

          <Panel title="Personnalisation des documents">
            <div className="grid gap-4">
              <Field name="primaryColor" label="Couleur principale" type="color" defaultValue={c.primaryColor} className="max-w-[160px]" hint="Bandeau du total et titres du PDF." />
              <TextArea name="bankDetails" label="Coordonnées bancaires" defaultValue={c.bankDetails ?? ""} rows={3} hint="Banque, IBAN ou numéro D-Money / Waafi pour être payé." />
              <TextArea name="defaultTerms" label="Conditions par défaut" defaultValue={c.defaultTerms ?? ""} rows={3} hint="Reprises sur chaque nouveau devis et facture." />
              <TextArea name="invoiceFooter" label="Pied de page" defaultValue={c.invoiceFooter ?? ""} rows={2} />
            </div>
          </Panel>

          <div className="flex justify-end">
            <SubmitButton className="btn-primary">Enregistrer les paramètres</SubmitButton>
          </div>
        </ActionForm>

        <aside className="space-y-6">
          <Panel title="Logo">
            <div className="mb-4 flex h-28 items-center justify-center rounded-lg border border-dashed border-salt-300 bg-salt-50">
              {c.hasLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/logo?v=${c.updatedAt.getTime()}`} alt="Logo de l'entreprise" className="max-h-24 max-w-[220px] object-contain" />
              ) : (
                <span className="text-sm text-port-600">Aucun logo</span>
              )}
            </div>
            <ActionForm action={uploadLogoAction} encType="multipart/form-data" className="space-y-3" resetOnSuccess>
              <Field name="logo" label="Nouvelle image" type="file" accept="image/png,image/jpeg" hint="PNG ou JPEG, 300 Ko maximum." />
              <SubmitButton className="btn-secondary w-full" pendingText="Envoi…">Téléverser le logo</SubmitButton>
            </ActionForm>
            {c.hasLogo && (
              <div className="mt-3">
                <ActionButton action={removeLogoAction} fields={{}} className="btn-ghost btn-sm" confirm="Supprimer le logo ?">Supprimer le logo</ActionButton>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
