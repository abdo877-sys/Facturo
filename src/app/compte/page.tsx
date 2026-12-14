import Link from "next/link";
import { requireUser } from "@/lib/server/session.ts";
import { changePasswordAction, logoutAction } from "@/app/actions/auth.ts";
import { ActionForm, Field, SubmitButton } from "@/components/forms.tsx";
import { Notice, Panel } from "@/components/ui.tsx";
import { Logo } from "@/components/brand.tsx";

export const metadata = { title: "Mon compte" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireUser();
  const sp = await searchParams;
  const forced = session.user.mustChangePassword;
  return (
    <div className="min-h-screen bg-salt-50">
      <header className="flex items-center justify-between border-b border-salt-200 bg-white px-6 py-4">
        <Logo href={session.user.isPlatformAdmin ? "/admin" : "/app"} />
        <form action={logoutAction}>
          <button className="btn-ghost btn-sm" type="submit">Se déconnecter</button>
        </form>
      </header>
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-2xl font-bold text-port-950">Mon compte</h1>
        <p className="mt-1 text-sm text-port-600">{session.user.name} · {session.user.email}</p>
        {(forced || sp.obligatoire) && (
          <div className="mt-6">
            <Notice tone="amber">Vous utilisez un mot de passe temporaire. Choisissez votre propre mot de passe pour continuer.</Notice>
          </div>
        )}
        <Panel title="Changer de mot de passe" className="mt-6">
          <ActionForm action={changePasswordAction} className="space-y-4" resetOnSuccess>
            <Field name="currentPassword" label={forced ? "Mot de passe temporaire" : "Mot de passe actuel"} type="password" autoComplete="current-password" required />
            <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" required hint="8 caractères minimum." />
            <Field name="confirm" label="Confirmez le nouveau mot de passe" type="password" autoComplete="new-password" required />
            <SubmitButton className="btn-primary">Changer le mot de passe</SubmitButton>
          </ActionForm>
        </Panel>
        {!forced && (
          <p className="mt-6 text-sm">
            <Link href={session.user.isPlatformAdmin && !session.companyId ? "/admin" : "/app"} className="font-semibold text-brand-700">Retour à l'application</Link>
          </p>
        )}
      </main>
    </div>
  );
}
