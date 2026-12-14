import Link from "next/link";
import { listPlans } from "@/lib/server/services/billing.ts";
import { DEFAULT_PLANS } from "@/lib/domain/plans.ts";
import { formatMoney } from "@/lib/domain/money.ts";
import { Logo } from "@/components/brand.tsx";

export const dynamic = "force-dynamic";

type PlanCard = {
  code: string;
  name: string;
  description: string | null;
  priceMonthlyCents: number;
  maxUsers: number | null;
  maxInvoicesPerMonth: number | null;
  maxProducts: number | null;
  stockModule: boolean;
  emailReminders: boolean;
};

async function plansForPricing(): Promise<PlanCard[]> {
  try {
    const plans = await listPlans();
    if (plans.length) return plans;
  } catch {
    // Base indisponible : on affiche les tarifs par défaut plutôt qu'une page en erreur.
  }
  return DEFAULT_PLANS;
}

const MODULES = [
  { title: "Devis puis facture en un clic", text: "Le devis accepté devient une facture numérotée FAC-2026-0001, sans ressaisie." },
  { title: "PDF prêts à envoyer", text: "Votre logo, vos couleurs, votre NIF et vos coordonnées D-Money ou bancaires sur chaque document." },
  { title: "Ce qui reste à encaisser", text: "Paiements partiels, factures en retard et relances par e-mail avec la facture jointe." },
  { title: "Dépenses et bénéfice", text: "Loyer, achats, salaires : le tableau de bord calcule votre bénéfice mois par mois." },
  { title: "Stock suivi à chaque vente", text: "La facture émise sort la marchandise du stock. Alerte quand un article passe sous son seuil." },
  { title: "Une équipe, des droits précis", text: "Le comptable voit les chiffres, le commercial ses devis, le magasinier son stock." },
];

export default async function LandingPage() {
  const plans = await plansForPricing();
  return (
    <div className="bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <a href="#tarifs" className="btn-ghost hidden sm:inline-flex">Tarifs</a>
          <Link href="/connexion" className="btn-ghost">Connexion</Link>
          <Link href="/inscription" className="btn-primary">Essai gratuit</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:pt-16">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-port-950 sm:text-5xl">
            Facturez, encaissez et suivez votre activité, en francs Djibouti.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-port-700">
            Facturo réunit devis, factures PDF, paiements, dépenses et stock pour les commerçants, PME, freelances et prestataires de Djibouti.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/inscription" className="btn-primary px-6 py-3 text-base">Commencer l'essai de 14 jours</Link>
            <Link href="/connexion" className="btn-secondary px-6 py-3 text-base">J'ai déjà un compte</Link>
          </div>
          <p className="mt-4 text-sm text-port-600">Sans carte bancaire. Devise DJF par défaut, USD, EUR, ETB et d'autres au choix.</p>
        </div>

        <div className="relative">
          <div className="absolute -inset-6 rounded-[2rem] bg-salt-50" aria-hidden />
          <div className="paper relative mx-auto max-w-md px-8 pb-9 pt-10 shadow-paper" role="img" aria-label="Exemple de facture Facturo">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-bold text-port-950">Horn Clim Services</p>
                <p className="text-xs leading-relaxed text-port-600">Plateau du Serpent, Djibouti<br />NIF 0012345678</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-brand-600">FACTURE</p>
                <p className="num text-xs text-port-600">FAC-2026-0087</p>
              </div>
            </div>
            <div className="mt-6 rounded-md bg-salt-50 px-3 py-2 text-xs">
              <p className="text-port-600">Facturé à</p>
              <p className="font-semibold text-port-900">Hôtel Ambouli</p>
            </div>
            <table className="num mt-5 w-full text-xs">
              <thead>
                <tr className="text-left text-port-600"><th className="pb-2 font-medium">Désignation</th><th className="pb-2 text-right font-medium">Qté</th><th className="pb-2 text-right font-medium">Total</th></tr>
              </thead>
              <tbody className="text-port-900">
                <tr className="border-t border-salt-100"><td className="py-2">Entretien climatiseur split</td><td className="text-right">6</td><td className="text-right">54 000</td></tr>
                <tr className="border-t border-salt-100"><td className="py-2">Recharge gaz R410A</td><td className="text-right">2</td><td className="text-right">30 000</td></tr>
                <tr className="border-t border-salt-100"><td className="py-2">Déplacement</td><td className="text-right">1</td><td className="text-right">5 000</td></tr>
              </tbody>
            </table>
            <div className="num mt-4 space-y-1 text-xs">
              <div className="flex justify-between text-port-700"><span>Total HT</span><span>89 000 DJF</span></div>
              <div className="flex justify-between text-port-700"><span>TVA 10 %</span><span>8 900 DJF</span></div>
              <div className="flex justify-between rounded-md bg-brand-500 px-3 py-2 text-sm font-bold text-white"><span>Total TTC</span><span>97 900 DJF</span></div>
              <div className="flex justify-between pt-1 font-semibold text-lagoon-600"><span>Déjà payé</span><span>50 000 DJF</span></div>
              <div className="flex justify-between font-bold text-port-950"><span>Reste à payer</span><span>47 900 DJF</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-salt-200 bg-salt-50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="max-w-2xl text-3xl font-bold tracking-tight text-port-950">Tout ce qu'il faut pour tenir votre gestion au quotidien</h2>
          <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <div key={m.title} className="border-l-2 border-brand-500 pl-4">
                <dt className="font-bold text-port-950">{m.title}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-port-700">{m.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="tarifs" className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-3xl font-bold tracking-tight text-port-950">Tarifs</h2>
        <p className="mt-2 text-port-700">Prix mensuels hors taxes. Règlement par virement, mobile money ou espèces auprès de notre équipe.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {plans.map((p) => {
            const featured = p.code === "PRO";
            return (
              <div key={p.code} className={`flex flex-col rounded-2xl border p-6 ${featured ? "border-port-950 bg-port-950 text-white" : "border-salt-200 bg-white"}`}>
                <p className={`text-lg font-bold ${featured ? "text-white" : "text-port-950"}`}>{p.name}</p>
                {p.description && <p className={`mt-1 text-sm ${featured ? "text-salt-300" : "text-port-600"}`}>{p.description}</p>}
                <p className="num mt-5 text-3xl font-extrabold">
                  {formatMoney(p.priceMonthlyCents, "DJF")}
                  <span className={`text-sm font-medium ${featured ? "text-salt-300" : "text-port-600"}`}> / mois</span>
                </p>
                <ul className={`mt-5 flex-1 space-y-2 text-sm ${featured ? "text-salt-100" : "text-port-800"}`}>
                  <li>{p.maxUsers == null ? "Utilisateurs illimités" : p.maxUsers === 1 ? "1 utilisateur" : `Jusqu'à ${p.maxUsers} utilisateurs`}</li>
                  <li>{p.maxInvoicesPerMonth == null ? "Factures illimitées" : `${p.maxInvoicesPerMonth} factures par mois`}</li>
                  <li>{p.maxProducts == null ? "Produits illimités" : `${p.maxProducts} produits et services`}</li>
                  <li>{p.stockModule ? "Gestion des stocks" : "Sans gestion des stocks"}</li>
                  <li>{p.emailReminders ? "Relances clients par e-mail" : "Sans relances par e-mail"}</li>
                </ul>
                <Link href="/inscription" className={`mt-6 ${featured ? "btn bg-white text-port-950 hover:bg-salt-100" : "btn-secondary"}`}>
                  Essayer gratuitement
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-port-600">L'essai de 14 jours donne accès à la formule Pro. À la fin de l'essai, vous choisissez votre formule.</p>
      </section>

      <footer className="border-t border-salt-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-port-600">
          <Logo />
          <p>© {new Date().getFullYear()} Facturo. Gestion commerciale pour les entreprises de Djibouti.</p>
        </div>
      </footer>
    </div>
  );
}
