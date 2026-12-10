# 04 — Modelo de datos

Entidades para PostgreSQL (Prisma). Nombres de tablas en inglés, nombres de dominio en español cuando son visibles para el usuario. Todas las tablas llevan `id` (UUID), `createdAt` y `updatedAt`.

## Principio: un documento tiene N materias y N cursos

Un mismo PDF puede servir a varias materias ("Lengua y Literatura" + "Arte") y a varios cursos o años ("2° A" + "2° B", o 2025 y 2026). Por eso materia, curso y año no son columnas del documento sino **relaciones**:

- `Document` N:N `Subject` (tabla `DocumentSubject`).
- `Document` N:N `DocumentCourse` (tabla `DocumentCourse`): cada fila es una combinación de año lectivo, curso y división.

No se intenta combinar materias con cursos (qué materia en qué curso). Cada relación se guarda por separado; la búsqueda cruza todas. Si una combinación exacta importa, queda como texto en la descripción.

## Entidades

### Escuela (`School`)

| Campo | Tipo | Reglas |
|---|---|---|
| `nombre` | texto | Obligatorio. Ej.: "CPEM N° 31" |
| `sigla` | texto | Obligatorio, único. Ej.: "CPEM 31". Se busca también por sigla |
| `activa` | booleano | Default `true` |

Carga inicial: CPEM N° 31, EPET N° 26, EPEA N° 3, Jardín N° 67. Solo `ADMIN` agrega escuelas.

### Materia (`Subject`)

| Campo | Tipo | Reglas |
|---|---|---|
| `nombre` | texto | Obligatorio |
| `nombreNormalizado` | texto | Derivado (`05`). Único |
| `pendienteRevision` | booleano | `true` si la creó un usuario no `ADMIN` desde el formulario de carga |

Las materias son globales (no por escuela). Ej.: "Matemática" sirve para varias escuelas.

### Profesor (`Teacher`)

| Campo | Tipo | Reglas |
|---|---|---|
| `nombre` | texto | Opcional |
| `apellido` | texto | Obligatorio |
| `nombreNormalizado` | texto | Derivado. Único junto con el apellido normalizado (evita duplicados por tilde o mayúscula) |
| `pendienteRevision` | booleano | Igual que en materia |

Relación con escuelas: un profesor puede dar clase en varias escuelas (`TeacherSchool`, N:N). Se usa para filtrar y sugerir, no para restringir la carga.

### Documento (`Document`)

| Campo | Tipo | Reglas |
|---|---|---|
| `titulo` | texto | Obligatorio, 3 a 200 caracteres |
| `descripcion` | texto | Opcional, hasta 1000 caracteres |
| `escuelaId` | FK `School` | Obligatorio |
| `tipo` | enum | `FOTOCOPIA`, `TRABAJO_PRACTICO`, `PROPUESTA`, `CRONOGRAMA`, `INSTITUCIONAL`, `OTRO` |
| `estado` | enum | `PENDIENTE_CARGA`, `ACTIVO`, `EN_REVISION`, `ELIMINADO` |
| `declaracionCatedra` | booleano | `true` cuando el uploader confirma que es material de cátedra (`07`) |
| `palabrasClave` | texto[] | Opcional. Hasta 15 ítems, cada uno de 2 a 60 caracteres (recortados, sin duplicados por mayúscula/minúscula). Se indexa en `searchText` (`05`) |
| `searchText` | texto | Derivado y mantenido por el servicio (`05`). Indexado |
| `creadoPorId` | FK `User` | Obligatorio |
| `actualizadoPorId` | FK `User` | Obligatorio |

Relaciones:
- `Document` N:N `Subject` mediante `DocumentSubject` (`documentoId`, `materiaId`). Un documento en estado `ACTIVO` tiene **al menos una** materia. Un documento `PENDIENTE_CARGA` o `EN_REVISION` puede tener cero.
- `Document` N:N `Teacher` mediante `DocumentTeacher`. Cero o más profesores: un material sin firma se permite.
- `Document` 1:N `DocumentCourse`. Al menos una fila en `ACTIVO`, con las mismas reglas de estado que materias.

### Curso del documento (`DocumentCourse`)

Cada fila es una combinación de año y curso a la que sirve el documento.

| Campo | Tipo | Reglas |
|---|---|---|
| `documentoId` | FK `Document` | Obligatorio |
| `anioLectivo` | entero | Obligatorio, entre 2000 y año actual + 1 |
| `anioCursada` | texto | Opcional. Valores: `1`, `2`, `3`, `4`, `5`, `6`. Se muestra como "1°" a "6°". `null` = la fila es solo por año lectivo (sin curso) |
| `division` | texto | Opcional. Ej.: "A", "B". Se normaliza a mayúsculas, máximo 10 caracteres. `null` en una fila con `anioCursada` = aplica a **todas las divisiones** de ese curso |

Reglas:
- Un documento puede tener varias filas: "2026 · 2° A", "2026 · 2° B", "2025 · 2° A".
- Un documento puede tener solo `anioLectivo` sin curso (ej.: una propuesta general de 2026).
- `division` requiere `anioCursada`: no se permite indicar una división sin indicar el año de cursada (la validación rechaza el dato con `VALIDATION_FAILED`).
- `division = null` con `anioCursada` informado significa "todas las divisiones" de ese curso (ej.: "todos los 1ros"). Una división concreta (ej.: "B") significa solo esa división.
- Sin filas duplicadas exactas (mismo año, curso y división) para el mismo documento.

### Archivo del documento (`DocumentFile`)

| Campo | Tipo | Reglas |
|---|---|---|
| `documentoId` | FK `Document` | Obligatorio |
| `nombreOriginal` | texto | Nombre tal cual llegó (encoding corregido si aplica) |
| `claveStorage` | texto | Única. Formato `docs/<documentoId>/<uuid>.<ext>`. **Nunca** usa el nombre original. Con Google Drive guarda el `fileId` (`03`) |
| `proveedorStorage` | enum | `SUPABASE` o `GOOGLE_DRIVE`. Permite migrar entre adaptadores |
| `mimeType` | texto | Validado por firma de archivo (`06`) |
| `tamanioBytes` | entero | Obligatorio |
| `sha256` | texto (64) | Obligatorio. Único entre archivos de documentos no eliminados |
| `documentoEliminado` | booleano | Default `false`. Lo mantiene el servicio en la misma transacción que cambia `Document.estado` a `ELIMINADO` (y lo revierte si se restaura). Existe para que el índice único parcial sea expresable en PostgreSQL, que no admite subconsultas en el predicado |
| `orden` | entero | Orden en que se muestran |

### Usuario (`User`)

| Campo | Tipo | Reglas |
|---|---|---|
| `usuario` | texto | Único, minúsculas, sin espacios |
| `claveHash` | texto | argon2id. Nunca se devuelve por la API |
| `rol` | enum | `ADMIN` (cuenta del kiosco), `PROFESOR` (cuenta de profesores, solo carga) |
| `profesorId` | FK `Teacher`, opcional | No se usa para atribución: las cuentas son compartidas (ver `07`) |
| `activo` | booleano | Default `true` |
| `ultimoLoginAt` | fecha | Opcional |

### Auditoría (`AuditLog`)

| Campo | Tipo | Reglas |
|---|---|---|
| `usuarioId` | FK `User` | Quién actuó |
| `accion` | enum | `CREAR`, `MODIFICAR`, `ELIMINAR`, `DESCARGAR`, `LOGIN`, `FUSIONAR` |
| `entidad` | texto | `Document`, `Teacher`, `Subject`, `User`, `School` |
| `entidadId` | texto | Id afectado |
| `detalle` | JSON | Solo campos cambiados y valores anteriores. Sin contenido de archivos, sin URLs firmadas ni tokens |
| `creadoAt` | fecha | Obligatorio |

### Importación (`ImportRun`)

Registro de cada ejecución de la importación (`10`): fecha, modo (`dry-run` o `apply`), cantidad por decisión, ruta del reporte. Evita reimportar por error.

## Índices

| Tabla | Índice | Motivo |
|---|---|---|
| `Document` | `searchText` (GIN con `pg_trgm`, o btree si no se usa trigram) | Búsqueda por substring (`05`) |
| `Document` | `estado`, `escuelaId` | La búsqueda excluye `ELIMINADO` y `PENDIENTE_CARGA` |
| `DocumentCourse` | `(anioLectivo, anioCursada)` | Filtros opcionales |
| `DocumentFile` | `sha256` único parcial `WHERE NOT "documentoEliminado"`, creado con SQL manual en la migración | Deduplicación (decisión A, ver `decisiones-abiertas.md`) |
| `DocumentSubject`, `DocumentTeacher` | clave primaria compuesta + índice por el otro lado | Consultas en ambos sentidos |
| `Subject` / `Teacher` | `nombreNormalizado` único | Evita duplicados en el alta rápida |
| `AuditLog` | `(entidad, entidadId)` y `creadoAt` | Historial |

## Borrado y estados

- Eliminar un documento es **baja lógica**: `estado = ELIMINADO`. Solo `ADMIN`.
- Archivos eliminados: purga del storage 30 días después (job en `11`). Mientras tanto el hash bloquea reingresos.
- Materias y profesores con documentos no se borran: se **fusionan** (`08`). Al fusionar, las relaciones N:N se reapuntan y se eliminan duplicados de la tabla de unión.

## Documentos institucionales

Un documento `tipo = INSTITUCIONAL` (ej.: «Pautas institucionales 2025») pertenece a la **escuela**, no a una materia ni a un año. Reglas:

- `escuelaId` sigue siendo obligatorio.
- No requiere `DocumentSubject` ni `DocumentCourse`. Para cualquier otro tipo, el estado `ACTIVO` exige al menos una materia y al menos un curso (regla de servicio; un `CHECK` en la base queda como refuerzo opcional).
- Aparece en la búsqueda por escuela, por título y por tipo («institucional»), igual que el resto.

## Datos que NO se guardan

- Contenido de los PDF (no hay OCR en v1).
- Datos personales de alumnos (nombre, DNI, dirección, salud).
- Contraseñas en claro, tokens de sesión, URLs firmadas, credenciales de Google.
