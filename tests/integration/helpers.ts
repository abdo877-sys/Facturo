import assert from "node:assert/strict";
import { db } from "../../src/lib/server/db.ts";
import { DEFAULT_PLANS } from "../../src/lib/domain/plans.ts";
import { addDays, todayISO } from "../../src/lib/domain/dates.ts";
import { fromIso, toDec } from "../../src/lib/server/helpers.ts";
import { buildTenantContext, signup } from "../../src/lib/server/services/auth.ts";
import { createClient } from "../../src/lib/server/services/clients.ts";
import { createProduct } from "../../src/lib/server/services/products.ts";
import type { TenantContext } from "../../src/lib/server/context.ts";
import type { SubscriptionStatus } from "../../src/lib/domain/plans.ts";
import type { AppErrorCode } from "../../src/lib/server/errors.ts";

export { db };

/** Vide toutes les tables puis recrée les trois formules. */
export async function resetDatabase() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"public"."${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  }
  for (const [i, p] of DEFAULT_PLANS.entries()) {
    await db.plan.create({
      data: {
        code: p.code,
        name: p.name,
        description: p.description,
        priceMonthly: toDec(p.priceMonthlyCents),
        maxUsers: p.maxUsers,
        maxInvoicesPerMonth: p.maxInvoicesPerMonth,
        maxProducts: p.maxProducts,
        stockModule: p.stockModule,
        emailReminders: p.emailReminders,
        sortOrder: i,
      },
    });
  }
}

let counter = 0;

/** Crée une entreprise (inscription réelle) et renvoie le contexte de son propriétaire. */
export async function createCompany(name: string, opts: { plan?: "ESSENTIEL" | "PRO" | "ENTREPRISE"; status?: SubscriptionStatus; periodEnd?: string } = {}) {
  counter++;
  const email = `owner${counter}-${Date.now()}@test.example`;
  const { userId, companyId } = await signup({ companyName: name, name: `Patron ${counter}`, email, password: "MotDePasse123" });
  if (opts.plan || opts.status || opts.periodEnd) {
    const plan = opts.plan ? await db.plan.findUniqueOrThrow({ where: { code: opts.plan } }) : null;
    await db.subscription.update({
      where: { companyId },
      data: {
        ...(plan ? { planId: plan.id } : {}),
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.periodEnd ? { currentPeriodEnd: fromIso(opts.periodEnd) } : {}),
      },
    });
  }
  const ctx = await buildTenantContext(userId, companyId);
  assert.ok(ctx, "contexte entreprise attendu");
  return { ctx: ctx as TenantContext, userId, companyId, email };
}

export async function contextFor(userId: string, companyId: string) {
  const ctx = await buildTenantContext(userId, companyId);
  assert.ok(ctx);
  return ctx as TenantContext;
}

export function sampleClient(ctx: TenantContext, name = "Client test") {
  return createClient(ctx, {
    type: "COMPANY",
    name,
    contactName: null,
    email: "client@test.example",
    phone: null,
    address: null,
    city: "Djibouti",
    taxId: null,
    notes: null,
  });
}

export function sampleProduct(ctx: TenantContext, opts: { stock?: number; price?: number; name?: string } = {}) {
  return createProduct(ctx, {
    type: "PRODUCT",
    name: opts.name ?? "Climatiseur 12 000 BTU",
    sku: null,
    description: null,
    unit: "unité",
    unitPrice: (opts.price ?? 100_000) * 100,
    purchasePrice: 60_000 * 100,
    taxRate: 10,
    trackStock: true,
    lowStockThreshold: 2,
    initialStock: opts.stock ?? 10,
  });
}

export function documentInput(clientId: string, lines: { productId?: string | null; description?: string; quantity: number; unitPrice: number; taxRate?: number }[]) {
  const today = todayISO();
  return {
    clientId,
    issueDate: today,
    secondaryDate: addDays(today, 30),
    notes: null,
    terms: null,
    lines: lines.map((l) => ({
      productId: l.productId ?? null,
      description: l.description ?? "Prestation",
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discountPercent: 0,
      taxRate: l.taxRate ?? 10,
    })),
  };
}

/** Vérifie qu'une promesse échoue avec une AppError du code attendu. */
export async function rejectsWith(promise: Promise<unknown>, code: AppErrorCode) {
  await assert.rejects(promise, (e: unknown) => {
    assert.equal((e as { code?: string }).code, code, `code attendu ${code}, reçu ${(e as Error).message}`);
    return true;
  });
}
