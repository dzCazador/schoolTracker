# Feature: biblioteca-fotocopias

## Objective
App web para que la librería encuentre fotocopias y materiales de cátedra con una sola caja de búsqueda, y para cargar archivos con sus datos. Luego la carga se habilita a los profesores.

## Problem
El material está en carpetas de Windows por escuela y materia. Las carpetas no coinciden con la materia, los nombres son inconsistentes, hay duplicados y no hay forma de buscar por profesor o año. Encontrar un archivo tarda demasiado en el mostrador.

## Why
Búsqueda inmediata en el mostrador y carga sin pasar por la librería. Costo cero con los límites documentados.

## Scope
- Búsqueda de texto libre sobre documentos activos (`05`).
- Documentos con varias materias y varios cursos/años (`04`).
- Carga de uno o varios archivos con alta rápida de catálogos (`06`).
- Login con dos cuentas compartidas: kiosco (`ADMIN`) y profesores (`PROFESOR`, solo carga) (`07`).
- Importación de la carpeta actual, dry-run primero (`10`).
- Despliegue en Render (servicio único: API + frontend estático), Supabase (`11`).

## Out of scope
- Impresión desde la app; cobro; stock; OCR; búsqueda en contenido de PDF; notificaciones; versionado de archivos. Ver `01`.
- Tests generados por el agente (ver `decisiones-abiertas.md`, punto 6).
- Archivos sensibles: no se importan ni se aceptan (`02`, `07`).

## Constraints
- Stack de RHPro: Next.js App Router, NestJS, Prisma, Tailwind, shadcn, sonner, Joi, Swagger.
- Almacenamiento: Supabase por defecto; Drive como alternativa, decisión pendiente (`decisiones-abiertas.md`, punto 10). El código debe usar el puerto `StoragePort`.
- Archivos nunca pasan por la API en la subida (subida directa a Supabase con URL firmada).
- Carpeta original de `Fotocopias de Escuelas` nunca se modifica.
- Declaración de cátedra obligatoria para guardar.
- Respaldos fuera del proveedor (Supabase gratuito no respalda).
- Los archivos de `Fotocopias de Escuelas` quedan fuera del repositorio de código.

## Route declaration
Por tarea, ver checklist. Regla general: escritura de 2 o más archivos no triviales va a un writer delegado; lectura previa a una escritura se delega junto con ella; builds y lint van a un worker de verificación.

## Delivery forecast
Estimación de líneas autoradas: ~3 500–5 000 entre backend, frontend y script de importación. Por encima del presupuesto de 400 líneas por tarea. Estrategia de entrega: `ask-on-risk` (default). Cada tarea se commitea por separado en la rama de la feature.

## Acceptance criteria
Ver `12-verificacion-y-criterios.md`. Resumen:
- 18 de 20 casos de búsqueda correctos sobre el corpus real.
- Documento con varias materias y cursos aparece en cada una.
- Sin acceso a archivos sin sesión; URLs firmadas que vencen.
- Importación con dry-run, sensibles excluidos, duplicados detectados, idempotente.
- Build, lint y typecheck verdes en backend y frontend.
- Respaldo de base probado.

## Checklist

Estado inicial: todas sin marcar. Ninguna tarea se marca sin evidencia observada.

- [x] T-01 Scaffold: `backend/` (Nest) y `frontend/` (Next) con las versiones de RHPro, `.env.example`, validación Joi, Swagger en `/api`, lint. Sin tests generados. Ruta: delegated direct (writer único para ambas apps). Evidencia: backend `nest build` exit 0 y lint limpio; arranque sin `JWT_SECRET` falla nombrándolo; `/api` 200 con Swagger habilitado, 404 en producción; frontend build, lint y `tsc --noEmit` exit 0; cero archivos de test; sin `.env`. Desvíos: `PORT` y `STORAGE_PROVIDER` agregados; `DATABASE_URL` valida `postgresql://`. Pendiente: `npm audit` reporta vulnerabilidades (backend 6, frontend 1) a revisar antes de desplegar; Node local 24.14 y Nest pide ^24.15.
- [~] T-02 Modelo de datos: schema Prisma (`04`) y migración inicial, seed de escuelas. Ruta: delegated direct. Evidencia: `prisma validate` exit 0 (con URL ficticia de sesión), `prisma generate` OK, SQL de migración offline con 12 tablas, pg_trgm + GIN y unicidad de cursos con NULLS NOT DISTINCT; `nest build` exit 0. Correctivo aplicado (ver commit siguiente): `documentoEliminado` + índice único parcial de sha256 (decisión A), `DIRECT_URL` obligatoria. Pendiente: aplicar migraciones contra una base real (requiere Supabase, T-13); seed no ejecutado; la sincronización de `documentoEliminado` en el servicio la implementa T-05.
- [~] T-03 Auth y roles: login con argon2id, JWT, guard global, decorador `@Roles()`, throttling de login, usuario `ADMIN` inicial por consola, CRUD de usuarios (`07`, `08`). Ruta: delegated direct. Evidencia: `nest build` y `oxlint` exit 0; `prisma generate` OK con URL ficticia; sin tests. Desvíos: `POST /usuarios` y `PATCH` no aceptan `profesorId` (cuentas compartidas); reseteo de clave no devuelve la clave nueva. Pendiente: prueba en vivo de login, rutas y bloqueo por rol (requiere base, T-13); throttling fijo en 5/min, no configurable.
- [~] T-04 Catálogos: escuelas (lectura), materias y profesores con búsqueda normalizada, alta rápida pendiente de revisión, fusión (`08`). Ruta: delegated direct. Evidencia: prisma validate/generate OK, 
pm run build y 
pm run lint exit 0 en backend; migración 20261209170000_catalogos_fusion aplicada (prisma migrate deploy exit 0). Normalización verificada (García->garcia, Ciencias Sociales->ciencias sociales, 2° A->2 a, Ñandú->
andu). Smoke en vivo: GET /api/escuelas 200, POST /api/materias crea y segundo matematica sin tilde devuelve 409 DUPLICATE_CATALOG con existenteId; GET /api/materias?q=mate devuelve la materia activa. Pendiente: aprobar/fusionar catálogos desde admin UI (T-12) y revisar acentos de rutas Swagger en consola Windows (datos en DB/JSON correctos).
- [~] T-05 Subida de archivos: `StoragePort` + adaptador Supabase; borradores, URLs firmadas, confirmación con validación de firma y sha256 (`06`). Ruta: delegated direct. Decisión 10 resuelta (Supabase). Decisión 11 resuelta: límite 20 MB (`UPLOAD_MAX_MB`). Evidencia: `npm run build` y `npm run lint` exit 0; `npx prisma validate` OK (env dummy); sanity check de firmas PDF/JPG/PNG y rechazo DOCX inválido sobre `dist`. Endpoints: `POST /api/documentos/borradores`, `POST /api/documentos/:id/confirmar`, `GET /api/documentos/:id`, `GET /api/documentos/:id/archivos/:archivoId/descarga`. Pendiente: smoke real contra Supabase Storage (upload+confirm+descarga), sincronizar `documentoEliminado` cuando exista baja de documento (T-08/T-12), y limpieza de borradores huérfanos (T-14).
- [~] T-06 Búsqueda: `searchText` con normalización (`05`), búsqueda por tokens AND, orden de resultados, paginación, recálculo al cambiar catálogos. Ruta: delegated direct. Evidencia: `npm run build` y `npm run lint` exit 0 en backend; `npx prisma validate` OK con env dummy. `GET /api/documentos/buscar?q=&limit=&offset=` implementado (solo `ACTIVO`, AND por tokens normalizados, paginación/meta, orden por título/materia-profesor/año/updatedAt). `searchText` se recalcula en tx al renombrar/fusionar materia/profesor (`backend/src/common/document-search-text.ts`). Pendiente: smoke con documentos reales (requiere T-05/T-10) y recalcular searchText en alta/edición de documentos cuando exista ese flujo.
- [ ] T-07 Descarga: URL firmada de 5 minutos, registro en auditoría, sin URLs en logs. Ruta: inline o delegated según tamaño final.
- [~] T-08 Frontend shell: login, `apiFetch` (base same-origin por defecto), sesión en `sessionStorage` + validación con `/api/auth/me`, menú por rol, guards (`RequireAuth`/`RoleGuard`) y `ConfirmDialog` reutilizable. Ruta: delegated direct. Evidencia: `npm --prefix frontend run lint` exit 0; `cd frontend && npx tsc --noEmit` exit 0; `NODE_ENV=production npm --prefix frontend run build` exit 0; generó `frontend/out/login.html` y `frontend/out/buscar.html`; sin la cadena `"NEXT_PUBLIC_API_URL is not set"` en `frontend/app` ni en `frontend/out`. Pendiente: smoke real contra backend (login, /me, expiración 401), aplicar `RoleGuard` en `/cargar` y `/admin/*` cuando existan (T-10/T-12), y definir UX final del redirect de `/`.
- [~] T-09 Pantalla `/buscar`: caja única con debounce (300 ms) + Enter, filtros colapsados (año lectivo/curso/división) con validación división→curso, tabla desktop + tarjetas mobile, badges +N, skeleton, empty state, "Mostrar más", banner de error con reintentar, link a `/documentos?id=...`. Estado en componente (sin URL sync) para simplicidad en export estático. Evidencia: `npm --prefix frontend run lint` exit 0; `cd frontend && npx tsc --noEmit` exit 0; `NODE_ENV=production npm --prefix frontend run build` exit 0; `frontend/out/buscar.html` generado; grep de `searchText|sha256|claveStorage` en page+service sin matches. Pendiente: ficha `/documentos` (T-10, destino del link), smoke real contra API/Render. Ruta: delegated direct.
- [~] T-10 Ficha `/documentos?id=` y formulario `/cargar` con progreso por archivo, selección múltiple de catálogos, sugerencias de palabras clave desde título y declaración de cátedra (`09`). Ruta: delegated direct. Evidencia: creados `frontend/app/(app)/cargar/page.tsx`, `frontend/app/(app)/documentos/page.tsx`, `frontend/app/services/catalogos.ts`; extendido `frontend/app/services/documentos.ts` (borrador/confirmar/ficha/descarga). `npm --prefix frontend run lint` exit 0; `cd frontend && npx tsc --noEmit` exit 0; `NODE_ENV=production npm --prefix frontend run build` exit 0; existen `frontend/out/cargar.html` y `frontend/out/documentos.html`. Pendiente: smoke real contra backend/Supabase (subida PUT + confirmar + descarga), extracción de palabras clave desde primera página PDF (no implementada, sin dep nueva), smoke visual mobile y validación de duplicado 409 con enlace en UI real.
- [~] T-11 Importación: script con dry-run, clasificación, exclusiones, `revision.csv`, `--apply` idempotente, `--desde-revision` (`10`). Ruta: delegated direct. Decisiones 4 y 13 ya confirmadas. Evidencia: creados `backend/scripts/importar-corpus.mjs` y `backend/scripts/importar-corpus.exclusiones.json`; `node --check backend/scripts/importar-corpus.mjs` exit 0; dry-run real `cd backend && node scripts/importar-corpus.mjs --origen "../Fotocopias de Escuelas" --reporte "../import-reports/dry-run-check"` (sin --env-file, sin DB/storage) exit 0; reporte: 63 archivos, 61 CATEDRA + 2 INSTITUCIONAL, decisiones 33 incluir / 24 revisar / 6 duplicado / 0 excluir, 46 con año inferido, 0 excluidos sensibles en corpus actual, materias propuestas 9, profesores 7. Pendiente: no se ejecutó `--apply` (requiere migración aplicada + .env DB/storage + usuario admin + revisión humana de `revision.csv`); confirmar Pautas/WhatsApp en revisión; validar grouping/teachers en apply real.
- [~] T-12 Cola de revisión y administración: `/admin/revision`, `/admin/catalogos`, `/admin/usuarios`, `/admin/auditoria` (`09`). Ruta: delegated direct. Backend (parte) listo: `PATCH /api/documentos/:id` (ADMIN, edita metadatos/relaciones, recalcula searchText con `recalcularSearchTextPorDocumentoId`, audita MODIFICAR antes/después), `POST /api/documentos/:id/marcar-revision` (roles autenticados, body `{ motivo? }`, idempotente si ya está EN_REVISION, audita MODIFICAR con motivo), `DELETE /api/documentos/:id` (ADMIN, baja lógica + `documentoEliminado=true` en archivos en la misma tx, idempotente si ya está ELIMINADO), `POST /api/documentos/:id/fusionar` (ADMIN, mueve archivos dedup por sha256 activo / reasigna materias-profesores-cursos con dedupe, origen pasa a ELIMINADO, recalcula searchText destino, audita FUSIONAR con conteos), `GET /api/revision` (ADMIN, documentos EN_REVISION + materias/profesores pendientes), `GET /api/auditoria` (ADMIN, filtros entidad/entidadId/usuarioId/desde/hasta/limit/offset, meta total). Evidencia: `cd backend; npm run build` exit 0; `cd backend; npm run lint` exit 0; `npx prisma validate` con DATABASE_URL/DIRECT_URL dummy en env exit 0 (schema válido). Sanity DB read-only (Prisma, `node --env-file=.env`): EN_REVISION=22, materias pendientes=9, profesores pendientes=7, ACTIVO=33, ELIMINADO=0. Frontend (parte 1, lista): pantallas `/admin/revision` y `/admin/catalogos` implementadas (tabs, acciones, editar/publicar/eliminar documento, aprobar/fusionar materia/profesor). Evidencia: `npm --prefix frontend run lint` exit 0; `cd frontend; npx tsc --noEmit` exit 0; build de producción exit 0 con `frontend/out/admin/revision.html` y `frontend/out/admin/catalogos.html` presentes (verificado por el orquestador). Frontend (parte 2, lista): `/admin/usuarios` (listar/crear/editar rol-activo/restablecer clave con confirmaciones; sin asociación a profesor y con nota visible de cuentas compartidas) y `/admin/auditoria` (filtros entidad/usuario/desde/hasta con submit explícito "Filtrar"/"Limpiar filtros", tabla legible sin JSON/IDs internos, detalle expandible, paginación Anterior/Siguiente con `meta.total`). Evidencia: `npm --prefix frontend run lint` exit 0; `rm -rf frontend/.next && cd frontend && npx tsc --noEmit` exit 0; `cd frontend && rm -rf out .next && npm run build` exit 0; existen `frontend/out/admin/usuarios.html` y `frontend/out/admin/auditoria.html`. Pendiente: smoke en vivo (usuarios crear/editar/restablecer clave; auditoría filtros/paginación/detalle) con sesión real.
- [ ] T-13 Despliegue en Render (servicio único: API + frontend estático), Supabase (proyecto, bucket privado), variables, CORS, `/api/health`. Ruta: inline para configuración, verificación por worker. Decisiones 2, 3, 10 resueltas.
- [ ] T-14 Respaldos y mantenimiento: export semanal de base documentado, copia de archivos, jobs de limpieza de borradores y purga, prueba de restauración (`07`, `11`). Ruta: inline.
- [ ] T-15 Verificación final: builds, lint, typecheck, checklist de búsqueda (20 casos), checklist de acceso por rol, smoke en producción (`12`). Ruta: per-action worker.
- [ ] T-16 Guía de uso breve para bibliotecaria y, luego, para profesores (carpeta `docs/`). Ruta: inline.
- [x] T-17 Autocompletado del formulario de carga: al elegir un PDF, inferir en el navegador (con `pdfjs-dist`, sin OCR) título, tipo, escuela, materias, año lectivo/curso/división, profesores y palabras clave desde el nombre del archivo y el texto de la primera página; precargar solo campos vacíos, marcar lo completado y ofrecer "Quitar autocompletado" (`06`, `09`, decisión 19). Ruta: delegated direct. Evidencia: `frontend/app/lib/pdf-autocomplete.ts` (normalizar, inferirDocumento, extraerTextoPrimeraPagina, extractKeywordCandidatesFromText reexportado) + `frontend/app/(app)/cargar/page.tsx` cableado (estado de extracción por PDF, touched/autoFill, badge "auto", botón "Quitar autocompletado", mensajes de carga/sin-texto/error). `npm --prefix frontend run lint` exit 0; `rm -rf frontend/.next && cd frontend && npx tsc --noEmit` exit 0; `cd frontend && rm -rf out .next && npm run build` exit 0; existe `frontend/out/cargar.html`. Sanity (tsx, módulo real): `CPEM 31 - Matematica 2° B - 2024.pdf` → titulo/escuelaId/materiaIds/cursos(2024,2,B); `Propuesta Lengua 1ro A 2025 Perez.pdf` + texto "Profe Ana Pérez" → titulo/tipo=PROPUESTA/cursos(2025,1,A)/profesorIds; `TP Historia 3er C 2023.pdf` → titulo/tipo=TRABAJO_PRACTICO/materiaIds/cursos(2023,3,C); `PAUTAS INSTITUCIONALES cpem n 31.pdf` → titulo/tipo=INSTITUCIONAL/escuelaId. Corrección del orquestador: `normalizarEscuelaValor` borraba la `N` solo del texto y no de la sigla, así que `CPEM N° 31`/`CPEM 31` no matcheaban la escuela `CPEM N 31`; corregido normalizando ambos lados y eliminado código muerto en `inferirCursos`. Re-verificado por el orquestador: lint/tsc/build exit 0 y sanity con nombres reales del corpus: `Propuesta Fortalecimiento diciembre 2026- 2 A,F,D,C - CPEM 31.pdf` → escuela CPEM 31, PROPUESTA, cursos(2026,2,A), profesor por "Profesora Mariel Bochia"; `IFCA QUIMICA GENERAL E INORGANICA 4º F CPEM N° 31.PDF` → escuela CPEM 31, Química, cursos(—,4,F); `POEC_Geografia_5E.docx` con texto `EPET N° 26` → escuela EPET, Geografía. Pendiente: smoke manual en navegador con un PDF real cargado (ver autocompletado, badge "auto", quitar autocompletado, no pisar campos editados, PDF escaneado).

## Progress
- [x] Especificación ODD completa en `odd/` (12 documentos + decisiones). Sin código.
- [ ] Decisiones abiertas confirmadas (`decisiones-abiertas.md`).

## Verification evidence
- Relevamiento del corpus con hash SHA-256: 102 archivos, 101,8 MB, 7 grupos de duplicados (8 copias sobrantes), 34 archivos sensibles identificados.
- Límites gratuitos verificados en documentación pública: Vercel 4,5 MB de body; Supabase Free con 500 MB de base, 1 GB de storage, pausa por inactividad y sin respaldos automáticos; Drive: cuentas de servicio sin cuota propia, requieren Unidad compartida o OAuth de usuario.
- Pendiente: verificar límites del servicio Node gratuito antes de T-13.

## Open risks
- Elección de Drive con una cuenta personal: pérdida o bloqueo de la cuenta afecta al corpus completo.
- Tokens OAuth de Google en modo "Testing" pueden expirar a los pocos días.
- Archivos sensibles: si se importan, el alcance de seguridad cambia.
- Clasificación automática de materias y profesores: se confirma en revisión humana, no se asume.
- Pausa de Supabase por inactividad.

## Next step
Confirmar las decisiones abiertas, sobre todo la 4 (archivos sensibles) y la 10 (almacenamiento). Con esas dos definidas se arranca T-01.
