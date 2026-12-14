/** Numérotation des documents : « FAC-2026-0001 », « DEV-2026-0042 ». */
export type DocumentKind = "INVOICE" | "QUOTE";

export const DEFAULT_PREFIXES: Record<DocumentKind, string> = { INVOICE: "FAC", QUOTE: "DEV" };

export function sanitizePrefix(prefix: string, fallback: string): string {
  const p = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return p || fallback;
}

export function formatDocumentNumber(prefix: string, year: number, sequence: number, pad = 4): string {
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error("Numéro de séquence invalide");
  return `${prefix}-${year}-${String(sequence).padStart(pad, "0")}`;
}
