import type { Prisma } from "@prisma/client";
import { decimalToCents, centsToDecimalString, type Cents } from "../domain/money.ts";
import { dateToISO, isoToDate } from "../domain/dates.ts";
import type { TenantContext } from "./context.ts";

export type Tx = Prisma.TransactionClient;

export const toCents = (d: { toString(): string } | null | undefined): Cents => decimalToCents(d ?? "0");
export const toDec = (cents: Cents): string => centsToDecimalString(cents);
export const toNum = (d: { toString(): string } | null | undefined): number => (d ? Number(d.toString()) : 0);
export const toIso = (d: Date | null | undefined): string | null => (d ? dateToISO(d) : null);
export const fromIso = (iso: string): Date => isoToDate(iso);
export const fromIsoOrNull = (iso: string | null): Date | null => (iso ? isoToDate(iso) : null);

/** Numéro suivant d'une séquence (atomique, sans doublon même en cas d'accès concurrents). */
export async function nextSequence(tx: Tx, companyId: string, kind: string, year: number): Promise<number> {
  const rows = await tx.$queryRaw<{ lastValue: number }[]>`
    INSERT INTO "DocumentSequence" ("companyId", "kind", "year", "lastValue")
    VALUES (${companyId}, ${kind}, ${year}, 1)
    ON CONFLICT ("companyId", "kind", "year")
    DO UPDATE SET "lastValue" = "DocumentSequence"."lastValue" + 1
    RETURNING "lastValue"`;
  return Number(rows[0].lastValue);
}

/** Journal d'audit des actions sensibles. */
export async function audit(
  tx: Tx,
  ctx: Pick<TenantContext, "companyId" | "userId"> | { companyId: string | null; userId: string | null },
  action: string,
  entity?: string,
  entityId?: string,
  details?: string,
): Promise<void> {
  await tx.auditLog.create({
    data: { companyId: ctx.companyId, userId: ctx.userId, action, entity, entityId, details },
  });
}

/** Pagination simple et bornée. */
export function pageArgs(page: number | undefined, pageSize = 25) {
  const p = Number.isFinite(page) && page && page > 0 ? Math.floor(page) : 1;
  return { skip: (p - 1) * pageSize, take: pageSize, page: p, pageSize };
}

export function startOfMonthUTC(todayIso: string): Date {
  return isoToDate(`${todayIso.slice(0, 7)}-01`);
}
