export type UserRole = "ADMIN" | "PROFESOR";

export type SessionUser = {
  usuario: string;
  rol: UserRole;
};

export type Session = {
  accessToken: string;
  user: SessionUser;
};

const STORAGE_KEY = "st.session";
const EXPIRED_MESSAGE = "Tu sesión venció";

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      typeof parsed.accessToken === "string" &&
      parsed.accessToken.length > 0 &&
      parsed.user &&
      typeof parsed.user.usuario === "string" &&
      (parsed.user.rol === "ADMIN" || parsed.user.rol === "PROFESOR")
    ) {
      return {
        accessToken: parsed.accessToken,
        user: { usuario: parsed.user.usuario, rol: parsed.user.rol },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setSession(session: Session): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(STORAGE_KEY);
}

export function getExpiredSessionMessage(): string {
  return EXPIRED_MESSAGE;
}
