import { db } from "@/lib/server/db.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vérification de santé pour l'hébergeur : l'application répond et la base de données est joignable. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", database: "ok" });
  } catch {
    return Response.json({ status: "error", database: "unreachable" }, { status: 503 });
  }
}
