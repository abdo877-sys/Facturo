import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Facturo — facturation pour les entreprises de Djibouti", template: "%s · Facturo" },
  description:
    "Devis, factures PDF, paiements, dépenses et stock pour les PME, commerçants et prestataires de Djibouti. En francs Djibouti par défaut.",
};

export const viewport: Viewport = { themeColor: "#0f2a3f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={manrope.variable}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
