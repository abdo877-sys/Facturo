import { AppNav, type NavGroup } from "@/components/app-nav.tsx";
import { requireTenant } from "@/lib/server/session.ts";
import { listUserCompanies } from "@/lib/server/services/auth.ts";
import { unreadCount } from "@/lib/server/services/notifications.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { getSubscriptionOverview } from "@/lib/server/services/billing.ts";
import Link from "next/link";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, ctx } = await requireTenant();
  const [companies, unread, overview] = await Promise.all([
    listUserCompanies(ctx.userId),
    unreadCount(ctx),
    getSubscriptionOverview(ctx),
  ]);
  const can = (p: Parameters<typeof ctx.permissions.has>[0]) => ctx.permissions.has(p);

  const groups: NavGroup[] = [
    {
      label: "Activité",
      items: [
        { href: "/app", label: "Tableau de bord" },
        { href: "/app/notifications", label: "Notifications", badge: unread },
      ],
    },
    {
      label: "Ventes",
      items: [
        ...(can("quotes.view") ? [{ href: "/app/devis", label: "Devis" }] : []),
        ...(can("invoices.view") ? [{ href: "/app/factures", label: "Factures" }, { href: "/app/paiements", label: "Paiements et impayés" }] : []),
        ...(can("clients.view") ? [{ href: "/app/clients", label: "Clients" }] : []),
      ],
    },
    {
      label: "Gestion",
      items: [
        ...(can("products.view") ? [{ href: "/app/produits", label: "Produits et services" }] : []),
        ...(can("stock.view") && ctx.plan.stockModule ? [{ href: "/app/stock", label: "Stock" }] : []),
        ...(can("expenses.view") ? [{ href: "/app/depenses", label: "Dépenses" }] : []),
      ],
    },
    {
      label: "Entreprise",
      items: [
        ...(can("employees.manage") ? [{ href: "/app/employes", label: "Employés et droits" }] : []),
        ...(can("settings.manage") ? [{ href: "/app/parametres", label: "Paramètres" }] : []),
        ...(can("billing.manage") ? [{ href: "/app/abonnement", label: "Abonnement" }] : []),
      ],
    },
  ].filter((g) => g.items.length > 0);

  const sub = overview.subscription;
  return (
    <div className="min-h-screen">
      <AppNav
        groups={groups}
        companyName={ctx.companyName}
        userName={ctx.userName}
        companies={companies}
        activeCompanyId={ctx.companyId}
        isPlatformAdmin={session.user.isPlatformAdmin}
      />
      <div className="lg:pl-64">
        {ctx.access === "readonly" && (
          <div className="bg-coral-600 px-6 py-2.5 text-sm text-white">
            L'abonnement de {ctx.companyName} n'est plus actif : vous pouvez consulter vos données mais plus les modifier.{" "}
            {can("billing.manage") && (
              <Link href="/app/abonnement" className="font-semibold underline">
                Voir l'abonnement
              </Link>
            )}
          </div>
        )}
        {ctx.access === "grace" && sub && (
          <div className="bg-amber-500 px-6 py-2.5 text-sm text-port-950">
            L'abonnement a expiré le {formatDateFR(sub.currentPeriodEnd)}. L'application passera en lecture seule à la fin du délai de grâce de 7 jours.
          </div>
        )}
        {sub?.status === "TRIALING" && ctx.access === "full" && (
          <div className="border-b border-brand-100 bg-brand-50 px-6 py-2 text-sm text-brand-900">
            Période d'essai de la formule {sub.plan.name} jusqu'au {formatDateFR(sub.currentPeriodEnd)}.
          </div>
        )}
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
