"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-salt-50 px-6 text-center">
      <h1 className="text-2xl font-bold text-port-950">Une erreur est survenue</h1>
      <p className="mt-2 max-w-md text-port-700">
        L'opération n'a pas abouti. Réessayez ; si le problème continue, notez ce code pour le support : {error.digest ?? "inconnu"}.
      </p>
      <div className="mt-6 flex gap-3">
        <button className="btn-primary" onClick={() => reset()}>Réessayer</button>
        <a className="btn-secondary" href="/app">Tableau de bord</a>
      </div>
    </main>
  );
}
