import Link from "next/link";
import { signupAction } from "@/app/actions/auth.ts";
import { ActionForm, CheckboxField, Field, SubmitButton } from "@/components/forms.tsx";

export const metadata = { title: "Créer un compte" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-2xl font-bold text-port-950">Créer votre espace</h1>
      <p className="mt-1 text-sm text-port-600">14 jours d'essai sur la formule Pro, sans carte bancaire.</p>
      <ActionForm action={signupAction} className="mt-6 space-y-4">
        <Field name="companyName" label="Nom de votre entreprise" required autoFocus placeholder="Ex. Boutique Al-Amin" />
        <Field name="name" label="Votre nom" autoComplete="name" required />
        <Field name="email" label="Adresse e-mail" type="email" autoComplete="email" required />
        <Field name="password" label="Mot de passe" type="password" autoComplete="new-password" required hint="8 caractères minimum." />
        <CheckboxField name="cgu" label="J'accepte les conditions d'utilisation de Facturo." />
        <SubmitButton className="btn-primary w-full" pendingText="Création…">Créer mon compte</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm text-port-600">
        Déjà inscrit ? <Link href="/connexion" className="font-semibold text-brand-700">Se connecter</Link>
      </p>
    </>
  );
}
