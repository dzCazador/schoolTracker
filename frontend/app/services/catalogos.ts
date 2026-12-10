import { apiFetch } from "./api";

export type Escuela = {
  id: string;
  nombre: string;
  sigla: string;
  activa?: boolean;
};

export type Materia = {
  id: string;
  nombre: string;
  pendienteRevision?: boolean;
};

export type Profesor = {
  id: string;
  apellido: string;
  nombre: string | null;
  pendienteRevision?: boolean;
};

export async function listarEscuelas(): Promise<Escuela[]> {
  return apiFetch<Escuela[]>("/api/escuelas");
}

export async function listarMaterias(q?: string): Promise<Materia[]> {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiFetch<Materia[]>(`/api/materias${suffix}`);
}

export async function listarProfesores(q?: string): Promise<Profesor[]> {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiFetch<Profesor[]>(`/api/profesores${suffix}`);
}
