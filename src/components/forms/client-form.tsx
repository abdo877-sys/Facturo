"use client";

import { ActionForm, Field, SelectField, SubmitButton, TextArea } from "../forms.tsx";
import { saveClientAction } from "@/app/actions/clients.ts";

export type ClientFormValues = {
  id?: string;
  type: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  taxId: string | null;
  notes: string | null;
};

export function ClientForm({ client }: { client?: ClientFormValues }) {
  return (
    <ActionForm action={saveClientAction} className="panel space-y-5 p-6">
      {client?.id && <input type="hidden" name="id" value={client.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          name="type"
          label="Type"
          defaultValue={client?.type ?? "COMPANY"}
          options={[
            { value: "COMPANY", label: "Entreprise" },
            { value: "INDIVIDUAL", label: "Particulier" },
          ]}
        />
        <Field name="name" label="Nom ou raison sociale" defaultValue={client?.name} required maxLength={150} className="sm:col-span-2" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="contactName" label="Personne à contacter" defaultValue={client?.contactName ?? ""} />
        <Field name="taxId" label="NIF" defaultValue={client?.taxId ?? ""} hint="Numéro d'identification fiscale, affiché sur les factures." />
        <Field name="email" label="E-mail" type="email" defaultValue={client?.email ?? ""} hint="Utilisé pour les rappels de paiement." />
        <Field name="phone" label="Téléphone" type="tel" defaultValue={client?.phone ?? ""} placeholder="+253 77 00 00 00" />
        <Field name="address" label="Adresse" defaultValue={client?.address ?? ""} />
        <Field name="city" label="Ville" defaultValue={client?.city ?? "Djibouti"} />
      </div>
      <TextArea name="notes" label="Notes internes" defaultValue={client?.notes ?? ""} hint="Visibles uniquement par votre équipe." />
      <div className="flex justify-end gap-2">
        <a className="btn-ghost" href={client?.id ? `/app/clients/${client.id}` : "/app/clients"}>
          Annuler
        </a>
        <SubmitButton>{client?.id ? "Enregistrer" : "Créer le client"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
