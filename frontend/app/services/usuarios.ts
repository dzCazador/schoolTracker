import { apiFetch } from "./api";

export type RolUsuario = "ADMIN" | "PROFESOR";

export type Usuario = {
  id: string;
  usuario: string;
  rol: RolUsuario;
  activo: boolean;
  ultimoLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CrearUsuarioInput = {
  usuario: string;
  clave: string;
  rol: RolUsuario;
  activo?: boolean;
};

export type ActualizarUsuarioInput = {
  rol?: RolUsuario;
  activo?: boolean;
};

export type CambiarClaveInput = {
  clave: string;
};

export async function listarUsuarios(): Promise<Usuario[]> {
  return apiFetch<Usuario[]>("/api/usuarios");
}

export async function crearUsuario(input: CrearUsuarioInput): Promise<Usuario> {
  return apiFetch<Usuario>("/api/usuarios", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function actualizarUsuario(id: string, input: ActualizarUsuarioInput): Promise<Usuario> {
  return apiFetch<Usuario>(`/api/usuarios/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function cambiarClaveUsuario(id: string, input: CambiarClaveInput): Promise<Usuario> {
  return apiFetch<Usuario>(`/api/usuarios/${encodeURIComponent(id)}/clave`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
