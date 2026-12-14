import Link from "next/link";
import { requireTenant } from "@/lib/server/session.ts";
import { listExpenses } from "@/lib/server/services/expenses.ts";
import { pageParam } from "@/lib/server/page-utils.ts";
import { formatDateFR, lastMonths, monthLongLabel, todayISO } from "@/lib/domain/dates.ts";
import { EXPENSE_CATEGORY_LABELS, EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/domain/schemas.ts";
import { BarList } from "@/components/charts.tsx";
import { EmptyState, Money, PageHeader, Pagination, Panel } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { deleteExpenseAction } from "@/app/actions/expenses.ts";

export const metadata = { title: "Dépenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireTenant("expenses.view");
  const sp = await searchParams;
  const today = todayISO();
  const months = lastMonths(today, 12).reverse();
  const month = sp.mois && /^\d{4}-\d{2}$/.test(sp.mois) ? sp.mois : sp.mois === "tout" ? undefined : today.slice(0, 7);
  const category = EXPENSE_CATEGORIES.includes(sp.categorie as ExpenseCategory) ? sp.categorie : undefined;
  const data = await listExpenses(ctx, { month, category, page: pageParam(sp.page) });
  const canManage = ctx.permissions.has("expenses.manage");
  const cur = ctx.currency;
  const link = (p: number) => `/app/depenses?${new URLSearchParams({ mois: month ?? "tout", ...(category ? { categorie: category } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Dépenses"
        description="Loyer, achats, salaires, carburant… Elles sont déduites du chiffre d'affaires pour calculer le bénéfice."
        actions={canManage && <Link className="btn-primary" href="/app/depenses/nouveau">Nouvelle dépense</Link>}
      />

      <form className="panel mb-6 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label" htmlFor="mois">Période</label>
          <select id="mois" name="mois" defaultValue={month ?? "tout"} className="input">
            {months.map((m) => <option key={m} value={m}>{monthLongLabel(m)}</option>)}
            <option value="tout">Toutes les dates</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="categorie">Catégorie</label>
          <select id="categorie" name="categorie" defaultValue={category ?? ""} className="input">
            <option value="">Toutes</option>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>)}
          </select>
        </div>
        <button className="btn-secondary" type="submit">Filtrer</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel bodyClassName="">
          {data.items.length === 0 ? (
            <EmptyState
              title="Aucune dépense sur cette période"
              action={canManage ? <Link className="btn-primary" href="/app/depenses/nouveau">Ajouter une dépense</Link> : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Date</th><th>Description</th><th>Catégorie</th><th className="text-right">Montant</th>{canManage && <th />}</tr></thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id}>
                      <td className="text-port-600">{formatDateFR(e.date)}</td>
                      <td>
                        <p className="font-medium text-port-900">{e.description}</p>
                        {e.supplier && <p className="text-xs text-port-600">{e.supplier}</p>}
                      </td>
                      <td className="text-port-700">{EXPENSE_CATEGORY_LABELS[e.category as ExpenseCategory] ?? e.category}</td>
                      <td className="text-right font-semibold"><Money cents={e.amountCents} currency={cur} /></td>
                      {canManage && (
                        <td>
                          <div className="flex justify-end gap-1.5">
                            <Link className="btn-ghost btn-sm" href={`/app/depenses/${e.id}/modifier`}>Modifier</Link>
                            <ActionButton action={deleteExpenseAction} fields={{ id: e.id }} className="btn-ghost btn-sm text-coral-600" confirm="Supprimer cette dépense ?">
                              Supprimer
                            </ActionButton>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={link} />
        </Panel>
        <Panel title={month ? `Total ${monthLongLabel(month)}` : "Total"}>
          <p className="mb-5 text-2xl font-bold"><Money cents={data.totalCents} currency={cur} /></p>
          <BarList
            color="bg-brand-300"
            items={data.byCategory.map((c) => ({ label: EXPENSE_CATEGORY_LABELS[c.category as ExpenseCategory] ?? c.category, cents: c.amountCents }))}
            currency={cur}
          />
        </Panel>
      </div>
    </>
  );
}
