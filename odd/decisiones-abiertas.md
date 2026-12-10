# Decisiones abiertas

Cada punto tiene un **default** que la spec ya usa. Si el usuario no cambia nada, se aplica el default. Los puntos marcados como prioritarios bloquean tareas concretas.

| # | Decisión | Default | Alternativas | Bloquea |
|---|---|---|---|---|
| 1 | ¿La búsqueda exige login o es abierta en el mostrador? | Exige login (cuenta de kiosco `ADMIN`, compartida) | Abierta en la red del local; abierta en internet (no recomendado: archivos de cátedra) | T-03, T-08 |
| 2 | ¿Dónde corre el backend? | Servicio Node gratuito tipo Render, con límites verificados al desplegar | Vercel con adaptador (frágil); VPS pago (sale del costo cero) | T-13 |
| 3 | Región de Supabase | La más cercana a Argentina disponible en el panel | — | T-13 |
| 4 | **Archivos sensibles** (CVs, fichas médicas, matrícula, salarios, actas, entrevistas) | Sacarlos de la carpeta de trabajo a un archivo privado y no importarlos. La app no los acepta | Importarlos en un bucket separado con acceso solo de `ADMIN` (más riesgo y más complejidad) | T-11 (importación) |
| 5 | Filtros de búsqueda: visibles u ocultos | Ocultos bajo "Filtros" | Solo la caja de texto; filtros siempre visibles | T-09 |
| 6 | ¿Se generan tests automatizados? | No (estándar RHPro). Verificación con build, lint y checklist manual | Tests de backend (servicios de búsqueda, permisos y normalización) desde el inicio | T-01 |
| 7 | Cursos: formato | Curso `1` a `6` más división libre (`A`, `F`, `T.M.`). Se muestran como "2° A" | Lista cerrada de divisiones; sin división | T-02 |
| 8 | Alta de profesores y usuarios | Usuarios creados por el `ADMIN`; profesores sin cuenta hasta que se les asigne una | Autoregistro con código de invitación | T-03 |
| 9 | Búsqueda dentro del contenido de los PDF | Fuera de fase 1 | Extracción de texto (PDF con texto) en fase 2; OCR para escaneos | Fase 2 |
| 10 | **Almacenamiento de archivos** | Supabase Storage (bucket privado, URL firmada) | Google Drive con OAuth de la cuenta de la librería (proxy de descarga; riesgo de token en modo Testing y dependencia de una cuenta personal); Google Drive con Unidad compartida (requiere Workspace pago) | T-05, T-13 |
| 11 | Tamaño máximo por archivo | 50 MB | 25 MB; 100 MB (verificar límites del servicio gratuito) | T-05 |
| 12 | Duración de la sesión | 8 horas, sin renovación | 1 hora con renovación silenciosa | T-03 |
| 13 | Inclusión de "Pautas institucionales" | Importar como `INSTITUCIONAL` solo si la bibliotecaria confirma | Excluir | T-11 |
| 14 | Significado de "IFCA" en los nombres | Se guarda como texto buscable, sin campo propio | Campo de programa (requiere confirmar qué es) | T-02 |
| 15 | División vacía y filtros por curso/división | Confirmado por usuario: división vacía = todas las divisiones del curso; filtros estructurados por año lectivo, curso y división en búsqueda | — | T-02, T-05, T-09 |
| 16 | Despliegue y forma de entrega | Confirmado por usuario: un solo servicio en Render (API + frontend estático exportado por Next); la ficha usa `/documentos?id=<uuid>` (sin segmento dinámico). Vercel descartado. | Frontend separado en Vercel | T-08, T-10, T-13 |
| 17 | Palabras clave del documento | Confirmado por usuario: campo manual (hasta 15), indexado en la búsqueda; sugerencias desde la primera página solo si el PDF tiene texto, sin OCR (pendiente medir corpus) | Extracción automática en v1; OCR | T-05, T-06, T-09, T-10 |
| 18 | Confirmación de cargas | Confirmado por usuario: PROFESOR y ADMIN pueden confirmar; el ADMIN puede dar de baja o deshabilitar después. Un PROFESOR solo confirma borradores que creó | Solo ADMIN confirma | T-05, T-08 |
| 19 | Autocompletado del formulario de carga | Confirmado por usuario: al elegir un PDF se completan solos los campos inferibles (título, tipo, escuela, materias, año/curso/división, profesores, palabras clave) desde el nombre del archivo y el texto de la primera página; lo que no se puede inferir queda vacío para el usuario. Se procesa en el navegador con `pdfjs-dist`, sin OCR y sin enviar texto al servidor. Lo inferido es editable y nunca pisa lo que el usuario ya escribió | Solo sugerir título; autocompletado en servidor | `06`, `09`, `10` |
| 20 | Respaldos y mantenimiento | Descartado por decisión del usuario: no se implementan respaldos en esta versión. Riesgo aceptado: sin export periódico, la pérdida o corrupción de la base o del bucket privado no es recuperable | Export semanal + copia de archivos + prueba de restauración | T-14 |

## Confirmaciones ya resueltas

- **Cuentas de acceso (punto 1):** dos cuentas compartidas. Kiosco (`ADMIN`): corrige, modifica, elimina y administra. Profesores (`PROFESOR`): solo carga, busca y descarga. Ver `07`.
- **Atribución de la cuenta de profesores:** decidida. No hay atribución por persona; el profesor del documento se registra en `DocumentTeacher`, y la corrección la hace el kiosco.
- **Backend (punto 2): Render.** Render no tiene región en Argentina ni en Sudamérica (opciones: Ohio, Virginia, Oregon, Frankfurt, Singapur). Ver punto de región abajo.
- **Pautas institucionales (punto 13): se importan** como documentos `INSTITUCIONAL` asociados a la **escuela**, sin materia ni año lectivo ni curso. Reglas en `04` y `10`.

## Pendiente

- **Región (decidida):** Oregon para base (Supabase `us-west-2`) y backend (Render). El proyecto fue creado por el usuario.

- **Almacenamiento (punto 10): Supabase Storage**, bucket privado con URL firmada. Google Drive queda descartado para v1.
- **Unicidad de sha256 (decisión de T-02): opción A.** `DocumentFile.documentoEliminado` lo mantiene el servicio al cambiar el estado del documento, y un índice único parcial `WHERE NOT "documentoEliminado"` lo impone en la base. Pendiente de implementar en el schema (T-02 correctivo) antes de T-05.

- Un documento puede tener varias materias y varios cursos/años. Resuelto (`04`).
- Documentos de una o varias materias y de uno o varios años. Resuelto (`04`).
- Google Drive como almacenamiento. Viable, con las condiciones de `03`. Pendiente de elegir (punto 10).
- Base de datos: PostgreSQL de Supabase en lugar de SQLite. Motivo en `03`.
- Sin impresión desde la app. Regla de RHPro aplicada.
- Idioma de la documentación: español. Identificadores y commits en inglés.

## Riesgos que dependen de estas decisiones

- Si se elige Drive (punto 10) con la cuenta personal de la librería, hay que contemplar que una pérdida o bloqueo de esa cuenta afecta a todo el corpus. El respaldo mensual fuera de Drive deja de ser opcional.
- Si se importan los sensibles (punto 4), el alcance de seguridad sube y la spec de `07` no alcanza: habría que revisarla antes.

## Cierre por defaults (confirmado por usuario)

Se aplican los defaults de la tabla. Estado real contra la implementación:

| # | Decisión final | Estado |
|---|---|---|
| 1 | Login obligatorio (cuentas compartidas ADMIN y PROFESOR) | Implementado (T-03) |
| 2 | Backend en Render (servicio Node gratuito) | Implementado y desplegado (T-13) |
| 3 | Supabase en Oregon `us-west-2` | Proyecto existente. El default pedía la región más cercana a Argentina (São Paulo), pero el proyecto ya fue creado en Oregon y no se puede mover de región sin recrearlo. Se mantiene Oregon |
| 4 | Sensibles fuera de la importación; la app no los acepta | Implementado (exclusiones en T-11) |
| 5 | Filtros ocultos bajo "Filtros" | Implementado (T-09) |
| 6 | Sin tests automatizados generados; verificación con build, lint y checklist | Vigente (`12`) |
| 7 | Curso 1 a 6 con división libre, mostrado como "2° A" | Implementado (T-02, T-06) |
| 8 | Usuarios creados por ADMIN; profesores sin cuenta propia (cuentas compartidas) | Implementado (T-03, T-12) |
| 9 | Búsqueda dentro de PDF fuera de fase 1 | Fuera de alcance, sin cambios |
| 10 | Supabase Storage, bucket privado, URL firmada | Implementado (T-05, T-07) |
| 11 | Tamaño máximo por archivo: **50 MB** | Aplicado por decisión del usuario (sobre el default). Configurable con `UPLOAD_MAX_MB` (default 50). Recordar actualizar la variable en Render; el bucket no tiene límite propio y Supabase Free admite hasta 50 MB por objeto |
| 12 | Sesión de 8 horas sin renovación | Implementado (`JWT_EXPIRES_IN=8h`) |
| 13 | Pautas institucionales importadas como INSTITUCIONAL, asociadas a la escuela | Aplicado (confirmado en "Confirmaciones ya resueltas") |
| 14 | IFCA como texto buscable, sin campo propio | Implementado |
| 15 | División vacía = todas las divisiones; filtros estructurados | Implementado (T-02, T-09) |
| 16 | Un servicio en Render; ficha `/documentos?id=` | Implementado (T-08, T-10, T-13) |
| 17 | Palabras clave manuales (máx. 15), indexadas; sugerencias sin OCR | Implementado (T-10, T-17) |
| 18 | PROFESOR y ADMIN confirman; PROFESOR solo confirma lo que creó | Implementado (T-05) |
| 19 | Autocompletado en el navegador con `pdfjs-dist`, sin OCR | Implementado (T-17) |
| 20 | Sin respaldos (riesgo aceptado) | Cancelado (T-14) |

Pendiente que sí queda abierto y no es una decisión: T-18 (acciones de administración en la ficha) y el smoke de navegador de T-05, T-10 y T-15.
