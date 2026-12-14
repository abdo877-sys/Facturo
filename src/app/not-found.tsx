import Link from "next/link";
import { Mark } from "@/components/brand.tsx";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-salt-50 px-6 text-center">
      <Mark size={40} />
      <h1 className="mt-6 text-2xl font-bold text-port-950">Page introuvable</h1>
      <p className="mt-2 max-w-sm text-port-700">Ce document n'existe pas ou n'appartient pas à votre entreprise.</p>
      <Link href="/app" className="btn-primary mt-6">Retour au tableau de bord</Link>
    </main>
  );
}
