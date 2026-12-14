"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction, switchCompanyAction } from "@/app/actions/auth.ts";
import { Mark } from "./brand.tsx";

export type NavItem = { href: string; label: string; badge?: number };
export type NavGroup = { label: string; items: NavItem[] };

export function AppNav({
  groups,
  companyName,
  userName,
  companies,
  activeCompanyId,
  isPlatformAdmin,
}: {
  groups: NavGroup[];
  companyName: string;
  userName: string;
  companies: { id: string; name: string }[];
  activeCompanyId: string;
  isPlatformAdmin: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`));

  const nav = (
    <nav aria-label="Navigation principale" className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <Mark />
        <span className="text-lg font-extrabold tracking-tight text-white">Facturo</span>
      </div>

      <div className="mx-3 mb-4 rounded-lg bg-port-800/70 px-3 py-2.5">
        <p className="truncate text-sm font-semibold text-white">{companyName}</p>
        {companies.length > 1 && (
          <form action={switchCompanyAction} className="mt-2">
            <label className="sr-only" htmlFor="company-switch">
              Changer d'entreprise
            </label>
            <select
              id="company-switch"
              name="companyId"
              defaultValue={activeCompanyId}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="w-full rounded-md border-0 bg-port-950 px-2 py-1 text-xs text-salt-100"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </form>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-2 pb-1.5 text-xs font-medium text-port-600">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(it.href) ? "page" : undefined}
                    className={
                      "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors " +
                      (isActive(it.href) ? "bg-white text-port-950" : "text-salt-200 hover:bg-port-800 hover:text-white")
                    }
                  >
                    {it.label}
                    {it.badge ? (
                      <span className="num rounded-full bg-coral-500 px-1.5 py-px text-[11px] font-bold text-white">{it.badge > 99 ? "99+" : it.badge}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {isPlatformAdmin && (
          <Link href="/admin" className="block rounded-md px-2.5 py-2 text-sm font-medium text-amber-100 hover:bg-port-800">
            Administration de la plateforme
          </Link>
        )}
      </div>

      <div className="border-t border-port-800 px-5 py-4">
        <p className="truncate text-sm font-semibold text-white">{userName}</p>
        <div className="mt-1 flex items-center gap-3 text-xs">
          <Link href="/compte" className="text-salt-300 hover:text-white">
            Mon compte
          </Link>
          <form action={logoutAction}>
            <button className="text-salt-300 hover:text-white" type="submit">
              Se déconnecter
            </button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between bg-port-900 px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <Mark />
          <span className="font-extrabold text-white">Facturo</span>
        </div>
        <button type="button" className="rounded-md px-3 py-1.5 text-sm font-semibold text-white ring-1 ring-port-700" onClick={() => setOpen(true)} aria-expanded={open}>
          Menu
        </button>
      </div>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 bg-port-900 lg:block">{nav}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-port-950/60" aria-label="Fermer le menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-port-900">{nav}</aside>
        </div>
      )}
    </>
  );
}
