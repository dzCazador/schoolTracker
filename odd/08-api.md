# 08 — API

Base: `/api`. Autenticación: `Authorization: Bearer <JWT>` salvo login. Respuestas en JSON con el formato `{ success, data, meta? }`. Errores con el formato estándar de Nest y un `code` de negocio.

Swagger en `/api` (`@ApiTags` por módulo, `@ApiOperation` en español).

## Autenticación

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/auth/login` | Público | Usuario y clave. Devuelve JWT y datos del usuario |
| GET | `/auth/me` | Todos | Usuario y rol actual |

## Catálogos

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/escuelas` | Todos | Escuelas activas |
| GET | `/materias?q=` | Todos | Búsqueda por nombre normalizado. Incluye pendientes |
| POST | `/materias` | Staff | Crea (pendiente si no es `ADMIN`) |
| GET | `/profesores?q=` | Todos | Búsqueda por apellido o nombre normalizado |
| POST | `/profesores` | Staff | Crea (pendiente si no es `ADMIN`) |
| PATCH | `/materias/:id`, `/profesores/:id` | `ADMIN` | Corrige nombre, aprueba |
| POST | `/materias/:id/fusionar` | `ADMIN` | Body: `{ destinoId }`. Reapunta relaciones y marca origen como fusionado |
| POST | `/profesores/:id/fusionar` | `ADMIN` | Igual para profesores |

El alta rápida desde el formulario de carga usa `POST` y devuelve el catálogo creado. Antes, el cliente busca con `GET` para evitar duplicados.

## Documentos

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/documentos/buscar?q=&limit=&offset=` | Todos | Búsqueda de texto libre (`05`). Devuelve resultados resumidos y `meta.total` |
| GET | `/documentos/:id` | Todos | Ficha completa: materias, cursos, profesores, archivos (sin URLs) |
| POST | `/documentos/borradores` | Staff con permiso de carga | Crea documento `PENDIENTE_CARGA` con metadatos y lista de archivos. Devuelve URLs de subida firmadas (o sesión de Drive) |
| POST | `/documentos/:id/confirmar` | Owner o `ADMIN` | Verifica archivos subidos y pasa a `ACTIVO` |
| PATCH | `/documentos/:id` | Owner o `ADMIN` | Modifica metadatos, materias, cursos y profesores |
| POST | `/documentos/:id/archivos` | Owner o `ADMIN` | Agrega archivos (mismo flujo de dos pasos) |
| DELETE | `/documentos/:id/archivos/:archivoId` | Owner o `ADMIN` | Quita un archivo |
| GET | `/documentos/:id/archivos/:archivoId/descarga` | Todos | URL firmada de 5 minutos, o stream (Drive). Registra `DESCARGAR` |
| DELETE | `/documentos/:id` | `ADMIN` | Baja lógica |
| POST | `/documentos/:id/fusionar` | `ADMIN` | Body: `{ destinoId }` |
| POST | `/documentos/:id/marcar-revision` | Todos | Pasa a `EN_REVISION` con motivo |

Listado de pendientes de revisión: `GET /revision` (`ADMIN`) devuelve documentos `EN_REVISION`, materias y profesores con `pendienteRevision = true`.

### Cuerpo de alta de documento (`POST /documentos/borradores`)

Campos (validados con class-validator):

| Campo | Regla |
|---|---|
| `titulo` | 3 a 200 caracteres |
| `descripcion` | Opcional, máximo 1000 |
| `escuelaId` | UUID existente |
| `tipo` | Enum cerrado |
| `materiaIds` | Array de 1 o más UUID |
| `cursos` | Array de 1 o más `{ anioLectivo, anioCursada?, division? }`, sin duplicados |
| `profesorIds` | Array opcional de UUID |
| `declaracionCatedra` | Debe ser `true` |
| `archivos` | Array de 1 a 10 `{ nombre, tamanioBytes, mimeType, sha256 }` |

## Usuarios (`ADMIN`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/usuarios` | Listado |
| POST | `/usuarios` | Alta con rol y profesor asociado si corresponde |
| PATCH | `/usuarios/:id` | Cambia rol, activo, profesor asociado |
| POST | `/usuarios/:id/clave` | Restablece la clave (la nueva se devuelve una sola vez, o se define en el alta) |

## Auditoría (`ADMIN`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/auditoria?entidad=&entidadId=&usuarioId=&desde=&hasta=&limit=&offset=` | Historial filtrable |

## Salud

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/health` | Público | Estado del servicio y de la base. Sin datos internos |

## Errores de negocio

| HTTP | `code` | Cuándo |
|---|---|---|
| 401 | `UNAUTHENTICATED` | Sin token o token vencido |
| 403 | `FORBIDDEN` | Rol sin permiso, o no es owner |
| 404 | `NOT_FOUND` | El recurso no existe o está eliminado (para no revelar eliminados a staff de mostrador) |
| 409 | `DUPLICATE_FILE` | El sha256 ya existe; incluye `documentoId` existente |
| 409 | `DUPLICATE_CATALOG` | Materia o profesor ya existe (con o sin tilde) |
| 413 | `FILE_TOO_LARGE` | Supera `UPLOAD_MAX_MB` |
| 415 | `UNSUPPORTED_TYPE` | Tipo no permitido |
| 422 | `SIGNATURE_MISMATCH` | La firma del archivo no coincide con su tipo |
| 422 | `VALIDATION_FAILED` | Campos inválidos; detalle por campo |
| 422 | `UPLOAD_INCOMPLETE` | Al confirmar falta un archivo o el tamaño no coincide |

## Paginación y ordenamiento

- `limit` (default 20, máximo 50) y `offset`.
- `meta = { total, limit, offset }` en todos los listados.

## Cambios de contrato

Cualquier cambio de endpoint se refleja en Swagger en el mismo cambio (regla de RHPro). Un cambio incompatible requiere actualizar esta página.
