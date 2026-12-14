"use client";

import { useMemo, useState } from "react";
import { ActionForm, Field, SelectField, SubmitButton, TextArea, useFieldError } from "./forms.tsx";
import type { ActionState } from "@/lib/server/action-utils.ts";
import { computeDocument, computeLine } from "@/lib/domain/totals.ts";
import { centsToInputValue, formatMoney, parseMoney } from "@/lib/domain/money.ts";

type ProductOption = { id: string; name: string; unitPriceCents: number; taxRate: number; unit: string | null; type: string };

type LineState = {
  key: number;
  productId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
};

export type EditorDefaults = {
  clientId: string;
  issueDate: string;
  secondaryDate: string | null;
  notes: string | null;
  terms: string | null;
  lines: { productId: string | null; description: string; quantity: number; unitPriceCents: number; discountPercent: number; taxRate: number }[];
};

const num = (s: string): number => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

let nextKey = 1;

function LinesError() {
  const error = useFieldError("lines");
  return error ? <p className="field-error px-1">{error}</p> : null;
}

function LineFieldError({ index, field }: { index: number; field: string }) {
  const error = useFieldError(`lines.${index}.${field}`);
  return error ? <p className="field-error">{error}</p> : null;
}

/** Éditeur de devis et de factures : lignes, remises, TVA et totaux recalculés en direct (et de nouveau côté serveur). */
export function DocumentEditor({
  kind,
  action,
  id,
  clients,
  products,
  currency,
  defaultTaxRate,
  defaults,
  cancelHref,
}: {
  kind: "QUOTE" | "INVOICE";
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  id?: string;
  clients: { id: string; name: string }[];
  products: ProductOption[];
  currency: string;
  defaultTaxRate: number;
  defaults: EditorDefaults;
  cancelHref: string;
}) {
  const emptyLine = (): LineState => ({
    key: nextKey++,
    productId: "",
    description: "",
    quantity: "1",
    unitPrice: "",
    discountPercent: "0",
    taxRate: String(defaultTaxRate),
  });

  const [lines, setLines] = useState<LineState[]>(() =>
    defaults.lines.length
      ? defaults.lines.map((l) => ({
          key: nextKey++,
          productId: l.productId ?? "",
          description: l.description,
          quantity: String(l.quantity),
          unitPrice: centsToInputValue(l.unitPriceCents, currency),
          discountPercent: String(l.discountPercent),
          taxRate: String(l.taxRate),
        }))
      : [emptyLine()],
  );

  const update = (key: number, patch: Partial<LineState>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const pickProduct = (key: number, productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return update(key, { productId: "" });
    update(key, {
      productId,
      description: p.name,
      unitPrice: centsToInputValue(p.unitPriceCents, currency),
      taxRate: String(p.taxRate),
    });
  };

  const domainLines = lines.map((l) => ({
    quantity: num(l.quantity),
    unitPriceCents: parseMoney(l.unitPrice) ?? 0,
    discountPercent: num(l.discountPercent),
    taxRate: num(l.taxRate),
  }));
  const totals = useMemo(() => computeDocument(domainLines), [JSON.stringify(domainLines)]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = JSON.stringify(
    lines.map((l) => ({
      productId: l.productId || null,
      description: l.description,
      quantity: l.quantity.replace(",", "."),
      unitPrice: l.unitPrice,
      discountPercent: l.discountPercent.replace(",", ".") || "0",
      taxRate: l.taxRate.replace(",", ".") || "0",
    })),
  );

  const fmt = (c: number) => formatMoney(c, currency);

  return (
    <ActionForm action={action} className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="lines" value={payload} />

      <section className="panel p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <SelectField
            name="clientId"
            label="Client"
            defaultValue={defaults.clientId}
            placeholder="Choisir un client…"
            options={clients.map((c) => ({ value: c.id, label: c.name }))}
            className="md:col-span-1"
            required
          />
          <Field name="issueDate" label="Date d'émission" type="date" defaultValue={defaults.issueDate} required />
          <Field
            name="secondaryDate"
            label={kind === "QUOTE" ? "Valable jusqu'au" : "Date d'échéance"}
            type="date"
            defaultValue={defaults.secondaryDate ?? ""}
          />
        </div>
        {clients.length === 0 && (
          <p className="mt-3 text-sm text-amber-700">
            Vous n'avez encore aucun client. <a className="font-semibold underline" href="/app/clients/nouveau">Créez-en un</a> avant de continuer.
          </p>
        )}
      </section>

      <section className="panel">
        <div className="hidden grid-cols-[minmax(0,3fr)_90px_130px_80px_80px_130px_36px] gap-3 border-b border-salt-200 bg-salt-50 px-4 py-2.5 text-xs font-semibold text-port-600 lg:grid">
          <span>Désignation</span>
          <span className="text-right">Quantité</span>
          <span className="text-right">Prix unitaire HT</span>
          <span className="text-right">Remise %</span>
          <span className="text-right">TVA %</span>
          <span className="text-right">Total HT</span>
          <span />
        </div>
        <ol className="divide-y divide-salt-100">
          {lines.map((l, i) => {
            const t = computeLine(domainLines[i]);
            return (
              <li key={l.key} className="grid grid-cols-2 gap-3 px-4 py-4 lg:grid-cols-[minmax(0,3fr)_90px_130px_80px_80px_130px_36px] lg:items-start">
                <div className="col-span-2 space-y-2 lg:col-span-1">
                  {products.length > 0 && (
                    <select
                      aria-label={`Article de la ligne ${i + 1}`}
                      className="input text-port-700"
                      value={l.productId}
                      onChange={(e) => pickProduct(l.key, e.target.value)}
                    >
                      <option value="">Saisie libre</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    aria-label={`Désignation de la ligne ${i + 1}`}
                    className="input"
                    placeholder="Désignation"
                    value={l.description}
                    onChange={(e) => update(l.key, { description: e.target.value })}
                  />
                  <LineFieldError index={i} field="description" />
                </div>
                <label className="text-xs text-port-600 lg:text-transparent">
                  <span className="lg:sr-only">Quantité</span>
                  <input className="input num text-right" inputMode="decimal" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} />
                  <LineFieldError index={i} field="quantity" />
                </label>
                <label className="text-xs text-port-600 lg:text-transparent">
                  <span className="lg:sr-only">Prix unitaire HT</span>
                  <input className="input num text-right" inputMode="decimal" placeholder="0" value={l.unitPrice} onChange={(e) => update(l.key, { unitPrice: e.target.value })} />
                  <LineFieldError index={i} field="unitPrice" />
                </label>
                <label className="text-xs text-port-600 lg:text-transparent">
                  <span className="lg:sr-only">Remise %</span>
                  <input className="input num text-right" inputMode="decimal" value={l.discountPercent} onChange={(e) => update(l.key, { discountPercent: e.target.value })} />
                  <LineFieldError index={i} field="discountPercent" />
                </label>
                <label className="text-xs text-port-600 lg:text-transparent">
                  <span className="lg:sr-only">TVA %</span>
                  <input className="input num text-right" inputMode="decimal" value={l.taxRate} onChange={(e) => update(l.key, { taxRate: e.target.value })} />
                  <LineFieldError index={i} field="taxRate" />
                </label>
                <div className="num self-center text-right text-sm font-semibold text-port-900 lg:pt-2">{fmt(t.subtotalCents)}</div>
                <div className="flex justify-end lg:pt-1">
                  <button
                    type="button"
                    className="btn-ghost btn-sm text-coral-600"
                    onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                    disabled={lines.length === 1}
                    aria-label={`Supprimer la ligne ${i + 1}`}
                  >
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-6 border-t border-salt-200 px-4 py-4 md:flex-row md:items-start md:justify-between">
          <div>
            <button type="button" className="btn-secondary" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
              + Ajouter une ligne
            </button>
            <LinesError />
          </div>
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-port-600">
              <dt>Total HT</dt>
              <dd className="num">{fmt(totals.subtotalCents)}</dd>
            </div>
            {totals.discountCents > 0 && (
              <div className="flex justify-between text-port-600">
                <dt>dont remises</dt>
                <dd className="num">{fmt(totals.discountCents)}</dd>
              </div>
            )}
            {totals.taxBreakdown
              .filter((b) => b.taxCents > 0)
              .map((b) => (
                <div key={b.rate} className="flex justify-between text-port-600">
                  <dt>TVA {String(b.rate).replace(".", ",")} %</dt>
                  <dd className="num">{fmt(b.taxCents)}</dd>
                </div>
              ))}
            <div className="flex justify-between border-t border-salt-200 pt-2 text-base font-bold text-port-950">
              <dt>Total TTC</dt>
              <dd className="num">{fmt(totals.totalCents)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="panel grid gap-4 p-5 md:grid-cols-2">
        <TextArea name="notes" label="Notes (visibles sur le document)" defaultValue={defaults.notes ?? ""} maxLength={2000} />
        <TextArea name="terms" label="Conditions de paiement" defaultValue={defaults.terms ?? ""} maxLength={2000} />
      </section>

      <div className="flex flex-wrap justify-end gap-2">
        <a href={cancelHref} className="btn-ghost">
          Annuler
        </a>
        {kind === "INVOICE" ? (
          <>
            <SubmitButton className="btn-secondary" name="intent" value="draft">
              Enregistrer le brouillon
            </SubmitButton>
            <SubmitButton name="intent" value="issue" pendingText="Émission…">
              Enregistrer et émettre
            </SubmitButton>
          </>
        ) : (
          <SubmitButton>{id ? "Enregistrer le devis" : "Créer le devis"}</SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}
