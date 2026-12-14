import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listNotifications, refreshAlerts } from "@/lib/server/services/notifications.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { EmptyState, PageHeader, Panel } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { markAllReadAction, markReadAction, refreshAlertsAction } from "@/app/actions/notifications.ts";

export const metadata = { title: "Notifications" };

const DOT: Record<string, string> = { danger: "bg-coral-500", warning: "bg-amber-500", info: "bg-brand-500" };

export default async function NotificationsPage() {
  const { ctx } = await requireTenant();
  await refreshAlerts(ctx.companyId).catch(() => 0);
  const items = await listNotifications(ctx);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Factures en retard ou bientôt échues, stock bas, devis qui expirent, abonnement. Les alertes sont recalculées chaque jour."
        actions={
          <>
            <ActionButton action={refreshAlertsAction} fields={{}} className="btn-secondary">Vérifier maintenant</ActionButton>
            {unread > 0 && <ActionButton action={markAllReadAction} fields={{}} className="btn-secondary">Tout marquer comme lu</ActionButton>}
          </>
        }
      />
      <Panel bodyClassName="">
        {items.length === 0 ? (
          <EmptyState title="Rien à signaler" text="Vous serez prévenu ici dès qu'une facture passe en retard ou qu'un article manque." />
        ) : (
          <ul className="divide-y divide-salt-100">
            {items.map((n) => (
              <li key={n.id} className={`flex items-start gap-3 px-5 py-4 ${n.readAt ? "opacity-60" : ""}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[n.severity] ?? "bg-port-600"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-port-900">{n.title}</p>
                  <p className="text-sm text-port-700">{n.message}</p>
                  <p className="mt-1 text-xs text-port-600">
                    {formatDateFR(n.createdAt)}
                    {n.link && (
                      <>
                        {" · "}
                        <Link className="font-semibold text-brand-700" href={n.link}>Ouvrir</Link>
                      </>
                    )}
                  </p>
                </div>
                {!n.readAt && (
                  <ActionButton action={markReadAction} fields={{ id: n.id }} className="btn-ghost btn-sm">Marquer comme lu</ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
