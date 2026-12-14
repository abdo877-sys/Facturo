"use client";

import { ActionForm, Field, SelectField, SubmitButton } from "../forms.tsx";
import { saveExpenseAction } from "@/app/actions/expenses.ts";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/lib/domain/schemas.ts";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/domain/status.ts";
import { centsToInputValue } from "@/lib/domain/money.ts";

export type ExpenseValues = {
  id: string;
  category: string;
  description: string;
  supplier: string | null;
  amountCents: number;
  date: string;
  paymentMethod: string;
  reference: string | null;
};

export function ExpenseForm({ expense, currency, today }: { expense?: ExpenseValues; currency: string; today: string }) {
  return (
    <ActionForm action={saveExpenseAction} className="panel space-y-5 p-6">
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="description" label="Description" defaultValue={expense?.description} required className="sm:col-span-2" placeholder="Loyer du dépôt, carburant, achat de marchandises…" />
        <SelectField
          name="category"
          label="Catégorie"
          defaultValue={expense?.category ?? "ACHATS"}
          options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: EXPENSE_CATEGORY_LABELS[c] }))}
        />
        <Field name="supplier" label="Fournisseur" defaultValue={expense?.supplier ?? ""} />
        <Field name="amount" label={`Montant TTC (${currency})`} inputMode="decimal" defaultValue={expense ? centsToInputValue(expense.amountCents, currency) : ""} required />
        <Field name="date" label="Date" type="date" defaultValue={expense?.date ?? today} required />
        <SelectField
          name="paymentMethod"
          label="Payé par"
          defaultValue={expense?.paymentMethod ?? "CASH"}
          options={(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
        />
        <Field name="reference" label="Référence" defaultValue={expense?.reference ?? ""} placeholder="N° de reçu ou de facture fournisseur" />
      </div>
      <div className="flex justify-end gap-2">
        <a className="btn-ghost" href="/app/depenses">Annuler</a>
        <SubmitButton>{expense ? "Enregistrer" : "Ajouter la dépense"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
