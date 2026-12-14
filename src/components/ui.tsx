import Link from "next/link";
import { formatMoney } from "@/lib/domain/money.ts";
import { INVOICE_STATUS_LABELS, QUOTE_STATUS_LABELS, type InvoiceDisplayStatus, type QuoteStatus } from "@/lib/domain/status.ts";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-2 inline-flex text-sm font-medium text-port-600 hover:text-port-900">
            ‹ {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-port-950 sm:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-port-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("panel", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-salt-100 px-5 py-3.5">
          {title && <h2 className="text-[0.95rem] font-bold text-port-900">{title}</h2>}
          {actions}
        </header>
      )}
      <div className={cx(bodyClassName ?? "p-5")}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "blue" | "green" | "amber" | "red" | "muted";
const TONES: Record<Tone, string> = {
  neutral: "bg-salt-100 text-port-800",
  blue: "bg-brand-50 text-brand-700",
  green: "bg-lagoon-50 text-lagoon-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-coral-50 text-coral-700",
  muted: "bg-salt-100 text-port-600",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {children}
    </span>
  );
}

const INVOICE_TONES: Record<InvoiceDisplayStatus, Tone> = {
  DRAFT: "muted",
  ISSUED: "blue",
  PARTIALLY_PAID: "amber",
  PAID: "green",
  OVERDUE: "red",
  CANCELLED: "muted",
};
export function InvoiceStatusBadge({ status }: { status: string }) {
  const s = status as InvoiceDisplayStatus;
  return <Badge tone={INVOICE_TONES[s] ?? "neutral"}>{INVOICE_STATUS_LABELS[s] ?? status}</Badge>;
}

const QUOTE_TONES: Record<QuoteStatus, Tone> = {
  DRAFT: "muted",
  SENT: "blue",
  ACCEPTED: "green",
  REJECTED: "red",
  EXPIRED: "amber",
  CONVERTED: "green",
};
export function QuoteStatusBadge({ status }: { status: string }) {
  const s = status as QuoteStatus;
  return <Badge tone={QUOTE_TONES[s] ?? "neutral"}>{QUOTE_STATUS_LABELS[s] ?? status}</Badge>;
}

/** Montant formaté : la devise est plus discrète que le nombre. */
export function Money({ cents, currency, className }: { cents: number; currency: string; className?: string }) {
  const text = formatMoney(cents, currency);
  const idx = text.lastIndexOf(currency);
  if (idx <= 0) return <span className={cx("num", className)}>{text}</span>;
  return (
    <span className={cx("num whitespace-nowrap", className)}>
      {text.slice(0, idx).trimEnd()}
      <span className="ml-1 text-[0.78em] font-medium opacity-60">{currency}</span>
    </span>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <svg width="44" height="52" viewBox="0 0 44 52" fill="none" aria-hidden className="mb-4 text-salt-300">
        <path d="M2 6 7 2l5 4 5-4 5 4 5-4 5 4 5-4 5 4v44H2V6Z" fill="currentColor" opacity=".35" />
        <path d="M10 18h24M10 26h24M10 34h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <p className="font-semibold text-port-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-port-600">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "blue", children }: { tone?: "blue" | "green" | "amber" | "red"; children: React.ReactNode }) {
  const styles = {
    blue: "border-brand-100 bg-brand-50 text-brand-900",
    green: "border-lagoon-100 bg-lagoon-50 text-lagoon-700",
    amber: "border-amber-100 bg-amber-50 text-amber-700",
    red: "border-coral-100 bg-coral-50 text-coral-700",
  }[tone];
  return <div className={cx("rounded-lg border px-4 py-3 text-sm", styles)}>{children}</div>;
}

export function Pagination({
  page,
  pageSize,
  total,
  href,
}: {
  page: number;
  pageSize: number;
  total: number;
  href: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between border-t border-salt-100 px-4 py-3 text-sm text-port-600" aria-label="Pagination">
      <span>
        Page {page} sur {pages} ({total} éléments)
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="btn-secondary btn-sm" href={href(page - 1)}>
            Précédente
          </Link>
        ) : null}
        {page < pages ? (
          <Link className="btn-secondary btn-sm" href={href(page + 1)}>
            Suivante
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

/** Onglets de filtre (liens). */
export function FilterTabs({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-salt-200 px-3" role="tablist">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          role="tab"
          aria-selected={it.key === active}
          className={cx(
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold",
            it.key === active ? "border-brand-600 text-brand-700" : "border-transparent text-port-600 hover:text-port-900",
          )}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

export function SearchForm({ defaultValue, placeholder, hidden }: { defaultValue?: string; placeholder: string; hidden?: Record<string, string> }) {
  return (
    <form className="flex gap-2" role="search">
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="sr-only" htmlFor="q">
        Rechercher
      </label>
      <input id="q" name="q" defaultValue={defaultValue} placeholder={placeholder} className="input w-64 max-w-full" />
      <button className="btn-secondary" type="submit">
        Rechercher
      </button>
    </form>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label}>
          <dt className="text-port-600">{it.label}</dt>
          <dd className="mt-0.5 font-medium text-port-900">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
