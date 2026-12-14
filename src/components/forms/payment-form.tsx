"use client";

import { ActionForm, Field, SelectField, SubmitButton } from "../forms.tsx";
import { recordPaymentAction } from "@/app/actions/payments.ts";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/domain/status.ts";
import { centsToInputValue } from "@/lib/domain/money.ts";

export function PaymentForm({ invoiceId, balanceCents, currency, today }: { invoiceId: string; balanceCents: number; currency: string; today: string }) {
  return (
    <ActionForm action={recordPaymentAction} className="space-y-3" resetOnSuccess>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Field name="amount" label={`Montant (${currency})`} inputMode="decimal" defaultValue={centsToInputValue(balanceCents, currency)} required />
      <Field name="date" label="Date" type="date" defaultValue={today} required />
      <SelectField
        name="method"
        label="Mode de paiement"
        defaultValue="CASH"
        options={(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
      />
      <Field name="reference" label="Référence" placeholder="N° de chèque, de transaction…" />
      <SubmitButton className="btn-primary w-full">Enregistrer le paiement</SubmitButton>
    </ActionForm>
  );
}
