import { requireTenant } from "@/lib/server/session.ts";
import { todayISO } from "@/lib/domain/dates.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ExpenseForm } from "@/components/forms/expense-form.tsx";

export const metadata = { title: "Nouvelle dépense" };

export default async function NewExpensePage() {
  const { ctx } = await requireTenant("expenses.manage");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Nouvelle dépense" back={{ href: "/app/depenses", label: "Dépenses" }} />
      <ExpenseForm currency={ctx.currency} today={todayISO()} />
    </div>
  );
}
