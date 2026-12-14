import { parseMoney, type Cents } from "./money.ts";
import { isValidISODate } from "./dates.ts";

/**
 * Mini-bibliothèque de validation côté serveur, sans dépendance.
 * Chaque champ est un « check » qui transforme une valeur brute (souvent une chaîne
 * issue d'un formulaire) en valeur typée, ou renvoie un message d'erreur en français.
 */
export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: string; errors?: Record<string, string> };
export type Check<T> = (raw: unknown) => CheckResult<T>;
export type Infer<C> = C extends Check<infer T> ? T : never;

const ok = <T>(value: T): CheckResult<T> => ({ ok: true, value });
const fail = <T>(error: string): CheckResult<T> => ({ ok: false, error });

function asString(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "string") return raw.trim();
  if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
  return "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const v = {
  text(opts: { min?: number; max?: number; label?: string } = {}): Check<string> {
    const { min = 1, max = 255, label = "Ce champ" } = opts;
    return (raw) => {
      const s = asString(raw);
      if (s.length < min) return fail(min <= 1 ? `${label} est obligatoire.` : `${label} doit contenir au moins ${min} caractères.`);
      if (s.length > max) return fail(`${label} ne doit pas dépasser ${max} caractères.`);
      return ok(s);
    };
  },

  optionalText(opts: { max?: number; label?: string } = {}): Check<string | null> {
    const { max = 1000, label = "Ce champ" } = opts;
    return (raw) => {
      const s = asString(raw);
      if (s === "") return ok(null);
      if (s.length > max) return fail(`${label} ne doit pas dépasser ${max} caractères.`);
      return ok(s);
    };
  },

  email(): Check<string> {
    return (raw) => {
      const s = asString(raw).toLowerCase();
      if (!s) return fail("L'adresse e-mail est obligatoire.");
      if (s.length > 254 || !EMAIL_RE.test(s)) return fail("L'adresse e-mail n'est pas valide.");
      return ok(s);
    };
  },

  optionalEmail(): Check<string | null> {
    return (raw) => {
      const s = asString(raw).toLowerCase();
      if (!s) return ok(null);
      if (s.length > 254 || !EMAIL_RE.test(s)) return fail("L'adresse e-mail n'est pas valide.");
      return ok(s);
    };
  },

  /** Montant saisi (« 1 500,50 ») converti en centimes. */
  money(opts: { min?: number; label?: string; allowZero?: boolean } = {}): Check<Cents> {
    const { label = "Le montant", allowZero = true } = opts;
    return (raw) => {
      const cents = typeof raw === "number" ? Math.round(raw * 100) : parseMoney(asString(raw));
      if (cents === null || !Number.isSafeInteger(cents)) return fail(`${label} n'est pas un nombre valide.`);
      if (cents < 0) return fail(`${label} ne peut pas être négatif.`);
      if (!allowZero && cents === 0) return fail(`${label} doit être supérieur à zéro.`);
      if (cents > 99_999_999_999_99) return fail(`${label} est trop élevé.`);
      return ok(cents);
    };
  },

  number(opts: { min?: number; max?: number; decimals?: number; label?: string; defaultValue?: number } = {}): Check<number> {
    const { min = -Infinity, max = Infinity, decimals = 3, label = "La valeur", defaultValue } = opts;
    return (raw) => {
      const s = asString(raw).replace(/[\s  ]/g, "").replace(",", ".");
      if (s === "" && defaultValue !== undefined) return ok(defaultValue);
      if (!/^-?\d+(\.\d+)?$/.test(s)) return fail(`${label} n'est pas un nombre valide.`);
      const n = Number(s);
      const decPart = s.split(".")[1] ?? "";
      if (decPart.length > decimals)
        return fail(decimals === 0 ? `${label} doit être un nombre entier.` : `${label} : ${decimals} décimales maximum.`);
      if (n < min) return fail(`${label} doit être supérieur ou égal à ${min}.`);
      if (n > max) return fail(`${label} doit être inférieur ou égal à ${max}.`);
      return ok(n);
    };
  },

  optionalInt(opts: { min?: number; max?: number; label?: string } = {}): Check<number | null> {
    const inner = v.number({ ...opts, decimals: 0 });
    return (raw) => (asString(raw) === "" ? ok(null) : inner(raw));
  },

  date(opts: { label?: string } = {}): Check<string> {
    const { label = "La date" } = opts;
    return (raw) => {
      const s = asString(raw);
      if (!s) return fail(`${label} est obligatoire.`);
      if (!isValidISODate(s)) return fail(`${label} n'est pas valide.`);
      return ok(s);
    };
  },

  optionalDate(opts: { label?: string } = {}): Check<string | null> {
    const inner = v.date(opts);
    return (raw) => (asString(raw) === "" ? ok(null) : inner(raw));
  },

  oneOf<const T extends string>(values: readonly T[], opts: { label?: string; defaultValue?: T } = {}): Check<T> {
    const { label = "La valeur", defaultValue } = opts;
    return (raw) => {
      const s = asString(raw);
      if (s === "" && defaultValue !== undefined) return ok(defaultValue);
      return (values as readonly string[]).includes(s) ? ok(s as T) : fail(`${label} n'est pas valide.`);
    };
  },

  /** Case à cocher HTML : présente (« on ») = vrai. */
  bool(): Check<boolean> {
    return (raw) => ok(raw === true || raw === "on" || raw === "true" || raw === "1");
  },

  id(opts: { label?: string } = {}): Check<string> {
    const { label = "L'identifiant" } = opts;
    return (raw) => {
      const s = asString(raw);
      return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? ok(s) : fail(`${label} est manquant ou invalide.`);
    };
  },

  optionalId(): Check<string | null> {
    return (raw) => {
      const s = asString(raw);
      if (!s) return ok(null);
      return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? ok(s) : fail("Identifiant invalide.");
    };
  },

  /** Couleur hexadécimale « #1c47f5 ». */
  color(): Check<string> {
    return (raw) => {
      const s = asString(raw).toLowerCase();
      return /^#[0-9a-f]{6}$/.test(s) ? ok(s) : fail("La couleur doit être au format #RRVVBB.");
    };
  },

  array<T>(item: Check<T>, opts: { min?: number; max?: number; label?: string } = {}): Check<T[]> {
    const { min = 0, max = 500, label = "La liste" } = opts;
    return (raw) => {
      let arr: unknown = raw;
      if (typeof raw === "string") {
        try {
          arr = JSON.parse(raw);
        } catch {
          return fail(`${label} n'est pas valide.`);
        }
      }
      if (!Array.isArray(arr)) return fail(`${label} n'est pas valide.`);
      if (arr.length < min) return fail(min === 1 ? `${label} doit contenir au moins un élément.` : `${label} doit contenir au moins ${min} éléments.`);
      if (arr.length > max) return fail(`${label} contient trop d'éléments (${max} maximum).`);
      const out: T[] = [];
      const errors: Record<string, string> = {};
      arr.forEach((el, i) => {
        const r = item(el);
        if (r.ok) out.push(r.value);
        else if (r.errors) for (const [k, msg] of Object.entries(r.errors)) errors[`${i}.${k}`] = msg;
        else errors[String(i)] = r.error;
      });
      if (Object.keys(errors).length) return { ok: false, error: `${label} contient des erreurs.`, errors };
      return ok(out);
    };
  },

  object<S extends Record<string, Check<unknown>>>(shape: S): Check<{ [K in keyof S]: Infer<S[K]> }> {
    return (raw) => {
      const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      const errors: Record<string, string> = {};
      for (const [key, check] of Object.entries(shape)) {
        const r = check(input[key]);
        if (r.ok) out[key] = r.value;
        else if (r.errors) {
          errors[key] = r.error;
          for (const [k, msg] of Object.entries(r.errors)) errors[`${key}.${k}`] = msg;
        } else errors[key] = r.error;
      }
      if (Object.keys(errors).length) return { ok: false, error: "Le formulaire contient des erreurs.", errors };
      return ok(out as { [K in keyof S]: Infer<S[K]> });
    };
  },
};

export type ParseResult<T> = { success: true; data: T } | { success: false; errors: Record<string, string>; message: string };

/** Valide une entrée avec un schéma objet et renvoie un résultat simple à exploiter dans les actions. */
export function parse<T>(schema: Check<T>, input: unknown): ParseResult<T> {
  const r = schema(input);
  if (r.ok) return { success: true, data: r.value };
  return { success: false, errors: r.errors ?? { _form: r.error }, message: r.error };
}
