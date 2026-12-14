import { formatDateFR } from "@/lib/domain/dates.ts";
import { formatMoney, formatQuantity } from "@/lib/domain/money.ts";
import { computeDocument } from "@/lib/domain/totals.ts";
import type { DocumentView } from "@/lib/server/services/documents.ts";

type Company = {
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  taxId: string | null;
  primaryColor: string;
  hasLogo: boolean;
};

/** Aperçu à l'écran d'une facture ou d'un devis, mis en page comme le PDF. */
export function DocumentPaper({ doc, company, currency }: { doc: DocumentView; company: Company; currency: string }) {
  const fmt = (c: number) => formatMoney(c, currency);
  const breakdown = computeDocument(
    doc.lines.map((l) => ({ quantity: l.quantity, unitPriceCents: l.unitPriceCents, discountPercent: l.discountPercent, taxRate: l.taxRate })),
  ).taxBreakdown.filter((b) => b.taxCents > 0);
  const title = doc.kind === "INVOICE" ? "Facture" : "Devis";
  const watermark = doc.status === "DRAFT" ? "Brouillon" : doc.status === "CANCELLED" ? "Annulée" : null;

  return (
    <article className="paper overflow-hidden rounded-b-xl px-6 pb-8 pt-10 sm:px-10" aria-label={`${title} ${doc.number ?? "brouillon"}`}>
      {watermark && (
        <span className="pointer-events-none absolute right-6 top-8 rotate-6 rounded border-2 border-coral-500/60 px-3 py-1 text-sm font-extrabold text-coral-500/70">
          {watermark}
        </span>
      )}
      <header className="flex flex-col gap-6 sm:flex-row sm:justify-between">
        <div>
          {company.hasLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/api/logo" alt={`Logo ${company.name}`} className="mb-3 max-h-14 max-w-[180px] object-contain" />
          )}
          <p className="font-bold text-port-950">{company.name}</p>
          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-port-600">
            {[company.address, company.city, company.phone, company.email, company.taxId && `NIF : ${company.taxId}`].filter(Boolean).join("\n")}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-3xl font-extrabold tracking-tight" style={{ color: company.primaryColor }}>
            {title}
          </p>
          <p className="num mt-1 font-semibold text-port-900">{doc.number ?? "Numéro attribué à l'émission"}</p>
          <p className="mt-2 text-xs text-port-600">
            Date : {formatDateFR(doc.issueDate)}
            {doc.secondaryDate && (
              <>
                <br />
                {doc.kind === "INVOICE" ? "Échéance" : "Valable jusqu'au"} : {formatDateFR(doc.secondaryDate)}
              </>
            )}
          </p>
        </div>
      </header>

      <div className="mt-8 rounded-lg bg-salt-50 p-4 text-sm sm:ml-auto sm:max-w-xs">
        <p className="text-xs text-port-600">{doc.kind === "INVOICE" ? "Facturé à" : "Destinataire"}</p>
        <p className="mt-1 font-bold text-port-950">{doc.client.name}</p>
        <p className="whitespace-pre-line text-xs leading-relaxed text-port-600">
          {[doc.client.contactName && `À l'attention de ${doc.client.contactName}`, doc.client.address, doc.client.city, doc.client.phone, doc.client.taxId && `NIF : ${doc.client.taxId}`]
            .filter(Boolean)
            .join("\n")}
        </p>
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-xs text-white" style={{ backgroundColor: company.primaryColor }}>
              <th className="px-3 py-2 font-semibold">Désignation</th>
              <th className="px-3 py-2 text-right font-semibold">Qté</th>
              <th className="px-3 py-2 text-right font-semibold">Prix unit. HT</th>
              <th className="px-3 py-2 text-right font-semibold">Remise</th>
              <th className="px-3 py-2 text-right font-semibold">TVA</th>
              <th className="px-3 py-2 text-right font-semibold">Total HT</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.id} className="border-b border-salt-100">
                <td className="px-3 py-2.5 text-port-900">{l.description}</td>
                <td className="num px-3 py-2.5 text-right">{formatQuantity(l.quantity)}</td>
                <td className="num px-3 py-2.5 text-right">{fmt(l.unitPriceCents)}</td>
                <td className="num px-3 py-2.5 text-right text-port-600">{l.discountPercent ? `${String(l.discountPercent).replace(".", ",")} %` : "—"}</td>
                <td className="num px-3 py-2.5 text-right text-port-600">{String(l.taxRate).replace(".", ",")} %</td>
                <td className="num px-3 py-2.5 text-right font-semibold">{fmt(l.subtotalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="ml-auto mt-6 max-w-xs space-y-1.5 text-sm">
        <div className="flex justify-between text-port-600"><dt>Total HT</dt><dd className="num">{fmt(doc.subtotalCents)}</dd></div>
        {doc.discountCents > 0 && <div className="flex justify-between text-port-600"><dt>dont remises</dt><dd className="num">{fmt(doc.discountCents)}</dd></div>}
        {breakdown.map((b) => (
          <div key={b.rate} className="flex justify-between text-port-600"><dt>TVA {String(b.rate).replace(".", ",")} %</dt><dd className="num">{fmt(b.taxCents)}</dd></div>
        ))}
        <div className="flex justify-between rounded-md px-3 py-2 text-base font-bold text-white" style={{ backgroundColor: company.primaryColor }}>
          <dt>Total TTC</dt>
          <dd className="num">{fmt(doc.totalCents)}</dd>
        </div>
        {doc.kind === "INVOICE" && doc.paidCents > 0 && (
          <>
            <div className="flex justify-between px-3 text-port-600"><dt>Déjà payé</dt><dd className="num">{fmt(doc.paidCents)}</dd></div>
            <div className="flex justify-between px-3 font-bold text-port-950"><dt>Reste à payer</dt><dd className="num">{fmt(doc.balanceCents)}</dd></div>
          </>
        )}
      </dl>

      {(doc.notes || doc.terms) && (
        <div className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
          {doc.notes && (
            <div>
              <p className="text-xs font-semibold text-port-600">Notes</p>
              <p className="mt-1 whitespace-pre-line text-port-800">{doc.notes}</p>
            </div>
          )}
          {doc.terms && (
            <div>
              <p className="text-xs font-semibold text-port-600">Conditions</p>
              <p className="mt-1 whitespace-pre-line text-port-800">{doc.terms}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
