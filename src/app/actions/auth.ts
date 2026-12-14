"use server";

import { redirect } from "next/navigation";
import { parse } from "@/lib/domain/validation.ts";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/domain/schemas.ts";
import {
  authenticate,
  changePassword,
  createSession,
  deleteSession,
  requestPasswordReset,
  resetPassword,
  signup,
  switchCompany,
  SESSION_COOKIE,
} from "@/lib/server/services/auth.ts";
import { formToObject, invalid, runAction, type ActionState } from "@/lib/server/action-utils.ts";
import { clearSessionCookie, clientIp, getSession, requireUser, setSessionCookie } from "@/lib/server/session.ts";
import { appUrl, sendMail } from "@/lib/server/mailer.ts";
import { cookies, headers } from "next/headers";

async function openSession(userId: string) {
  const h = await headers();
  const { token, expiresAt } = await createSession(userId, { userAgent: h.get("user-agent"), ip: await clientIp() });
  await setSessionCookie(token, expiresAt);
}

export async function signupAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = parse(signupSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  if (fd.get("cgu") !== "on") return invalid({ cgu: "Vous devez accepter les conditions d'utilisation." });
  const res = await runAction(async () => {
    const { userId } = await signup({ ...parsed.data, email: parsed.data.email.toLowerCase() });
    await openSession(userId);
  });
  if (!res?.ok) return res;
  redirect("/app?bienvenue=1");
}

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = parse(loginSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  let isAdminOnly = false;
  const res = await runAction(async () => {
    const user = await authenticate(parsed.data.email.toLowerCase(), parsed.data.password, await clientIp());
    isAdminOnly = user.isPlatformAdmin;
    await openSession(user.id);
  });
  if (!res?.ok) return res;
  const next = String(fd.get("next") ?? "");
  // Seuls les chemins internes sont acceptés (pas de redirection ouverte).
  if (next.startsWith("/") && !next.startsWith("//")) redirect(next);
  redirect(isAdminOnly ? "/admin" : "/app");
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  await deleteSession(jar.get(SESSION_COOKIE)?.value);
  await clearSessionCookie();
  redirect("/connexion");
}

export async function forgotPasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = parse(forgotPasswordSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  return runAction(async () => {
    const result = await requestPasswordReset(parsed.data.email.toLowerCase());
    if (result) {
      const link = appUrl(`/reinitialiser-mot-de-passe?token=${encodeURIComponent(result.token)}`);
      await sendMail({
        to: parsed.data.email,
        subject: "Réinitialisation de votre mot de passe Facturo",
        text: `Bonjour ${result.name},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\nL'équipe Facturo`,
      });
    }
    // Même réponse que l'adresse existe ou non (évite de révéler les comptes existants).
    return {
      ok: true,
      message: "Si un compte existe avec cette adresse, un e-mail contenant un lien de réinitialisation vient d'être envoyé.",
    };
  });
}

export async function resetPasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = parse(resetPasswordSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  if (parsed.data.password !== parsed.data.confirm)
    return invalid({ confirm: "Les deux mots de passe ne correspondent pas." });
  const res = await runAction(() => resetPassword(parsed.data.token, parsed.data.password));
  if (!res?.ok) return res;
  redirect("/connexion?reinitialise=1");
}

export async function changePasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const session = await requireUser();
  const parsed = parse(changePasswordSchema, formToObject(fd));
  if (!parsed.success) return invalid(parsed.errors);
  if (parsed.data.password !== parsed.data.confirm)
    return invalid({ confirm: "Les deux mots de passe ne correspondent pas." });
  const wasForced = session.user.mustChangePassword;
  const res = await runAction(async () => {
    await changePassword(session.userId, parsed.data.currentPassword, parsed.data.password, session.id);
    return { ok: true, message: "Votre mot de passe a été modifié. Vos autres sessions ont été déconnectées." };
  });
  if (res?.ok && wasForced) redirect(session.user.isPlatformAdmin ? "/admin" : "/app");
  return res;
}

export async function switchCompanyAction(fd: FormData): Promise<void> {
  const session = await getSession();
  if (!session) redirect("/connexion");
  const companyId = String(fd.get("companyId") ?? "");
  await switchCompany(session.id, session.userId, companyId);
  redirect("/app");
}
