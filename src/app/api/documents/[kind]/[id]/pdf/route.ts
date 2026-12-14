import { tenantForApi } from "@/lib/server/session.ts";
import { buildDocumentPdf } from "@/lib/server/services/pdf.ts";
import { isAppError } from "@/lib/server/errors.ts";

export const runtime = "nodejs";

const KINDS = { factures: "INVOICE", devis: "QUOTE" } as const;

/** Téléchargement du PDF d'une facture ou d'un devis de l'entreprise active. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const docKind = KINDS[kind as keyof typeof KINDS];
  if (!docKind || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return new Response("Introuvable", { status: 404 });

  const ctx = await tenantForApi();
  if (!ctx) return new Response("Connexion requise", { status: 401 });

  try {
    const { bytes, fileName } = await buildDocumentPdf(ctx, docKind, id);
    const inline = new URL(request.url).searchParams.get("telecharger") !== "1";
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${fileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (isAppError(e)) {
      const status = e.code === "NOT_FOUND" ? 404 : e.code === "FORBIDDEN" ? 403 : 400;
      return new Response(e.message, { status });
    }
    console.error("[pdf]", e);
    return new Response("Erreur lors de la génération du PDF.", { status: 500 });
  }
}
