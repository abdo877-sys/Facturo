import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { contextFor, createCompany, db, rejectsWith, resetDatabase, sampleClient } from "./helpers.ts";
import {
  authenticate, changePassword, createSession, deleteSession, requestPasswordReset, resetPassword, resolveSession, signup,
} from "../../src/lib/server/services/auth.ts";
import { addEmployee, removeMember } from "../../src/lib/server/services/employees.ts";
import { listExpenses } from "../../src/lib/server/services/expenses.ts";
import { createInvoice } from "../../src/lib/server/services/documents.ts";
import { adminRecordSubscriptionPayment, adminStats } from "../../src/lib/server/services/billing.ts";
import { addDays, todayISO } from "../../src/lib/domain/dates.ts";
import { documentInput } from "./helpers.ts";

before(resetDatabase);
after(() => db.$disconnect());

test("inscription, connexion, session et limitation des tentatives", async () => {
  await signup({ companyName: "Boutique", name: "Kadra", email: "kadra@test.example", password: "Secret2026" });
  await rejectsWith(signup({ companyName: "X", name: "Y", email: "kadra@test.example", password: "Secret2026" }), "CONFLICT");
  await rejectsWith(signup({ companyName: "X", name: "Y", email: "faible@test.example", password: "motdepasse" }), "VALIDATION");

  const user = await authenticate("kadra@test.example", "Secret2026", null);
  const stored = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(stored.passwordHash.startsWith("scrypt$"), "le mot de passe n'est jamais stocké en clair");

  const { token } = await createSession(user.id);
  const session = await resolveSession(token);
  assert.equal(session?.userId, user.id);
  assert.ok(session?.companyId, "la session est rattachée à l'entreprise");
  const raw = await db.session.findFirstOrThrow({ where: { userId: user.id } });
  assert.notEqual(raw.tokenHash, token, "seul le hachage du jeton est stocké");
  await deleteSession(token);
  assert.equal(await resolveSession(token), null);

  for (let i = 0; i < 5; i++) await rejectsWith(authenticate("kadra@test.example", "mauvais", null), "UNAUTHENTICATED");
  await rejectsWith(authenticate("kadra@test.example", "Secret2026", null), "FORBIDDEN"); // bloqué 15 minutes
});

test("mot de passe oublié : lien à usage unique, sessions fermées", async () => {
  await signup({ companyName: "Atelier", name: "Ali", email: "ali@test.example", password: "Depart2026" });
  assert.equal(await requestPasswordReset("inconnu@test.example"), null);
  const reset = await requestPasswordReset("ali@test.example");
  assert.ok(reset);
  const user = await db.user.findUniqueOrThrow({ where: { email: "ali@test.example" } });
  const { token: sessionToken } = await createSession(user.id);

  await resetPassword(reset.token, "Nouveau2026");
  await rejectsWith(resetPassword(reset.token, "Encore2026"), "VALIDATION");
  assert.equal(await resolveSession(sessionToken), null);
  await authenticate("ali@test.example", "Nouveau2026", null);
  await rejectsWith(changePassword(user.id, "faux", "Autre2026"), "VALIDATION");
  await changePassword(user.id, "Nouveau2026", "Autre2026");
});

test("rôles : un commercial ne voit pas les dépenses, un employé retiré perd l'accès", async () => {
  const owner = await createCompany("Équipe", { plan: "PRO", status: "ACTIVE", periodEnd: addDays(todayISO(), 30) });
  const { temporaryPassword } = await addEmployee(owner.ctx, { name: "Vendeur", email: "vendeur@test.example", role: "SALES", permissions: [] });
  assert.ok(temporaryPassword);
  const seller = await db.user.findUniqueOrThrow({ where: { email: "vendeur@test.example" } });
  assert.equal(seller.mustChangePassword, true);

  const sellerCtx = await contextFor(seller.id, owner.companyId);
  await sampleClient(sellerCtx, "Client du vendeur"); // autorisé
  await rejectsWith(listExpenses(sellerCtx), "FORBIDDEN");
  await rejectsWith(addEmployee(sellerCtx, { name: "Pirate", email: "pirate@test.example", role: "ADMIN", permissions: [] }), "FORBIDDEN");

  const membership = await db.membership.findFirstOrThrow({ where: { userId: seller.id } });
  await removeMember(owner.ctx, membership.id);
  const { buildTenantContext } = await import("../../src/lib/server/services/auth.ts");
  assert.equal(await buildTenantContext(seller.id, owner.companyId), null);
});

test("formules : limites et lecture seule à l'expiration", async () => {
  const small = await createCompany("Freelance", { plan: "ESSENTIEL", status: "ACTIVE", periodEnd: addDays(todayISO(), 30) });
  await rejectsWith(addEmployee(small.ctx, { name: "Aide", email: "aide@test.example", role: "SALES", permissions: [] }), "LIMIT");
  assert.equal(small.ctx.plan.stockModule, false);

  const expired = await createCompany("Expirée", { status: "PAST_DUE", periodEnd: addDays(todayISO(), -30) });
  assert.equal(expired.ctx.access, "readonly");
  await rejectsWith(sampleClient(expired.ctx), "READONLY");

  // Un règlement saisi par l'administrateur réactive l'abonnement
  const admin = await db.user.create({ data: { email: "admin@test.example", name: "Admin", passwordHash: "x", isPlatformAdmin: true } });
  const { currentPeriodEnd } = await adminRecordSubscriptionPayment(admin, {
    companyId: expired.companyId, amount: 15_000_00, months: 1, method: "BANK_TRANSFER", reference: "VIR-1", paidAt: todayISO(),
  });
  assert.equal(currentPeriodEnd, addDays(todayISO(), 30));
  const reactivated = await contextFor(expired.userId, expired.companyId);
  assert.equal(reactivated.access, "full");
  await sampleClient(reactivated);

  // Seul un administrateur plateforme accède aux statistiques globales
  await rejectsWith(adminStats({ id: expired.userId, isPlatformAdmin: false }), "FORBIDDEN");
  void createInvoice; void documentInput;
});
