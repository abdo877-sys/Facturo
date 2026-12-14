import { daysBetween } from "./dates.ts";
import { formatMoney, type Cents } from "./money.ts";

/**
 * Calcule les alertes à afficher (factures en retard, stock bas, devis qui expirent,
 * abonnement à renouveler). Chaque alerte a une clé stable : le serveur l'enregistre
 * une seule fois par entreprise, ce qui évite les doublons à chaque calcul.
 */
export type AlertSeverity = "info" | "warning" | "danger";
export type Alert = {
  key: string;
  type: "INVOICE_OVERDUE" | "INVOICE_DUE_SOON" | "LOW_STOCK" | "QUOTE_EXPIRING" | "SUBSCRIPTION";
  severity: AlertSeverity;
  title: string;
  message: string;
  link: string;
};

export type ReminderInput = {
  today: string;
  currency: string;
  invoices: { id: string; number: string; clientName: string; dueDate: string | null; status: string; balanceCents: Cents }[];
  products: { id: string; name: string; trackStock: boolean; stockQty: number; lowStockThreshold: number }[];
  quotes: { id: string; number: string; clientName: string; validUntil: string | null; status: string }[];
  subscription: { currentPeriodEnd: string; status: string } | null;
};

export function computeAlerts(input: ReminderInput): Alert[] {
  const alerts: Alert[] = [];
  const { today, currency } = input;

  for (const inv of input.invoices) {
    if (!inv.dueDate || inv.balanceCents <= 0) continue;
    if (inv.status !== "ISSUED" && inv.status !== "PARTIALLY_PAID") continue;
    const days = daysBetween(today, inv.dueDate);
    const amount = formatMoney(inv.balanceCents, currency);
    if (days < 0) {
      const late = -days;
      // Une alerte par palier de retard (1, 7, 30 jours) pour relancer sans spammer.
      const tier = late >= 30 ? 30 : late >= 7 ? 7 : 1;
      alerts.push({
        key: `invoice-overdue:${inv.id}:${tier}`,
        type: "INVOICE_OVERDUE",
        severity: "danger",
        title: `Facture ${inv.number} en retard`,
        message: `${inv.clientName} doit ${amount}, échue depuis ${late} jour${late > 1 ? "s" : ""}.`,
        link: `/app/factures/${inv.id}`,
      });
    } else if (days <= 3) {
      alerts.push({
        key: `invoice-due-soon:${inv.id}`,
        type: "INVOICE_DUE_SOON",
        severity: "warning",
        title: `Facture ${inv.number} bientôt échue`,
        message: `${amount} attendus de ${inv.clientName} ${days === 0 ? "aujourd'hui" : `dans ${days} jour${days > 1 ? "s" : ""}`}.`,
        link: `/app/factures/${inv.id}`,
      });
    }
  }

  for (const p of input.products) {
    if (!p.trackStock || p.lowStockThreshold <= 0) continue;
    if (p.stockQty <= p.lowStockThreshold) {
      const level = p.stockQty <= 0 ? "out" : "low";
      alerts.push({
        key: `low-stock:${p.id}:${level}:${today.slice(0, 7)}`,
        type: "LOW_STOCK",
        severity: level === "out" ? "danger" : "warning",
        title: level === "out" ? `Rupture de stock : ${p.name}` : `Stock bas : ${p.name}`,
        message: `Il reste ${p.stockQty} unité(s), seuil d'alerte : ${p.lowStockThreshold}.`,
        link: `/app/stock`,
      });
    }
  }

  for (const q of input.quotes) {
    if (!q.validUntil || (q.status !== "SENT" && q.status !== "DRAFT")) continue;
    const days = daysBetween(today, q.validUntil);
    if (days >= 0 && days <= 3) {
      alerts.push({
        key: `quote-expiring:${q.id}`,
        type: "QUOTE_EXPIRING",
        severity: "info",
        title: `Le devis ${q.number} expire bientôt`,
        message: `Le devis pour ${q.clientName} est valable jusqu'au ${q.validUntil.split("-").reverse().join("/")}.`,
        link: `/app/devis/${q.id}`,
      });
    }
  }

  if (input.subscription && input.subscription.status !== "SUSPENDED") {
    const days = daysBetween(today, input.subscription.currentPeriodEnd);
    if (days <= 7) {
      alerts.push({
        key: `subscription:${input.subscription.currentPeriodEnd}:${days < 0 ? "expired" : "soon"}`,
        type: "SUBSCRIPTION",
        severity: days < 0 ? "danger" : "warning",
        title: days < 0 ? "Votre abonnement a expiré" : "Votre abonnement arrive à échéance",
        message:
          days < 0
            ? "Renouvelez votre abonnement pour continuer à créer des documents."
            : `Votre période se termine dans ${days} jour${days > 1 ? "s" : ""}.`,
        link: `/app/abonnement`,
      });
    }
  }

  return alerts;
}
