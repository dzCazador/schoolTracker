# 05 — Búsqueda

## Regla de producto

Una sola caja de texto. Sin filtros obligatorios. Busca por **cualquier parte** de cualquier dato del documento. Escribir una palabra o varias separadas por espacio.

## Qué se busca

Cada documento tiene un campo derivado `searchText` que concatena, normalizado:

| Origen | Ejemplo |
|---|---|
| Título y descripción | "Propuesta fortalecimiento" |
| Todas las materias del documento | "Lengua y Literatura", "Arte" |
| Todos los profesores (nombre y apellido) | "Chamorro", "Peralta" |
| Escuela (nombre y sigla) | "CPEM 31", "CPEM N° 31" |
| Año lectivo y cursos (todas las filas) | "2026", "2° A", "2 A", "todas las divisiones" |
| Tipo | "trabajo práctico" |
| Nombre original de cada archivo | "IFCA 2A 2026 matematica" |
| Palabras clave del documento | "Geometría", "funciones" |

Por eso buscar `2026 mat` encuentra un documento de Matemática de 2026 aunque el título no diga nada de eso.

Las palabras clave se cargan a mano. La extracción automática de sugerencias desde la primera página es una decisión separada y pendiente (solo si el PDF tiene texto; los PDF escaneados nunca pasan por OCR).

## Normalización (aplicada igual al guardar y al buscar)

1. Pasar a minúsculas.
2. Quitar acentos y diéresis (NFD y eliminar marcas diacríticas): `García` → `garcia`, `producción` → `produccion`.
3. Reemplazar `ñ` por `n`.
4. Quitar símbolos de ordinal y puntuación en el índice: `°`, `º`, `ª`, `.`, `-`, `_` pasan a espacio. Así `2°A`, `2 A` y `2a` son equivalentes en el texto.
5. Colapsar espacios y recortar.
6. Números de curso también se indexan como forma corta: `2° A` se guarda como `2 a` y además `2do`, `segundo` no se indexan en v1 (fuera de alcance; ver punto de fase 2).

La misma normalización se aplica a la consulta del usuario.

## Reglas de coincidencia

- **Substring en cualquier parte**: el token `mat` coincide con "Matemática", "matematicas" y "cuadernillo mat".
- **Varias palabras = todas deben aparecer** (AND entre tokens). El orden no importa. `garcia 2026` → documentos con "garcia" **y** "2026".
- **Dentro de un token, cualquier campo sirve** (OR entre campos). `lengua` puede aparecer en el título o en la materia.
- **Sin distinción de mayúsculas, acentos ni signos.** `Ciencias Sociales`, `ciencias sociales` y `CIENCIAS-SOCIALES` son iguales.
- **Token de un carácter**: se admite, pero con un mínimo de 1 carácter; con un solo carácter se muestran solo los primeros 50 resultados ordenados por relevancia.
- Búsqueda vacía: se muestran los 20 documentos más recientes (`updatedAt` descendente), para que la pantalla no quede en blanco.

## Orden de resultados

1. Coincidencia en el **título** que empieza con el primer token.
2. Coincidencia en el título.
3. Coincidencia en materia o profesor.
4. Resto de coincidencias.
5. Desempate: año lectivo más reciente, luego `updatedAt` descendente.

## Paginación

- `limit` por defecto 20, máximo 50.
- `offset` para paginar. La respuesta incluye `meta.total`.

## Filtros opcionales (no obligatorios)

Existe un botón "Filtros" colapsado con escuela, año lectivo, curso y división. Está fuera del camino principal: la búsqueda funciona sin ellos. Los filtros se combinan con AND con la caja de texto. Si la bibliotecaria prefiere solo la caja, se oculta (`decisiones-abiertas.md`, punto 5).

Parámetros (todos opcionales, combinables con `q`):

- `anioLectivo` (entero, 2000..2100).
- `curso` (string `"1"`..`"6"`).
- `division` (string, máx. 10, se normaliza a mayúsculas y se recorta). Requiere `curso`; si se envía `division` sin `curso` la API responde `400 VALIDATION_FAILED`.

Semántica de coincidencia (se evalúa sobre la **misma fila** de `DocumentCourse` del documento):

- Solo `anioLectivo`: coincide alguna fila con `anioLectivo = X`.
- Solo `curso`: coincide alguna fila con `anioCursada = N` (cualquier división, incluida `null` = todas las divisiones).
- `curso` + `division = X`: coincide alguna fila con `anioCursada = N` y (`division = X` **o** `division IS NULL`). Así un documento cargado como "todos los 1ros" aparece al filtrar por 1° B.
- `anioLectivo` + `curso` (+ `division`): todas las condiciones se aplican sobre la misma fila.

Notas:

- Si la consulta completa es solo curso y división (`2 a`, `2a`, `2° A`), la búsqueda la interpreta como filtro de curso: devuelve los documentos de ese curso y esa división, incluidos los cargados como "todas las divisiones" (`division = null`), igual que el filtro estructurado. Sin esta regla, los tokens de un carácter (`2`, `a`) coinciden por substring con casi todo el corpus.
- Los documentos con `division = null` (todas las divisiones) indexan el texto `todas las divisiones` en `searchText`, por lo que escribir `todas` o `todas las divisiones` en la caja sí los encuentra.

## Implementación (guía, no código)

- Índice sobre `searchText`. Con corpus de algunos miles de documentos, un `ILIKE` por token con `pg_trgm` basta.
- Cada token se convierte en una condición `searchText contiene token`; las condiciones se unen con AND.
- Los documentos `ELIMINADO` y `PENDIENTE_CARGA` nunca aparecen.
- `searchText` se recalcula en el mismo servicio que guarda materias, profesores, cursos, escuela o archivos, y en el mismo paso transaccional. Si cambia un nombre de materia, se recalculan los documentos afectados.
- Meta objetivo: p95 menor a 300 ms con 5 000 documentos.

## Fase 2 (no ahora)

- Tolerancia a errores de tipeo (similitud con `pg_trgm`): "matematca" → "matemática".
- Sinónimos de curso: "segundo", "2do", "2°".
- Búsqueda dentro del contenido de los PDF (OCR o extracción de texto).

## Casos de prueba de búsqueda

Se usan en la verificación (`12`). Cada caso se evalúa contra el corpus importado.

| Consulta | Debe encontrar |
|---|---|
| `mat` | Documentos de Matemática y de "matematica e informatica" |
| `garcia` | Documentos del profesor García (escrito con tilde en el archivo) |
| `2026` | Todos los documentos de año lectivo 2026 |
| `2a` | Documentos con curso 2° A (también `2° A`, `2 A`) |
| `cpem` | Todos los documentos de CPEM N° 31 |
| `quimica` | Química, sin importar la tilde del archivo |
| `lengua 2026` | Lengua de 2026 (AND) |
| `ingles` | IFCA 4 Ingles |
| `chamorro` | Documentos de ciencias naturales de los profes Chamorro |
| `propuesta` | Documentos con "Propuesta" en el título o en el nombre de archivo |
| `zzzz` | Lista vacía con mensaje "No hay resultados" |
