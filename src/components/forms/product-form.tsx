"use client";

import { useState } from "react";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton, TextArea } from "../forms.tsx";
import { saveProductAction } from "@/app/actions/products.ts";
import { centsToInputValue } from "@/lib/domain/money.ts";
import type { ProductView } from "@/lib/server/services/products.ts";

export function ProductForm({
  product,
  currency,
  defaultTaxRate,
  stockModule,
}: {
  product?: ProductView;
  currency: string;
  defaultTaxRate: number;
  stockModule: boolean;
}) {
  const [type, setType] = useState(product?.type ?? "PRODUCT");
  const [track, setTrack] = useState(product?.trackStock ?? false);
  const money = (c: number | undefined) => (c === undefined ? "" : centsToInputValue(c, currency));

  return (
    <ActionForm action={saveProductAction} className="panel space-y-5 p-6">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          name="type"
          label="Type"
          value={type}
          onChange={(e) => setType(e.target.value as "PRODUCT" | "SERVICE")}
          options={[
            { value: "PRODUCT", label: "Produit" },
            { value: "SERVICE", label: "Service" },
          ]}
        />
        <Field name="name" label="Nom" defaultValue={product?.name} required className="sm:col-span-2" />
        <Field name="sku" label="Référence" defaultValue={product?.sku ?? ""} hint="Facultative, unique dans votre catalogue." />
        <Field name="unit" label="Unité" defaultValue={product?.unit ?? ""} placeholder="pièce, kg, heure…" />
        <Field name="taxRate" label="TVA (%)" inputMode="decimal" defaultValue={String(product?.taxRate ?? defaultTaxRate)} />
        <Field name="unitPrice" label={`Prix de vente HT (${currency})`} inputMode="decimal" defaultValue={money(product?.unitPriceCents)} required />
        <Field
          name="purchasePrice"
          label={`Prix d'achat HT (${currency})`}
          inputMode="decimal"
          defaultValue={money(product?.purchasePriceCents ?? 0)}
          hint="Sert à valoriser le stock."
        />
      </div>
      <TextArea name="description" label="Description" defaultValue={product?.description ?? ""} />

      {type === "PRODUCT" && stockModule && (
        <fieldset className="rounded-lg border border-salt-200 p-4">
          <legend className="px-1 text-sm font-semibold text-port-800">Stock</legend>
          <CheckboxField
            name="trackStock"
            label="Suivre le stock de cet article"
            hint="Chaque facture émise retire les quantités vendues du stock."
            checked={track}
            onChange={(e) => setTrack(e.target.checked)}
          />
          {track && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {!product && <Field name="initialStock" label="Stock initial" inputMode="decimal" defaultValue="0" />}
              <Field name="lowStockThreshold" label="Seuil d'alerte" inputMode="decimal" defaultValue={String(product?.lowStockThreshold ?? 0)} hint="Une alerte apparaît quand le stock descend à ce niveau." />
            </div>
          )}
          {product?.trackStock && <p className="hint mt-3">Pour corriger la quantité en stock, enregistrez un mouvement depuis la page Stock.</p>}
        </fieldset>
      )}
      {type === "PRODUCT" && !stockModule && (
        <p className="text-sm text-port-600">La gestion des stocks est disponible avec les formules Pro et Entreprise.</p>
      )}

      <div className="flex justify-end gap-2">
        <a className="btn-ghost" href="/app/produits">Annuler</a>
        <SubmitButton>{product ? "Enregistrer" : "Créer l'article"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
