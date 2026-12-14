/** Utilitaires de dates. Les dates « métier » sont des jours calendaires (YYYY-MM-DD) à Djibouti. */
export const APP_TIME_ZONE = "Africa/Djibouti";

/** Date du jour au format YYYY-MM-DD dans le fuseau de Djibouti. */
export function todayISO(now: Date = new Date(), timeZone = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Convertit « YYYY-MM-DD » en Date UTC à minuit (stockage @db.Date). */
export function isoToDate(iso: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Date invalide : ${iso}`);
  const d = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) throw new Error(`Date invalide : ${iso}`);
  return d;
}

export function isValidISODate(iso: string): boolean {
  try {
    isoToDate(iso);
    return true;
  } catch {
    return false;
  }
}

/** Date stockée (minuit UTC) vers « YYYY-MM-DD ». */
export function dateToISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = isoToDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return dateToISO(d);
}

/** Nombre de jours entre deux dates ISO (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((isoToDate(b).getTime() - isoToDate(a).getTime()) / 86_400_000);
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** Les `n` derniers mois (clés YYYY-MM), du plus ancien au plus récent, en incluant le mois de `todayIso`. */
export function lastMonths(todayIso: string, n: number): string[] {
  const [y, m] = todayIso.split("-").map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const total = y * 12 + (m - 1) - i;
    const yy = Math.floor(total / 12);
    const mm = (total % 12) + 1;
    out.push(`${yy}-${String(mm).padStart(2, "0")}`);
  }
  return out;
}

const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS_FR[m - 1]} ${String(y).slice(2)}`;
}

/** Affichage « 13/12/2026 ». */
export function formatDateFR(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const s = typeof iso === "string" ? iso.slice(0, 10) : dateToISO(iso);
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

const MONTHS_LONG_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « décembre 2026 ». */
export function monthLongLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS_LONG_FR[m - 1]} ${y}`;
}
