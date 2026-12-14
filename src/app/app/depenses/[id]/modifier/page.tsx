import { requireTenant } from "@/lib/server/session.ts";
import { getExpense } from "@/lib/server/services/expenses.ts";
import { orNotFound } from "@/lib/server/page-utils.ts";
import { todayISO } from "@/lib/domain/dates.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ExpenseForm } from "@/components/forms/expense-form.tsx";

export const metadata = { title: "Modifier la dépense" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("expenses.manage");
  const { id } = await params;
  const e = await orNotFound(getExpense(ctx, id));
  return (
    <div className="max-w-3xl">
      <PageHeader title="Modifier la dépense" back={{ href: "/app/depenses", label: "Dépenses" }} />
      <ExpenseForm
        currency={ctx.currency}
        today={todayISO()}
        expense={{ id: e.id, category: e.category, description: e.description, supplier: e.supplier, amountCents: e.amountCents, date: e.dateIso, paymentMethod: e.paymentMethod, reference: e.reference }}
      />
    </div>
  );
}
