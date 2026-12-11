"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { RoleGuard } from "../../../components/role-guard";
import { ApiError } from "../../../services/api";
import {
  actualizarUsuario,
  cambiarClaveUsuario,
  crearUsuario,
  listarUsuarios,
  type RolUsuario,
  type Usuario,
} from "../../../services/usuarios";

type CreateForm = {
  usuario: string;
  clave: string;
  rol: RolUsuario;
  activo: boolean;
};

type EditForm = {
  rol: RolUsuario;
  activo: boolean;
};

const EMPTY_CREATE: CreateForm = {
  usuario: "",
  clave: "",
  rol: "PROFESOR",
  activo: true,
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function RoleBadge({ rol }: { rol: RolUsuario }) {
  const isAdmin = rol === "ADMIN";
  return (
    <span
      className={[
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        isAdmin ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700",
      ].join(" ")}
    >
      {isAdmin ? "Administrador" : "Profesor"}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={[
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        active ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
      ].join(" ")}
    >
      {active ? "Activo" : "Inactivo"}
    </span>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-label="Cargando" role="status">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

function validateUsuario(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 3) return "El usuario debe tener al menos 3 caracteres.";
  if (/\s/.test(trimmed)) return "El usuario no puede contener espacios.";
  return null;
}

function validateClave(value: string): string | null {
  if (value.length < 12) return "La clave debe tener al menos 12 caracteres.";
  return null;
}

function UsuariosContent() {
  const [users, setUsers] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(EMPTY_CREATE);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<EditForm>({ rol: "PROFESOR", activo: true });
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeactivateOpen, setConfirmDeactivateOpen] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetClave, setResetClave] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedId) ?? null,
    [users, selectedId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listarUsuarios();
      setUsers(data);
      setSelectedId((prev) => (prev && data.some((u) => u.id === prev) ? prev : null));
    } catch (e) {
      setError(errorMessage(e, "No se pudieron cargar los usuarios."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const openCreate = () => {
    setCreateForm(EMPTY_CREATE);
    setCreateError(null);
    setShowCreatePassword(false);
    setCreateOpen(true);
  };

  const closeCreate = () => {
    if (creating) return;
    setCreateOpen(false);
    setCreateError(null);
  };

  const submitCreate = async () => {
    const usuarioError = validateUsuario(createForm.usuario);
    if (usuarioError) {
      setCreateError(usuarioError);
      return;
    }
    const claveError = validateClave(createForm.clave);
    if (claveError) {
      setCreateError(claveError);
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await crearUsuario({
        usuario: createForm.usuario.trim(),
        clave: createForm.clave,
        rol: createForm.rol,
        activo: createForm.activo,
      });
      toast.success("Usuario creado");
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      await load();
      setSelectedId(created.id);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo crear el usuario.");
      setCreateError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = () => {
    if (!selectedUser) return;
    setEditForm({ rol: selectedUser.rol, activo: selectedUser.activo });
    setEditError(null);
    setEditOpen(true);
  };

  const closeEdit = () => {
    if (savingEdit) return;
    setEditOpen(false);
    setEditError(null);
  };

  const performEdit = async () => {
    if (!selectedUser) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await actualizarUsuario(selectedUser.id, {
        rol: editForm.rol,
        activo: editForm.activo,
      });
      toast.success("Usuario actualizado");
      setConfirmDeactivateOpen(false);
      setEditOpen(false);
      await load();
      setSelectedId(updated.id);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo actualizar el usuario.");
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const submitEdit = async () => {
    if (!selectedUser) return;
    if (selectedUser.activo && !editForm.activo) {
      setConfirmDeactivateOpen(true);
      return;
    }
    await performEdit();
  };

  const openReset = () => {
    if (!selectedUser) return;
    setResetClave("");
    setResetError(null);
    setShowResetPassword(false);
    setResetOpen(true);
  };

  const closeReset = () => {
    if (resetting) return;
    setResetOpen(false);
    setResetError(null);
  };

  const requestReset = () => {
    const claveError = validateClave(resetClave);
    if (claveError) {
      setResetError(claveError);
      return;
    }
    setResetError(null);
    setConfirmResetOpen(true);
  };

  const performReset = async () => {
    if (!selectedUser) return;
    const claveError = validateClave(resetClave);
    if (claveError) {
      setResetError(claveError);
      setConfirmResetOpen(false);
      return;
    }
    setResetting(true);
    setResetError(null);
    try {
      await cambiarClaveUsuario(selectedUser.id, { clave: resetClave });
      toast.success("Clave actualizada. Comunicála al usuario por un canal seguro.");
      setConfirmResetOpen(false);
      setResetOpen(false);
      setResetClave("");
      await load();
      setSelectedId(selectedUser.id);
    } catch (e) {
      const msg = errorMessage(e, "No se pudo actualizar la clave.");
      setResetError(msg);
      toast.error(msg);
    } finally {
      setResetting(false);
    }
  };

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900">Usuarios</h1>
          <p className="mt-1 text-sm text-slate-600">
            Administrá las cuentas de acceso al sistema.
          </p>
        </header>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          Las cuentas son compartidas; no se asocian a un profesor en particular.
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Nuevo usuario
          </button>
          <button
            type="button"
            disabled={!selectedUser}
            onClick={openEdit}
            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Editar
          </button>
          <button
            type="button"
            disabled={!selectedUser}
            onClick={openReset}
            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Restablecer clave
          </button>
          <span className="ml-auto text-sm text-slate-600" aria-live="polite">
            {users.length === 1 ? "1 usuario" : `${users.length} usuarios`}
          </span>
        </div>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudieron cargar los usuarios.</p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {loading ? <Skeleton /> : null}

        {!loading && !error ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <caption className="sr-only">Usuarios del sistema</caption>
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Usuario</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Rol</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Estado</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Último ingreso</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Alta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {users.map((user) => {
                    const selected = user.id === selectedId;
                    return (
                      <tr
                        key={user.id}
                        tabIndex={0}
                        aria-selected={selected}
                        className={[
                          "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400",
                          selected ? "bg-slate-100" : "hover:bg-slate-50",
                        ].join(" ")}
                        onClick={() => setSelectedId(user.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(user.id);
                          }
                        }}
                      >
                        <td className="px-3 py-3 text-sm font-medium text-slate-900">{user.usuario}</td>
                        <td className="px-3 py-3 text-sm text-slate-700"><RoleBadge rol={user.rol} /></td>
                        <td className="px-3 py-3 text-sm text-slate-700"><StatusBadge active={user.activo} /></td>
                        <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700">{formatDateTime(user.ultimoLoginAt)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700">{formatDate(user.createdAt)}</td>
                      </tr>
                    );
                  })}
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-600">
                        No hay usuarios para mostrar.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <p className="text-xs text-slate-500">Tip: hacé clic en una fila para seleccionarla y luego usá las acciones de arriba.</p>
      </div>

      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 dark:bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-user-title" className="text-lg font-semibold text-slate-900">Nuevo usuario</h2>
                <p className="mt-1 text-sm text-slate-600">Creá una cuenta de acceso para el sistema.</p>
              </div>
              <button type="button" onClick={closeCreate} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
                Cerrar
              </button>
            </div>

            {createError ? (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{createError}</div>
            ) : null}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="create-usuario" className="block text-sm font-medium text-slate-700">Usuario</label>
                <input
                  id="create-usuario"
                  type="text"
                  autoComplete="off"
                  value={createForm.usuario}
                  onChange={(e) => setCreateForm((s) => ({ ...s, usuario: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <p className="mt-1 text-xs text-slate-500">Mínimo 3 caracteres, sin espacios.</p>
              </div>

              <div>
                <label htmlFor="create-clave" className="block text-sm font-medium text-slate-700">Clave</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="create-clave"
                    type={showCreatePassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={createForm.clave}
                    onChange={(e) => setCreateForm((s) => ({ ...s, clave: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    aria-pressed={showCreatePassword}
                  >
                    {showCreatePassword ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">Mínimo 12 caracteres.</p>
              </div>

              <div>
                <label htmlFor="create-rol" className="block text-sm font-medium text-slate-700">Rol</label>
                <select
                  id="create-rol"
                  value={createForm.rol}
                  onChange={(e) => setCreateForm((s) => ({ ...s, rol: e.target.value as RolUsuario }))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="PROFESOR">Profesor</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={createForm.activo}
                  onChange={(e) => setCreateForm((s) => ({ ...s, activo: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                />
                <span>Cuenta activa</span>
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeCreate} disabled={creating} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                Cancelar
              </button>
              <button type="button" onClick={() => void submitCreate()} disabled={creating} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                {creating ? "Creando..." : "Crear usuario"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editOpen && selectedUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 dark:bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="edit-user-title" className="text-lg font-semibold text-slate-900">Editar usuario</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Cambiá el rol o el estado de <span className="font-medium text-slate-900">{selectedUser.usuario}</span>.
                </p>
              </div>
              <button type="button" onClick={closeEdit} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
                Cerrar
              </button>
            </div>

            {editError ? (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{editError}</div>
            ) : null}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-rol" className="block text-sm font-medium text-slate-700">Rol</label>
                <select
                  id="edit-rol"
                  value={editForm.rol}
                  onChange={(e) => setEditForm((s) => ({ ...s, rol: e.target.value as RolUsuario }))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="PROFESOR">Profesor</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={editForm.activo}
                  onChange={(e) => setEditForm((s) => ({ ...s, activo: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                />
                <span>Cuenta activa</span>
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeEdit} disabled={savingEdit} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                Cancelar
              </button>
              <button type="button" onClick={() => void submitEdit()} disabled={savingEdit} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                {savingEdit ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {resetOpen && selectedUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 dark:bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="reset-user-title">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="reset-user-title" className="text-lg font-semibold text-slate-900">Restablecer clave</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Definí una nueva clave para <span className="font-medium text-slate-900">{selectedUser.usuario}</span>.
                </p>
              </div>
              <button type="button" onClick={closeReset} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
                Cerrar
              </button>
            </div>

            {resetError ? (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{resetError}</div>
            ) : null}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="reset-clave" className="block text-sm font-medium text-slate-700">Nueva clave</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="reset-clave"
                    type={showResetPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={resetClave}
                    onChange={(e) => setResetClave(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((v) => !v)}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    aria-pressed={showResetPassword}
                  >
                    {showResetPassword ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">Mínimo 12 caracteres. La clave anterior dejará de funcionar.</p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeReset} disabled={resetting} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                Cancelar
              </button>
              <button type="button" onClick={requestReset} disabled={resetting} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                {resetting ? "Actualizando..." : "Actualizar clave"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDeactivateOpen}
        onOpenChange={(open) => { if (!savingEdit) setConfirmDeactivateOpen(open); }}
        title="Desactivar usuario"
        description={selectedUser ? `«${selectedUser.usuario}» no podrá iniciar sesión hasta que se reactive.` : ""}
        confirmLabel="Desactivar"
        destructive
        isConfirming={savingEdit}
        onConfirm={() => void performEdit()}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={(open) => { if (!resetting) setConfirmResetOpen(open); }}
        title="Restablecer clave"
        description={selectedUser ? `Se va a reemplazar la clave de «${selectedUser.usuario}». La clave anterior deja de funcionar.` : ""}
        confirmLabel="Restablecer clave"
        destructive
        isConfirming={resetting}
        onConfirm={() => void performReset()}
      />
    </main>
  );
}

export default function UsuariosPage() {
  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <UsuariosContent />
    </RoleGuard>
  );
}
