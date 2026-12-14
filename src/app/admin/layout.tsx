import Link from "next/link";
import { requirePlatformAdminSession } from "@/lib/server/session.ts";
import { logoutAction } from "@/app/actions/auth.ts";
import { Logo } from "@/components/brand.tsx";

export const metadata = { title: { default: "Administration", template: "%s · Administration Facturo" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requirePlatformAdminSession();
  return (
    <div className="min-h-screen bg-salt-50">
      <header className="bg-port-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-6">
            <Logo light href="/admin" />
            <nav className="flex gap-1 text-sm">
              <Link href="/admin" className="rounded-md px-3 py-1.5 font-semibold text-salt-100 hover:bg-white/10">Entreprises</Link>
              <Link href="/admin/formules" className="rounded-md px-3 py-1.5 font-semibold text-salt-100 hover:bg-white/10">Formules</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {session.companyId && <Link href="/app" className="text-salt-300 hover:text-white">Mon entreprise</Link>}
            <Link href="/compte" className="text-salt-300 hover:text-white">{session.user.name}</Link>
            <form action={logoutAction}>
              <button type="submit" className="rounded-md px-3 py-1.5 font-semibold text-salt-100 hover:bg-white/10">Se déconnecter</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
