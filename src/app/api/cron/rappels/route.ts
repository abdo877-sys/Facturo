import { timingSafeEqual } from "node:crypto";
import { refreshAllCompanies } from "@/lib/server/services/notifications.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Recalcule chaque jour les alertes de toutes les entreprises (factures en retard, échéances proches,
 * stock bas, devis qui expirent, fin d'abonnement). À appeler par une tâche planifiée :
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://votre-domaine/api/cron/rappels
 */
export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  const result = await refreshAllCompanies();
  return Response.json({ ok: true, ...result });
}
