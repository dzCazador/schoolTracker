"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import AppearanceDropdown from "../appearance-dropdown";
import { KeepAlive } from "../components/keep-alive";
import { RequireAuth } from "../components/role-guard";
import { useAuth } from "../providers/auth-provider";
import type { UserRole } from "../services/session";

type MenuItem = {
  href: string;
  label: string;
  roles: UserRole[];
};

const MENU_ITEMS: MenuItem[] = [
  { href: "/buscar", label: "Buscar", roles: ["ADMIN", "PROFESOR"] },
  { href: "/cargar", label: "Cargar documento", roles: ["ADMIN", "PROFESOR"] },
  { href: "/admin/revision", label: "Revisión", roles: ["ADMIN"] },
  { href: "/admin/catalogos", label: "Catálogos", roles: ["ADMIN"] },
  { href: "/admin/usuarios", label: "Usuarios", roles: ["ADMIN"] },
  { href: "/admin/auditoria", label: "Auditoría", roles: ["ADMIN"] },
  { href: "/ayuda", label: "Ayuda", roles: ["ADMIN", "PROFESOR"] },
];

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const visibleItems = MENU_ITEMS.filter((item) => (user ? item.roles.includes(user.rol) : false));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <KeepAlive />
      <aside className="border-b border-slate-200 bg-white md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="border-b border-slate-200 px-4 py-4">
          <p className="text-sm font-semibold text-slate-900">Biblioteca de fotocopias</p>
          {user ? (
            <p className="mt-1 text-xs text-slate-600">
              {user.usuario} ({user.rol.toLowerCase()})
            </p>
          ) : null}
        </div>

        <nav aria-label="Menú principal" className="p-2">
          <ul className="space-y-1">
            {visibleItems.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={[
                      "block rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400",
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                    ].join(" ")}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-slate-200 p-4">
          <AppearanceDropdown />
          <button
            type="button"
            onClick={logout}
            className="mt-2 inline-flex w-full items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
