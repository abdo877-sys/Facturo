import Link from "next/link";
import { resetPasswordAction } from "@/app/actions/auth.ts";
import { ActionForm, Field, SubmitButton } from "@/components/forms.tsx";
import { Notice } from "@/components/ui.tsx";

export const metadata = { title: "Nouveau mot de passe" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-bold text-port-950">Nouveau mot de passe</h1>
      {!token ? (
        <div className="mt-6">
          <Notice tone="amber">Ce lien est incomplet. Demandez un nouveau lien de réinitialisation.</Notice>
          <Link href="/mot-de-passe-oublie" className="btn-primary mt-4 w-full">Demander un lien</Link>
        </div>
      ) : (
        <ActionForm action={resetPasswordAction} className="mt-6 space-y-4">
          <input type="hidden" name="token" value={token} />
          <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" required hint="8 caractères minimum." autoFocus />
          <Field name="confirm" label="Confirmez le mot de passe" type="password" autoComplete="new-password" required />
          <SubmitButton className="btn-primary w-full">Enregistrer le mot de passe</SubmitButton>
        </ActionForm>
      )}
    </>
  );
}
