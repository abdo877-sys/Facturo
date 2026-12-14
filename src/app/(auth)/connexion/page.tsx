import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/session.ts";
import { loginAction } from "@/app/actions/auth.ts";
import { ActionForm, Field, SubmitButton } from "@/components/forms.tsx";
import { Notice } from "@/components/ui.tsx";

export const metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (session && !sp.erreur) redirect(session.user.isPlatformAdmin && !session.companyId ? "/admin" : "/app");
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "";

  return (
    <>
      <h1 className="text-2xl font-bold text-port-950">Connexion</h1>
      <p className="mt-1 text-sm text-port-600">
        Pas encore de compte ? <Link href="/inscription" className="font-semibold text-brand-700">Essayer Facturo 14 jours</Link>
      </p>
      <div className="mt-6 space-y-4">
        {sp.reinitialise && <Notice tone="green">Mot de passe modifié. Connectez-vous avec le nouveau.</Notice>}
        {sp.erreur === "aucune-entreprise" && (
          <Notice tone="amber">Votre compte n'est rattaché à aucune entreprise active. Demandez à votre employeur de vous réactiver.</Notice>
        )}
        <ActionForm action={loginAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <Field name="email" label="Adresse e-mail" type="email" autoComplete="email" required autoFocus />
          <Field name="password" label="Mot de passe" type="password" autoComplete="current-password" required />
          <div className="flex justify-end">
            <Link href="/mot-de-passe-oublie" className="text-sm font-semibold text-brand-700">Mot de passe oublié ?</Link>
          </div>
          <SubmitButton className="btn-primary w-full" pendingText="Connexion…">Se connecter</SubmitButton>
        </ActionForm>
      </div>
    </>
  );
}
