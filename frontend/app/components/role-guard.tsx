"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../providers/auth-provider";
import type { UserRole } from "../services/session";

function ForbiddenScreen() {
  return (
    <main className="p-6">
      <div className="mx-auto max-w-2xl rounded-lg border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-semibold text-red-800">Acceso denegado</h1>
        <p className="mt-2 text-sm text-red-700">No tenés permiso para esta acción</p>
      </div>
    </main>
  );
}

function LoadingScreen({ message = "Cargando..." }: { message?: string }) {
  return (
    <main className="p-6">
      <p className="text-sm text-slate-600" role="status" aria-live="polite">
        {message}
      </p>
    </main>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const next = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [isAuthenticated, isLoading, pathname, router]);

  if (isLoading) return <LoadingScreen message="Validando sesión..." />;
  if (!isAuthenticated) return <LoadingScreen message="Redirigiendo al ingreso..." />;

  return <>{children}</>;
}

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingScreen message="Validando sesión..." />;
  if (!user) return <LoadingScreen message="Redirigiendo al ingreso..." />;
  if (!allowedRoles.includes(user.rol)) return <ForbiddenScreen />;

  return <>{children}</>;
}
