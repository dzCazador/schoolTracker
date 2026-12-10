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

export async function crearMateria(nombre: string): Promise<Materia> {
  return apiFetch<Materia>("/api/materias", {
    method: "POST",
    body: JSON.stringify({ nombre }),
  });
}

export async function actualizarMateria(id: string, nombre: string): Promise<Materia> {
  return apiFetch<Materia>(`/api/materias/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ nombre }),
  });
}

export async function fusionarMateria(id: string, destinoId: string): Promise<void> {
  await apiFetch<unknown>(`/api/materias/${encodeURIComponent(id)}/fusionar`, {
    method: "POST",
    body: JSON.stringify({ destinoId }),
  });
}

export async function crearProfesor(input: { apellido: string; nombre?: string }): Promise<Profesor> {
  return apiFetch<Profesor>("/api/profesores", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function actualizarProfesor(
  id: string,
  input: { apellido: string; nombre?: string },
): Promise<Profesor> {
  return apiFetch<Profesor>(`/api/profesores/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function fusionarProfesor(id: string, destinoId: string): Promise<void> {
  await apiFetch<unknown>(`/api/profesores/${encodeURIComponent(id)}/fusionar`, {
    method: "POST",
    body: JSON.stringify({ destinoId }),
  });
}
