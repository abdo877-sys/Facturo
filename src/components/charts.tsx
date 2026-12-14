import { niceTicks, type MonthPoint } from "@/lib/domain/dashboard.ts";
import { formatMoney } from "@/lib/domain/money.ts";

function compact(cents: number): string {
  const v = Math.abs(cents / 100);
  const sign = cents < 0 ? "−" : "";
  if (v >= 1_000_000) return `${sign}${(v / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`;
  if (v >= 1_000) return `${sign}${(v / 1_000).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} k`;
  return `${sign}${v.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}`;
}

/**
 * Graphique 12 mois : chiffre d'affaires HT et dépenses en barres, bénéfice en ligne.
 * SVG pur, rendu côté serveur (aucune bibliothèque de graphiques).
 */
export function MonthlyChart({ series, currency }: { series: MonthPoint[]; currency: string }) {
  const W = 760;
  const H = 260;
  const pad = { l: 52, r: 12, t: 12, b: 30 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const max = Math.max(1, ...series.flatMap((p) => [p.revenueCents, p.expensesCents, p.profitCents]));
  const minProfit = Math.min(0, ...series.map((p) => p.profitCents));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const negTicks = minProfit < 0 ? niceTicks(-minProfit, 2).slice(1).map((t) => -t) : [];
  const bottom = negTicks.length ? negTicks[negTicks.length - 1] : 0;
  const range = top - bottom;
  const y = (v: number) => pad.t + innerH * (1 - (v - bottom) / range);
  const slot = innerW / series.length;
  const barW = Math.min(14, slot / 3.2);

  const profitPath = series
    .map((p, i) => `${i === 0 ? "M" : "L"}${(pad.l + slot * i + slot / 2).toFixed(1)},${y(p.profitCents).toFixed(1)}`)
    .join(" ");

  const summary = series
    .map((p) => `${p.label} : CA ${formatMoney(p.revenueCents, currency)}, dépenses ${formatMoney(p.expensesCents, currency)}`)
    .join(" ; ");

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Évolution sur 12 mois. ${summary}`}>
        {[...[...negTicks].reverse(), ...ticks].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#cdd5df" : "#eef1f5"} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#3a6788">
              {compact(t)}
            </text>
          </g>
        ))}
        {series.map((p, i) => {
          const cx = pad.l + slot * i + slot / 2;
          return (
            <g key={p.key}>
              <rect x={cx - barW - 1.5} y={y(p.revenueCents)} width={barW} height={Math.max(0, y(0) - y(p.revenueCents))} rx="3" fill="#1c47f5">
                <title>{`${p.label} — chiffre d'affaires HT : ${formatMoney(p.revenueCents, currency)}`}</title>
              </rect>
              <rect x={cx + 1.5} y={y(p.expensesCents)} width={barW} height={Math.max(0, y(0) - y(p.expensesCents))} rx="3" fill="#bcd3ff">
                <title>{`${p.label} — dépenses : ${formatMoney(p.expensesCents, currency)}`}</title>
              </rect>
              <text x={cx} y={H - 10} textAnchor="middle" fontSize="11" fill="#3a6788">
                {p.label}
              </text>
            </g>
          );
        })}
        <path d={profitPath} fill="none" stroke="#14a394" strokeWidth="2.25" strokeLinejoin="round" />
        {series.map((p, i) => (
          <circle key={p.key} cx={pad.l + slot * i + slot / 2} cy={y(p.profitCents)} r="3.2" fill="#fff" stroke="#14a394" strokeWidth="2">
            <title>{`${p.label} — bénéfice : ${formatMoney(p.profitCents, currency)}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-port-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> Chiffre d'affaires HT
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand-200" /> Dépenses
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-lagoon-500" /> Bénéfice (CA − dépenses)
        </span>
      </figcaption>
    </figure>
  );
}

/** Barres horizontales proportionnelles (répartition des dépenses, meilleurs clients). */
export function BarList({ items, currency, color = "bg-brand-600" }: { items: { label: string; cents: number }[]; currency: string; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.cents));
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-port-800">{it.label}</span>
            <span className="num shrink-0 font-semibold text-port-900">{formatMoney(it.cents, currency)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-salt-100">
            <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${Math.max(2, (it.cents / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
