import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/server/session.ts";
import { getClient } from "@/lib/server/services/clients.ts";
import { isAppError } from "@/lib/server/errors.ts";
import { toCents, toIso } from "@/lib/server/helpers.ts";
import { displayInvoiceStatus, type InvoiceStatus } from "@/lib/domain/status.ts";
import { formatDateFR, todayISO } from "@/lib/domain/dates.ts";
import { Badge, DefinitionList, EmptyState, InvoiceStatusBadge, Money, PageHeader, Panel } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { archiveClientAction, deleteClientAction } from "@/app/actions/clients.ts";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("clients.view");
  const { id } = await params;
  const data = await getClient(ctx, id).catch((e) => {
    if (isAppError(e) && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const { client: c, invoices, stats } = data;
  const canManage = ctx.permissions.has("clients.manage");
  const today = todayISO();
  const cur = ctx.currency;

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3">{c.name}{c.archived && <Badge tone="muted">Archivé</Badge>}</span>}
        description={c.type === "COMPANY" ? "Entreprise" : "Particulier"}
        back={{ href: "/app/clients", label: "Clients" }}
        actions={
          canManage && (
            <>
              {ctx.permissions.has("invoices.manage") && <Link className="btn-primary" href={`/app/factures/nouveau?client=${c.id}`}>Facturer</Link>}
              <Link className="btn-secondary" href={`/app/clients/${c.id}/modifier`}>Modifier</Link>
              <ActionButton action={archiveClientAction} fields={{ id: c.id, archived: c.archived ? "0" : "1" }}>
                {c.archived ? "Réactiver" : "Archiver"}
              </ActionButton>
              <ActionButton
                action={deleteClientAction}
                fields={{ id: c.id }}
                className="btn-danger"
                confirm={`Supprimer définitivement ${c.name} ? Cette action est impossible si le client a déjà des devis ou des factures (archivez-le plutôt).`}
              >
                Supprimer
              </ActionButton>
            </>
          )
        }
      />

      <section className="mb-6 grid gap-px overflow-hidden rounded-xl border border-salt-200 bg-salt-200 sm:grid-cols-3">
        {[
          { label: "Facturé", cents: stats.invoicedCents, cls: "text-port-950" },
          { label: "Encaissé", cents: stats.paidCents, cls: "text-lagoon-700" },
          { label: "Reste dû", cents: stats.balanceCents, cls: stats.balanceCents > 0 ? "text-coral-600" : "text-port-950" },
        ].map((s) => (
          <div key={s.label} className="bg-white px-5 py-4">
            <p className="text-sm text-port-600">{s.label}</p>
            <p className={`mt-1 text-2xl font-bold ${s.cls}`}><Money cents={s.cents} currency={cur} /></p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Coordonnées">
          <DefinitionList
            items={[
              { label: "Contact", value: c.contactName },
              { label: "NIF", value: c.taxId },
              { label: "E-mail", value: c.email },
              { label: "Téléphone", value: c.phone },
              { label: "Adresse", value: [c.address, c.city].filter(Boolean).join(", ") || null },
            ]}
          />
          {c.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-salt-50 p-3 text-sm text-port-700">{c.notes}</p>}
        </Panel>
        <Panel title="Factures" className="lg:col-span-2" bodyClassName="">
          {invoices.length === 0 ? (
            <EmptyState title="Aucune facture pour ce client" />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Numéro</th><th>Date</th><th>Échéance</th><th>Statut</th><th className="text-right">Total</th></tr></thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={i.id} className="row-link">
                      <td><Link href={`/app/factures/${i.id}`} className="font-semibold hover:text-brand-700">{i.number ?? "Brouillon"}</Link></td>
                      <td className="text-port-600">{formatDateFR(i.issueDate)}</td>
                      <td className="text-port-600">{formatDateFR(i.dueDate)}</td>
                      <td><InvoiceStatusBadge status={displayInvoiceStatus(i.status as InvoiceStatus, toIso(i.dueDate), today)} /></td>
                      <td className="text-right font-semibold"><Money cents={toCents(i.total)} currency={cur} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
