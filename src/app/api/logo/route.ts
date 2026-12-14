import { tenantForApi } from "@/lib/server/session.ts";
import { getLogo } from "@/lib/server/services/settings.ts";

export const runtime = "nodejs";

/** Logo de l'entreprise active (servi uniquement aux membres connectés). */
export async function GET() {
  const ctx = await tenantForApi();
  if (!ctx) return new Response(null, { status: 401 });
  const logo = await getLogo(ctx);
  if (!logo) return new Response(null, { status: 404 });
  return new Response(Buffer.from(logo.bytes), {
    headers: { "Content-Type": logo.mime, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
