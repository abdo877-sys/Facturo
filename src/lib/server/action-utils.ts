import { unstable_rethrow } from "next/navigation";
import { AppError, isAppError } from "./errors.ts";

/** État renvoyé par une action serveur et affiché par le formulaire. */
export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Information à montrer une seule fois (ex. mot de passe temporaire). */
  secret?: string;
} | null;

/**
 * Convertit un FormData en objet simple. Les champs listés dans `arrays` sont lus avec getAll
 * (cases à cocher multiples). Les fichiers sont ignorés.
 */
export function formToObject(fd: FormData, arrays: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    if (key.startsWith("$ACTION")) continue;
    if (arrays.includes(key)) out[key] = fd.getAll(key).filter((x) => typeof x === "string");
    else {
      const value = fd.get(key);
      if (typeof value === "string") out[key] = value;
    }
  }
  for (const key of arrays) if (!(key in out)) out[key] = [];
  return out;
}

export function invalid(errors: Record<string, string>, message = "Certains champs sont invalides."): ActionState {
  return { ok: false, message, errors };
}

/**
 * Exécute une action et transforme les erreurs métier en message lisible.
 * Les redirections de Next.js sont relancées ; les erreurs inattendues sont journalisées
 * sans exposer leur détail au navigateur.
 */
export async function runAction(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try {
    const result = await fn();
    return result ?? { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    if (isAppError(e)) return { ok: false, message: e.message, errors: e.fieldErrors };
    console.error("[action] erreur inattendue", e);
    return { ok: false, message: "Une erreur inattendue est survenue. Réessayez dans un instant." };
  }
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Lit et valide un identifiant envoyé par un formulaire (champ caché). */
export function formId(fd: FormData, key = "id"): string {
  const value = fd.get(key);
  if (typeof value !== "string" || !ID_RE.test(value)) throw new AppError("VALIDATION", "Identifiant invalide.");
  return value;
}
