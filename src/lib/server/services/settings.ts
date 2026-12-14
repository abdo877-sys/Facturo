import { db } from "../db.ts";
import { AppError } from "../errors.ts";
import { requirePermission, requireWritable, type TenantContext } from "../context.ts";
import { audit, toNum } from "../helpers.ts";
import type { SettingsInput } from "../../domain/schemas.ts";
import { sanitizePrefix } from "../../domain/numbering.ts";
import { detectImageType } from "../../pdf/images.ts";

export const MAX_LOGO_BYTES = 300 * 1024;

export async function getCompanySettings(ctx: TenantContext) {
  const c = await db.company.findUniqueOrThrow({ where: { id: ctx.companyId } });
  const { logo, ...rest } = c;
  return { ...rest, hasLogo: Boolean(logo), defaultTaxRate: toNum(c.defaultTaxRate) };
}

export async function updateSettings(ctx: TenantContext, input: SettingsInput) {
  requirePermission(ctx, "settings.manage");
  requireWritable(ctx);
  await db.$transaction(async (tx) => {
    await tx.company.update({
      where: { id: ctx.companyId },
      data: {
        ...input,
        invoicePrefix: sanitizePrefix(input.invoicePrefix, "FAC"),
        quotePrefix: sanitizePrefix(input.quotePrefix, "DEV"),
        country: input.country ?? "Djibouti",
      },
    });
    await audit(tx, ctx, "settings.update", "Company", ctx.companyId);
  });
}

/** Enregistre le logo (PNG ou JPEG, 300 Ko max). Le type est vérifié à partir du contenu, pas de l'extension. */
export async function updateLogo(ctx: TenantContext, bytes: Uint8Array) {
  requirePermission(ctx, "settings.manage");
  requireWritable(ctx);
  if (bytes.length === 0) throw new AppError("VALIDATION", "Aucun fichier reçu.");
  if (bytes.length > MAX_LOGO_BYTES) throw new AppError("VALIDATION", "Le logo ne doit pas dépasser 300 Ko.");
  const type = detectImageType(bytes);
  if (!type) throw new AppError("VALIDATION", "Le logo doit être une image PNG ou JPEG.");
  await db.company.update({
    where: { id: ctx.companyId },
    data: { logo: Buffer.from(bytes), logoMime: type === "png" ? "image/png" : "image/jpeg" },
  });
}

export async function removeLogo(ctx: TenantContext) {
  requirePermission(ctx, "settings.manage");
  requireWritable(ctx);
  await db.company.update({ where: { id: ctx.companyId }, data: { logo: null, logoMime: null } });
}

export async function getLogo(ctx: TenantContext) {
  const c = await db.company.findUniqueOrThrow({ where: { id: ctx.companyId }, select: { logo: true, logoMime: true } });
  return c.logo ? { bytes: c.logo, mime: c.logoMime ?? "image/png" } : null;
}
