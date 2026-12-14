import { SUBSCRIPTION_STATUS_LABELS, type AccessLevel, type SubscriptionStatus } from "@/lib/domain/plans.ts";
import { Badge } from "@/components/ui.tsx";

export function SubscriptionBadge({ status, access }: { status: string | null; access?: AccessLevel }) {
  if (!status) return <Badge tone="red">Sans abonnement</Badge>;
  if (access === "readonly") return <Badge tone="red">Lecture seule</Badge>;
  if (access === "grace") return <Badge tone="amber">Période de grâce</Badge>;
  const tone = status === "ACTIVE" ? "green" : status === "TRIALING" ? "blue" : status === "PAST_DUE" ? "amber" : "red";
  return <Badge tone={tone}>{SUBSCRIPTION_STATUS_LABELS[status as SubscriptionStatus] ?? status}</Badge>;
}
