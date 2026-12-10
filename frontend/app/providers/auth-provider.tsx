"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../services/api";
import {
  clearSession,
  getSession,
  setSession,
  type Session,
  type SessionUser,
} from "../services/session";

type LoginResponse = {
  accessToken: string;
  usuario: SessionUser;
};

type MeResponse = {
  usuario: string;
  rol: SessionUser["rol"];
};

type AuthContextValue = {
  user: SessionUser | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (usuario: string, clave: string) => Promise<SessionUser>;
  logout: () => void;
  refreshMe: () => Promise<SessionUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): Session | null {
  return getSession();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(() => readStoredSession()?.user ?? null);
  const [accessToken, setAccessToken] = useState<string | null>(() => readStoredSession()?.accessToken ?? null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(readStoredSession()?.accessToken));

  const applySession = useCallback((session: Session | null) => {
    if (session) {
      setSession(session);
      setAccessToken(session.accessToken);
      setUser(session.user);
    } else {
      clearSession();
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const logout = useCallback(() => {
    applySession(null);
    router.replace("/login");
  }, [applySession, router]);

  const refreshMe = useCallback(async (): Promise<SessionUser | null> => {
    const current = getSession();
    if (!current?.accessToken) {
      applySession(null);
      return null;
    }
    try {
      const me = await apiFetch<MeResponse>("/api/auth/me", { method: "GET", auth: true });
      const nextUser: SessionUser = { usuario: me.usuario, rol: me.rol };
      applySession({ accessToken: current.accessToken, user: nextUser });
      return nextUser;
    } catch {
      // apiFetch handles 401 redirect/clear for auth requests.
      applySession(null);
      return null;
    }
  }, [applySession]);

  useEffect(() => {
    const current = readStoredSession();
    if (!current?.accessToken) {
      return;
    }

    let active = true;
    void (async () => {
      try {
        const me = await apiFetch<MeResponse>("/api/auth/me", { method: "GET", auth: true });
        if (!active) return;
        const nextUser: SessionUser = { usuario: me.usuario, rol: me.rol };
        applySession({ accessToken: current.accessToken, user: nextUser });
      } catch {
        if (!active) return;
        // On 401 apiFetch already cleared storage and redirected to /login.
        // On transient errors (e.g. network), keep the stored session so the
        // user is not logged out by a temporary connectivity issue.
        const stillHasSession = getSession();
        if (!stillHasSession) {
          setUser(null);
          setAccessToken(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (usuario: string, clave: string): Promise<SessionUser> => {
      const data = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ usuario, clave }),
      });

      const session: Session = {
        accessToken: data.accessToken,
        user: { usuario: data.usuario.usuario, rol: data.usuario.rol },
      };
      applySession(session);
      return session.user;
    },
    [applySession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isLoading,
      isAuthenticated: Boolean(user && accessToken),
      login,
      logout,
      refreshMe,
    }),
    [user, accessToken, isLoading, login, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
