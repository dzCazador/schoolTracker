# 08 â€” API

Base: `/api`. AutenticaciÃ³n: `Authorization: Bearer <JWT>` salvo login. Respuestas en JSON con el formato `{ success, data, meta? }`. Errores con el formato estÃ¡ndar de Nest y un `code` de negocio.

Swagger en `/api` (`@ApiTags` por mÃ³dulo, `@ApiOperation` en espaÃ±ol).

## AutenticaciÃ³n

| MÃ©todo | Ruta | Acceso | DescripciÃ³n |
|---|---|---|---|
| POST | `/auth/login` | PÃºblico | Usuario y clave. Devuelve JWT y datos del usuario |
| GET | `/auth/me` | Todos | Usuario y rol actual |

## CatÃ¡logos

| MÃ©todo | Ruta | Acceso | DescripciÃ³n |
|---|---|---|---|
| GET | `/escuelas` | Todos | Escuelas activas |
| GET | `/materias?q=` | Todos | BÃºsqueda por nombre normalizado. Incluye pendientes |
| POST | `/materias` | `PROFESOR` o `ADMIN` | Crea (pendiente si no es `ADMIN`) |
| GET | `/profesores?q=` | Todos | BÃºsqueda por apellido o nombre normalizado |
| POST | `/profesores` | `PROFESOR` o `ADMIN` | Crea (pendiente si no es `ADMIN`) |
| PATCH | `/materias/:id`, `/profesores/:id` | `ADMIN` | Corrige nombre, aprueba |
| POST | `/materias/:id/fusionar` | `ADMIN` | Body: `{ destinoId }`. Reapunta relaciones y marca origen como fusionado |
| POST | `/profesores/:id/fusionar` | `ADMIN` | Igual para profesores |

El alta rÃ¡pida desde el formulario de carga usa `POST` y devuelve el catÃ¡logo creado. Antes, el cliente busca con `GET` para evitar duplicados.

## Documentos

| MÃ©todo | Ruta | Acceso | DescripciÃ³n |
|---|---|---|---|
| GET | `/documentos/buscar?q=&anioLectivo=&curso=&division=&limit=&offset=` | Todos | BÃºsqueda de texto libre (`05`) con filtros opcionales por año lectivo, curso y división. Devuelve resultados resumidos y `meta.total` |
| GET | `/documentos/:id` | Todos | Ficha completa: materias, cursos, profesores, palabras clave, archivos (sin URLs) |
| POST | `/documentos/borradores` | `PROFESOR` o `ADMIN` | Crea documento `PENDIENTE_CARGA` con metadatos y lista de archivos. Devuelve URLs de subida firmadas (o sesiÃ³n de Drive) |
| POST | `/documentos/:id/confirmar` | `PROFESOR` o `ADMIN` | Verifica archivos subidos y pasa a `ACTIVO`. Un `PROFESOR` solo puede confirmar borradores que creó |
| PATCH | `/documentos/:id` | `ADMIN` | Modifica metadatos, materias, cursos y profesores |
| POST | `/documentos/:id/archivos` | `ADMIN` | Agrega archivos (mismo flujo de dos pasos) |
| DELETE | `/documentos/:id/archivos/:archivoId` | `ADMIN` | Quita un archivo |
| GET | `/documentos/:id/archivos/:archivoId/descarga` | Todos | URL firmada de 5 minutos, o stream (Drive). Registra `DESCARGAR` |
| DELETE | `/documentos/:id` | `ADMIN` | Baja lÃ³gica |
| POST | `/documentos/:id/fusionar` | `ADMIN` | Body: `{ destinoId }` |
| POST | `/documentos/:id/marcar-revision` | Todos | Pasa a `EN_REVISION` con motivo |

ParÃ¡metros de `GET /documentos/buscar`:

| ParÃ¡metro | Regla |
|---|---|
| `q` | Opcional. Texto libre (ver `05`) |
| `anioLectivo` | Opcional. Entero entre 2000 y 2100 |
| `curso` | Opcional. `"1"` a `"6"` |
| `division` | Opcional. Texto, mÃ¡x. 10 caracteres (se recorta y normaliza a mayÃºsculas). **Requiere** `curso`; si se envÃ­a sin `curso` responde `400 VALIDATION_FAILED` |
| `limit` | Opcional. Default 20, mÃ¡ximo 50 |
| `offset` | Opcional. Default 0 |

Los filtros de curso/aÃ±o se combinan con AND con `q` y se evalÃºan sobre la misma fila de curso (`05`).

Listado de pendientes de revisiÃ³n: `GET /revision` (`ADMIN`) devuelve documentos `EN_REVISION`, materias y profesores con `pendienteRevision = true`.

### Cuerpo de alta de documento (`POST /documentos/borradores`)

Campos (validados con class-validator):

| Campo | Regla |
|---|---|
| `titulo` | 3 a 200 caracteres |
| `descripcion` | Opcional, mÃ¡ximo 1000 |
| `escuelaId` | UUID existente |
| `tipo` | Enum cerrado |
| `materiaIds` | Array de 1 o mÃ¡s UUID |
| `cursos` | Array de 1 o mÃ¡s `{ anioLectivo, anioCursada?, division? }`, sin duplicados. `division` requiere `anioCursada`; `division = null` con `anioCursada` informado significa todas las divisiones del curso |
| `profesorIds` | Array opcional de UUID |
| `palabrasClave` | Opcional. Array de hasta 15 textos (2 a 60 caracteres cada uno), sin duplicados por mayúscula/minúscula |
| `declaracionCatedra` | Debe ser `true` |
| `archivos` | Array de 1 a 10 `{ nombre, tamanioBytes, mimeType, sha256 }` |

## Usuarios (`ADMIN`)

| MÃ©todo | Ruta | DescripciÃ³n |
|---|---|---|
| GET | `/usuarios` | Listado |
| POST | `/usuarios` | Alta con rol y profesor asociado si corresponde |
| PATCH | `/usuarios/:id` | Cambia rol, activo, profesor asociado |
| POST | `/usuarios/:id/clave` | Restablece la clave (la nueva se devuelve una sola vez, o se define en el alta) |

## AuditorÃ­a (`ADMIN`)

| MÃ©todo | Ruta | DescripciÃ³n |
|---|---|---|
| GET | `/auditoria?entidad=&entidadId=&usuarioId=&desde=&hasta=&limit=&offset=` | Historial filtrable |

## Salud

| MÃ©todo | Ruta | Acceso | DescripciÃ³n |
|---|---|---|---|
| GET | `/api/health` | Público | Estado del servicio y de la base (`{ status, database }`). Sin datos internos |

## Errores de negocio

| HTTP | `code` | CuÃ¡ndo |
|---|---|---|
| 401 | `UNAUTHENTICATED` | Sin token o token vencido |
| 403 | `FORBIDDEN` | Rol sin permiso |
| 404 | `NOT_FOUND` | El recurso no existe o estÃ¡ eliminado (para no revelar eliminados a staff de mostrador) |
| 409 | `DUPLICATE_FILE` | El sha256 ya existe; incluye `documentoId` existente |
| 409 | `DUPLICATE_CATALOG` | Materia o profesor ya existe (con o sin tilde) |
| 413 | `FILE_TOO_LARGE` | Supera `UPLOAD_MAX_MB` |
| 415 | `UNSUPPORTED_TYPE` | Tipo no permitido |
| 422 | `SIGNATURE_MISMATCH` | La firma del archivo no coincide con su tipo |
| 422 | `VALIDATION_FAILED` | Campos invÃ¡lidos; detalle por campo |
| 422 | `UPLOAD_INCOMPLETE` | Al confirmar falta un archivo o el tamaÃ±o no coincide |

## PaginaciÃ³n y ordenamiento

- `limit` (default 20, mÃ¡ximo 50) y `offset`.
- `meta = { total, limit, offset }` en todos los listados.

## Cambios de contrato

Cualquier cambio de endpoint se refleja en Swagger en el mismo cambio (regla de RHPro). Un cambio incompatible requiere actualizar esta pÃ¡gina.
