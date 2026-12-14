"use client";

import { ActionForm, Field, SelectField, SubmitButton } from "../forms.tsx";
import { stockMovementAction } from "@/app/actions/products.ts";

export function StockMovementForm({ products }: { products: { id: string; name: string; unit: string | null }[] }) {
  return (
    <ActionForm action={stockMovementAction} className="space-y-3" resetOnSuccess>
      <SelectField name="productId" label="Article" placeholder="Choisir…" options={products.map((p) => ({ value: p.id, label: p.name }))} required />
      <SelectField
        name="type"
        label="Mouvement"
        defaultValue="IN"
        options={[
          { value: "IN", label: "Entrée (réception, achat)" },
          { value: "OUT", label: "Sortie (perte, casse, usage interne)" },
          { value: "ADJUSTMENT", label: "Inventaire (nouvelle quantité totale)" },
        ]}
      />
      <Field name="quantity" label="Quantité" inputMode="decimal" required />
      <Field name="reason" label="Motif" placeholder="Bon de livraison n°…, inventaire de fin de mois…" />
      <SubmitButton className="btn-primary w-full">Enregistrer le mouvement</SubmitButton>
    </ActionForm>
  );
}
