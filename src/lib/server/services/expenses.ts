import type { PaymentMethod, Prisma } from "@prisma/client";
import { db } from "../db.ts";
import { notFound } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, fromIso, pageArgs, toCents, toDec, toIso } from "../helpers.ts";
import { isoToDate } from "../../domain/dates.ts";

export type ExpenseData = {
  category: string;
  description: string;
  supplier: string | null;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  reference: string | null;
};

function monthRange(month: string | undefined): Prisma.DateTimeFilter | undefined {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return undefined;
  const start = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { gte: isoToDate(start), lt: isoToDate(next) };
}

export async function listExpenses(ctx: TenantContext, opts: { month?: string; category?: string; page?: number } = {}) {
  requirePermission(ctx, "expenses.view");
  const { skip, take, page, pageSize } = pageArgs(opts.page, 30);
  const range = monthRange(opts.month);
  const where: Prisma.ExpenseWhereInput = {
    companyId: ctx.companyId,
    ...(range ? { date: range } : {}),
    ...(opts.category ? { category: opts.category } : {}),
  };
  const [rows, total, sum, byCategory] = await Promise.all([
    db.expense.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip, take }),
    db.expense.count({ where }),
    db.expense.aggregate({ where, _sum: { amount: true } }),
    db.expense.groupBy({ by: ["category"], where, _sum: { amount: true } }),
  ]);
  return {
    items: rows.map((e) => ({
      id: e.id,
      category: e.category,
      description: e.description,
      supplier: e.supplier,
      amountCents: toCents(e.amount),
      date: toIso(e.date)!,
      paymentMethod: e.paymentMethod,
      reference: e.reference,
    })),
    total,
    page,
    pageSize,
    totalCents: toCents(sum._sum.amount),
    byCategory: byCategory
      .map((g) => ({ category: g.category, amountCents: toCents(g._sum.amount) }))
      .sort((a, b) => b.amountCents - a.amountCents),
  };
}

export async function getExpense(ctx: TenantContext, id: string) {
  requirePermission(ctx, "expenses.view");
  const e = await db.expense.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!e) throw notFound("Dépense");
  return { ...e, amountCents: toCents(e.amount), dateIso: toIso(e.date)! };
}

export async function createExpense(ctx: TenantContext, input: ExpenseData) {
  requirePermission(ctx, "expenses.manage");
  requireWritable(ctx);
  return db.expense.create({
    data: { ...input, amount: toDec(input.amount), date: fromIso(input.date), companyId: ctx.companyId, createdById: ctx.userId },
  });
}

export async function updateExpense(ctx: TenantContext, id: string, input: ExpenseData) {
  requirePermission(ctx, "expenses.manage");
  requireWritable(ctx);
  const res = await db.expense.updateMany({
    where: { id, companyId: ctx.companyId },
    data: { ...input, amount: toDec(input.amount), date: fromIso(input.date) },
  });
  if (res.count === 0) throw notFound("Dépense");
}

export async function deleteExpense(ctx: TenantContext, id: string) {
  requirePermission(ctx, "expenses.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    const res = await tx.expense.deleteMany({ where: { id, companyId: ctx.companyId } });
    if (res.count === 0) throw notFound("Dépense");
    await audit(tx, ctx, "expense.delete", "Expense", id);
  });
}

