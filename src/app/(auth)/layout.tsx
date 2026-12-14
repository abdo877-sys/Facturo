import { Logo } from "@/components/brand.tsx";

/** Mise en page des écrans de connexion : formulaire à gauche, une facture sur fond « port » à droite. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-xs text-port-600">© {new Date().getFullYear()} Facturo · Conçu pour les entreprises de Djibouti</p>
      </main>
      <aside className="relative hidden overflow-hidden bg-port-950 lg:block" aria-hidden>
        <div className="absolute inset-x-12 top-24">
          <div className="paper mx-auto max-w-sm rotate-[-2deg] px-7 pb-8 pt-9 text-port-900 shadow-paper">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-bold">Boutique Al-Amin</p>
                <p className="text-xs text-port-600">Rue de Paris, Djibouti</p>
              </div>
              <p className="text-right text-xs font-bold text-brand-600">FACTURE<br /><span className="font-semibold text-port-600">FAC-2026-0142</span></p>
            </div>
            <div className="mt-6 space-y-2 text-xs">
              {[
                ["Riz basmati, sac 25 kg", "4", "36 000"],
                ["Huile végétale 20 L", "2", "19 000"],
                ["Livraison Balbala", "1", "2 000"],
              ].map(([d, q, t]) => (
                <div key={d} className="num flex justify-between border-b border-salt-100 pb-2">
                  <span>{d} <span className="text-port-600">× {q}</span></span>
                  <span>{t}</span>
                </div>
              ))}
            </div>
            <div className="num mt-4 flex justify-between rounded-md bg-brand-500 px-3 py-2 text-sm font-bold text-white">
              <span>Total TTC</span><span>57 000 DJF</span>
            </div>
            <p className="mt-3 text-xs font-semibold text-lagoon-600">Payée par D-Money le 12 décembre</p>
          </div>
        </div>
        <div className="absolute inset-x-12 bottom-14 text-salt-100">
          <p className="max-w-sm text-2xl font-bold leading-snug text-white">Vos devis, factures et encaissements au même endroit, en francs Djibouti.</p>
          <p className="mt-3 max-w-sm text-sm text-salt-300">Suivez ce qui reste à encaisser, relancez vos clients et gardez votre stock à jour.</p>
        </div>
      </aside>
    </div>
  );
}
