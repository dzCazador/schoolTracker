"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { RoleGuard } from "../../../components/role-guard";
import { ApiError } from "../../../services/api";
import {
  actualizarMateria,
  actualizarProfesor,
  crearMateria,
  crearProfesor,
  fusionarMateria,
  fusionarProfesor,
  listarEscuelas,
  listarMaterias,
  listarProfesores,
  type Escuela,
  type Materia,
  type Profesor,
} from "../../../services/catalogos";

type Tab = "escuelas" | "materias" | "profesores";

const TABS: { id: Tab; label: string }[] = [
  { id: "escuelas", label: "Escuelas" },
  { id: "materias", label: "Materias" },
  { id: "profesores", label: "Profesores" },
];

function formatProfesor(apellido: string, nombre: string | null): string {
  const a = apellido.trim();
  const n = nombre?.trim();
  return n ? `${a}, ${n}` : a;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
      {children}
    </span>
  );
}

function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Catálogos">
      {TABS.map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={[
              "rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-400",
              selected ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-label="Cargando" role="status">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

function CatalogosContent() {
  const [tab, setTab] = useState<Tab>("escuelas");

  const [escuelas, setEscuelas] = useState<Escuela[]>([]);
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [profesores, setProfesores] = useState<Profesor[]>([]);
  const [allMaterias, setAllMaterias] = useState<Materia[]>([]);
  const [allProfesores, setAllProfesores] = useState<Profesor[]>([]);

  const [loadingEscuelas, setLoadingEscuelas] = useState(true);
  const [loadingMaterias, setLoadingMaterias] = useState(true);
  const [loadingProfesores, setLoadingProfesores] = useState(true);

  const [errorEscuelas, setErrorEscuelas] = useState<string | null>(null);
  const [errorMaterias, setErrorMaterias] = useState<string | null>(null);
  const [errorProfesores, setErrorProfesores] = useState<string | null>(null);

  const [materiaQuery, setMateriaQuery] = useState("");
  const [profesorQuery, setProfesorQuery] = useState("");

  const [selectedMateriaId, setSelectedMateriaId] = useState<string | null>(null);
  const [selectedProfesorId, setSelectedProfesorId] = useState<string | null>(null);

  const [newMateriaName, setNewMateriaName] = useState("");
  const [editMateriaName, setEditMateriaName] = useState("");
  const [mergeMateriaTarget, setMergeMateriaTarget] = useState("");

  const [newProfesorApellido, setNewProfesorApellido] = useState("");
  const [newProfesorNombre, setNewProfesorNombre] = useState("");
  const [editProfesorApellido, setEditProfesorApellido] = useState("");
  const [editProfesorNombre, setEditProfesorNombre] = useState("");
  const [mergeProfesorTarget, setMergeProfesorTarget] = useState("");

  const [busyMateria, setBusyMateria] = useState(false);
  const [busyProfesor, setBusyProfesor] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const [confirmMergeMateriaOpen, setConfirmMergeMateriaOpen] = useState(false);
  const [confirmMergeProfesorOpen, setConfirmMergeProfesorOpen] = useState(false);

  const loadEscuelas = useCallback(async () => {
    setLoadingEscuelas(true);
    setErrorEscuelas(null);
    try {
      setEscuelas(await listarEscuelas());
    } catch (e) {
      setErrorEscuelas(errorMessage(e, "No se pudieron cargar las escuelas."));
    } finally {
      setLoadingEscuelas(false);
    }
  }, []);

  const loadMaterias = useCallback(async (q?: string) => {
    setLoadingMaterias(true);
    setErrorMaterias(null);
    try {
      const [items, all] = await Promise.all([listarMaterias(q), listarMaterias()]);
      setMaterias(items);
      setAllMaterias(all);
      setSelectedMateriaId((prev) => {
        const next = prev && items.some((m) => m.id === prev) ? prev : null;
        const found = next ? items.find((m) => m.id === next) : null;
        setEditMateriaName(found?.nombre ?? "");
        setMergeMateriaTarget("");
        return next;
      });
    } catch (e) {
      setErrorMaterias(errorMessage(e, "No se pudieron cargar las materias."));
    } finally {
      setLoadingMaterias(false);
    }
  }, []);

  const loadProfesores = useCallback(async (q?: string) => {
    setLoadingProfesores(true);
    setErrorProfesores(null);
    try {
      const [items, all] = await Promise.all([listarProfesores(q), listarProfesores()]);
      setProfesores(items);
      setAllProfesores(all);
      setSelectedProfesorId((prev) => {
        const next = prev && items.some((p) => p.id === prev) ? prev : null;
        const found = next ? items.find((p) => p.id === next) : null;
        setEditProfesorApellido(found?.apellido ?? "");
        setEditProfesorNombre(found?.nombre ?? "");
        setMergeProfesorTarget("");
        return next;
      });
    } catch (e) {
      setErrorProfesores(errorMessage(e, "No se pudieron cargar los profesores."));
    } finally {
      setLoadingProfesores(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEscuelas();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEscuelas]);

  useEffect(() => {
    const handle = window.setTimeout(() => void loadMaterias(materiaQuery), 250);
    return () => window.clearTimeout(handle);
  }, [materiaQuery, loadMaterias]);

  useEffect(() => {
    const handle = window.setTimeout(() => void loadProfesores(profesorQuery), 250);
    return () => window.clearTimeout(handle);
  }, [profesorQuery, loadProfesores]);

  const selectedMateria = useMemo(() => materias.find((m) => m.id === selectedMateriaId) ?? null, [materias, selectedMateriaId]);
  const selectedProfesor = useMemo(() => profesores.find((p) => p.id === selectedProfesorId) ?? null, [profesores, selectedProfesorId]);

  const selectMateria = (materia: Materia) => {
    setSelectedMateriaId(materia.id);
    setEditMateriaName(materia.nombre);
    setMergeMateriaTarget("");
    setInlineError(null);
  };

  const selectProfesor = (profesor: Profesor) => {
    setSelectedProfesorId(profesor.id);
    setEditProfesorApellido(profesor.apellido);
    setEditProfesorNombre(profesor.nombre ?? "");
    setMergeProfesorTarget("");
    setInlineError(null);
  };

  const handleCreateMateria = async () => {
    const nombre = newMateriaName.trim();
    if (!nombre) { setInlineError("Ingresá un nombre para la materia."); return; }
    setBusyMateria(true);
    setInlineError(null);
    try {
      await crearMateria(nombre);
      toast.success("Materia creada");
      setNewMateriaName("");
      await loadMaterias(materiaQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo crear la materia.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyMateria(false);
    }
  };

  const handleSaveMateria = async () => {
    if (!selectedMateria) return;
    const nombre = editMateriaName.trim();
    if (!nombre) { setInlineError("Ingresá un nombre para la materia."); return; }
    setBusyMateria(true);
    setInlineError(null);
    try {
      await actualizarMateria(selectedMateria.id, nombre);
      toast.success("Materia actualizada");
      await loadMaterias(materiaQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo actualizar la materia.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyMateria(false);
    }
  };

  const handleMergeMateria = async () => {
    if (!selectedMateria || !mergeMateriaTarget) return;
    setBusyMateria(true);
    setInlineError(null);
    try {
      await fusionarMateria(selectedMateria.id, mergeMateriaTarget);
      toast.success("Materia fusionada");
      setConfirmMergeMateriaOpen(false);
      setSelectedMateriaId(null);
      await loadMaterias(materiaQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo fusionar la materia.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyMateria(false);
    }
  };

  const handleCreateProfesor = async () => {
    const apellido = newProfesorApellido.trim();
    if (!apellido) { setInlineError("Ingresá el apellido del profesor."); return; }
    setBusyProfesor(true);
    setInlineError(null);
    try {
      await crearProfesor({ apellido, nombre: newProfesorNombre.trim() || undefined });
      toast.success("Profesor creado");
      setNewProfesorApellido("");
      setNewProfesorNombre("");
      await loadProfesores(profesorQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo crear el profesor.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyProfesor(false);
    }
  };

  const handleSaveProfesor = async () => {
    if (!selectedProfesor) return;
    const apellido = editProfesorApellido.trim();
    if (!apellido) { setInlineError("Ingresá el apellido del profesor."); return; }
    setBusyProfesor(true);
    setInlineError(null);
    try {
      await actualizarProfesor(selectedProfesor.id, { apellido, nombre: editProfesorNombre.trim() || undefined });
      toast.success("Profesor actualizado");
      await loadProfesores(profesorQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo actualizar el profesor.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyProfesor(false);
    }
  };

  const handleMergeProfesor = async () => {
    if (!selectedProfesor || !mergeProfesorTarget) return;
    setBusyProfesor(true);
    setInlineError(null);
    try {
      await fusionarProfesor(selectedProfesor.id, mergeProfesorTarget);
      toast.success("Profesor fusionado");
      setConfirmMergeProfesorOpen(false);
      setSelectedProfesorId(null);
      await loadProfesores(profesorQuery);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo fusionar el profesor.");
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setBusyProfesor(false);
    }
  };

  const mergeMateriaTargetName = allMaterias.find((m) => m.id === mergeMateriaTarget)?.nombre ?? "";
  const mergeProfesorTargetObj = allProfesores.find((p) => p.id === mergeProfesorTarget);
  const mergeProfesorTargetName = mergeProfesorTargetObj ? formatProfesor(mergeProfesorTargetObj.apellido, mergeProfesorTargetObj.nombre) : "";

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900">Catálogos</h1>
          <p className="mt-1 text-sm text-slate-600">Administrá escuelas, materias y profesores.</p>
        </header>

        <TabBar active={tab} onChange={(next) => { setTab(next); setInlineError(null); }} />

        {inlineError ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
            {inlineError}
          </div>
        ) : null}

        {tab === "escuelas" ? (
          <section id="panel-escuelas" role="tabpanel" aria-labelledby="tab-escuelas" className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              Las escuelas se administran por seed/importación en esta versión.
            </div>
            {errorEscuelas ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
                <p className="text-sm font-medium text-red-800">No se pudieron cargar las escuelas.</p>
                <p className="mt-1 text-sm text-red-700">{errorEscuelas}</p>
                <button type="button" onClick={() => void loadEscuelas()} className="mt-3 inline-flex rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400">Reintentar</button>
              </div>
            ) : null}
            {loadingEscuelas ? <Skeleton /> : null}
            {!loadingEscuelas && !errorEscuelas ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-200">
                  <caption className="sr-only">Escuelas</caption>
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Nombre</th>
                      <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Sigla</th>
                      <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {escuelas.map((e) => (
                      <tr key={e.id}>
                        <td className="px-3 py-3 text-sm text-slate-900">{e.nombre}</td>
                        <td className="px-3 py-3 text-sm text-slate-700">{e.sigla || "-"}</td>
                        <td className="px-3 py-3 text-sm text-slate-700">{e.activa === false ? "Inactiva" : "Activa"}</td>
                      </tr>
                    ))}
                    {escuelas.length === 0 ? (
                      <tr><td colSpan={3} className="px-3 py-6 text-center text-sm text-slate-600">No hay escuelas para mostrar.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        ) : null}

        {tab === "materias" ? (
          <section id="panel-materias" role="tabpanel" aria-labelledby="tab-materias" className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <p className="text-sm font-medium text-slate-900">Crear materia</p>
                <div>
                  <label htmlFor="nueva-materia" className="block text-sm font-medium text-slate-700">Nombre</label>
                  <input id="nueva-materia" type="text" value={newMateriaName} onChange={(e) => setNewMateriaName(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                </div>
                <button type="button" disabled={busyMateria} onClick={() => void handleCreateMateria()} className="inline-flex rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60">Crear materia</button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <p className="text-sm font-medium text-slate-900">Materia seleccionada</p>
                {selectedMateria ? (
                  <>
                    <div>
                      <label htmlFor="editar-materia" className="block text-sm font-medium text-slate-700">Nombre</label>
                      <input id="editar-materia" type="text" value={editMateriaName} onChange={(e) => setEditMateriaName(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busyMateria} onClick={() => void handleSaveMateria()} className="inline-flex rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60">Guardar nombre</button>
                    </div>
                    <div>
                      <label htmlFor="fusion-materia" className="block text-sm font-medium text-slate-700">Fusionar en</label>
                      <div className="mt-1 flex gap-2">
                        <select id="fusion-materia" value={mergeMateriaTarget} onChange={(e) => setMergeMateriaTarget(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                          <option value="">Seleccionar materia destino</option>
                          {allMaterias.filter((m) => m.id !== selectedMateria.id).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                        </select>
                        <button type="button" disabled={busyMateria || !mergeMateriaTarget} onClick={() => setConfirmMergeMateriaOpen(true)} className="inline-flex rounded-md border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-60">Fusionar</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-600">Seleccioná una materia de la lista para editarla o fusionarla.</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="buscar-materia" className="block text-sm font-medium text-slate-700">Buscar materia</label>
              <input id="buscar-materia" type="search" value={materiaQuery} onChange={(e) => setMateriaQuery(e.target.value)} placeholder="Ej.: matemática" className="mt-1 w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
            </div>

            {errorMaterias ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
                <p className="text-sm font-medium text-red-800">No se pudieron cargar las materias.</p>
                <p className="mt-1 text-sm text-red-700">{errorMaterias}</p>
                <button type="button" onClick={() => void loadMaterias(materiaQuery)} className="mt-3 inline-flex rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400">Reintentar</button>
              </div>
            ) : null}
            {loadingMaterias ? <Skeleton /> : null}
            {!loadingMaterias && !errorMaterias ? (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {materias.map((m) => {
                  const selected = m.id === selectedMateriaId;
                  return (
                    <li key={m.id}>
                      <button type="button" onClick={() => selectMateria(m)} aria-pressed={selected} className={["flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400", selected ? "bg-slate-100" : "hover:bg-slate-50"].join(" ")}>
                        <span className="text-sm font-medium text-slate-900">{m.nombre}</span>
                        {m.pendienteRevision ? <Badge>Pendiente</Badge> : null}
                      </button>
                    </li>
                  );
                })}
                {materias.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-600">No hay materias para mostrar.</li> : null}
              </ul>
            ) : null}
          </section>
        ) : null}

        {tab === "profesores" ? (
          <section id="panel-profesores" role="tabpanel" aria-labelledby="tab-profesores" className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <p className="text-sm font-medium text-slate-900">Crear profesor</p>
                <div>
                  <label htmlFor="nuevo-profesor-apellido" className="block text-sm font-medium text-slate-700">Apellido</label>
                  <input id="nuevo-profesor-apellido" type="text" value={newProfesorApellido} onChange={(e) => setNewProfesorApellido(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                </div>
                <div>
                  <label htmlFor="nuevo-profesor-nombre" className="block text-sm font-medium text-slate-700">Nombre (opcional)</label>
                  <input id="nuevo-profesor-nombre" type="text" value={newProfesorNombre} onChange={(e) => setNewProfesorNombre(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                </div>
                <button type="button" disabled={busyProfesor} onClick={() => void handleCreateProfesor()} className="inline-flex rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60">Crear profesor</button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <p className="text-sm font-medium text-slate-900">Profesor seleccionado</p>
                {selectedProfesor ? (
                  <>
                    <div>
                      <label htmlFor="editar-profesor-apellido" className="block text-sm font-medium text-slate-700">Apellido</label>
                      <input id="editar-profesor-apellido" type="text" value={editProfesorApellido} onChange={(e) => setEditProfesorApellido(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                    </div>
                    <div>
                      <label htmlFor="editar-profesor-nombre" className="block text-sm font-medium text-slate-700">Nombre (opcional)</label>
                      <input id="editar-profesor-nombre" type="text" value={editProfesorNombre} onChange={(e) => setEditProfesorNombre(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busyProfesor} onClick={() => void handleSaveProfesor()} className="inline-flex rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60">Guardar cambios</button>
                    </div>
                    <div>
                      <label htmlFor="fusion-profesor" className="block text-sm font-medium text-slate-700">Fusionar en</label>
                      <div className="mt-1 flex gap-2">
                        <select id="fusion-profesor" value={mergeProfesorTarget} onChange={(e) => setMergeProfesorTarget(e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                          <option value="">Seleccionar profesor destino</option>
                          {allProfesores.filter((p) => p.id !== selectedProfesor.id).map((p) => <option key={p.id} value={p.id}>{formatProfesor(p.apellido, p.nombre)}</option>)}
                        </select>
                        <button type="button" disabled={busyProfesor || !mergeProfesorTarget} onClick={() => setConfirmMergeProfesorOpen(true)} className="inline-flex rounded-md border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-60">Fusionar</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-600">Seleccioná un profesor de la lista para editarlo o fusionarlo.</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="buscar-profesor" className="block text-sm font-medium text-slate-700">Buscar profesor</label>
              <input id="buscar-profesor" type="search" value={profesorQuery} onChange={(e) => setProfesorQuery(e.target.value)} placeholder="Ej.: García" className="mt-1 w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
            </div>

            {errorProfesores ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
                <p className="text-sm font-medium text-red-800">No se pudieron cargar los profesores.</p>
                <p className="mt-1 text-sm text-red-700">{errorProfesores}</p>
                <button type="button" onClick={() => void loadProfesores(profesorQuery)} className="mt-3 inline-flex rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400">Reintentar</button>
              </div>
            ) : null}
            {loadingProfesores ? <Skeleton /> : null}
            {!loadingProfesores && !errorProfesores ? (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {profesores.map((p) => {
                  const selected = p.id === selectedProfesorId;
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => selectProfesor(p)} aria-pressed={selected} className={["flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400", selected ? "bg-slate-100" : "hover:bg-slate-50"].join(" ")}>
                        <span className="text-sm font-medium text-slate-900">{formatProfesor(p.apellido, p.nombre)}</span>
                        {p.pendienteRevision ? <Badge>Pendiente</Badge> : null}
                      </button>
                    </li>
                  );
                })}
                {profesores.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-600">No hay profesores para mostrar.</li> : null}
              </ul>
            ) : null}
          </section>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmMergeMateriaOpen}
        onOpenChange={(open) => { if (!busyMateria) setConfirmMergeMateriaOpen(open); }}
        title="Fusionar materia"
        description={selectedMateria && mergeMateriaTargetName ? `Se va a fusionar «${selectedMateria.nombre}» en «${mergeMateriaTargetName}». Las referencias pasarán al catálogo destino.` : ""}
        confirmLabel="Fusionar"
        isConfirming={busyMateria}
        onConfirm={() => void handleMergeMateria()}
      />

      <ConfirmDialog
        open={confirmMergeProfesorOpen}
        onOpenChange={(open) => { if (!busyProfesor) setConfirmMergeProfesorOpen(open); }}
        title="Fusionar profesor"
        description={selectedProfesor && mergeProfesorTargetName ? `Se va a fusionar «${formatProfesor(selectedProfesor.apellido, selectedProfesor.nombre)}» en «${mergeProfesorTargetName}». Las referencias pasarán al catálogo destino.` : ""}
        confirmLabel="Fusionar"
        isConfirming={busyProfesor}
        onConfirm={() => void handleMergeProfesor()}
      />
    </main>
  );
}

export default function CatalogosPage() {
  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <CatalogosContent />
    </RoleGuard>
  );
}
