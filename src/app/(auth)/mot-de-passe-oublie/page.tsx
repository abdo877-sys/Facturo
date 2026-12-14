import Link from "next/link";
import { forgotPasswordAction } from "@/app/actions/auth.ts";
import { ActionForm, Field, SubmitButton } from "@/components/forms.tsx";

export const metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-bold text-port-950">Mot de passe oublié</h1>
      <p className="mt-1 text-sm text-port-600">Indiquez votre adresse : nous vous envoyons un lien valable une heure pour en choisir un nouveau.</p>
      <ActionForm action={forgotPasswordAction} className="mt-6 space-y-4" resetOnSuccess>
        <Field name="email" label="Adresse e-mail" type="email" autoComplete="email" required autoFocus />
        <SubmitButton className="btn-primary w-full" pendingText="Envoi…">Envoyer le lien</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm text-port-600">
        <Link href="/connexion" className="font-semibold text-brand-700">Retour à la connexion</Link>
      </p>
    </>
  );
}
