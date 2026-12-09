# Decisiones abiertas

Cada punto tiene un **default** que la spec ya usa. Si el usuario no cambia nada, se aplica el default. Los puntos marcados como prioritarios bloquean tareas concretas.

| # | Decisión | Default | Alternativas | Bloquea |
|---|---|---|---|---|
| 1 | ¿La búsqueda exige login o es abierta en el mostrador? | Exige login (cuenta `MOSTRADOR` compartida en el local) | Abierta en la red del local; abierta en internet (no recomendado: archivos de cátedra) | T-03, T-08 |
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

## Confirmaciones ya resueltas

- **Cuentas de acceso (punto 1):** hay dos cuentas compartidas: una para el kiosco (rol `MOSTRADOR`, busca y descarga) y una para profesores. La cuenta de profesores **queda pendiente de definir cómo se atribuyen los documentos**, porque el modelo actual asume una cuenta por profesor (ver «Pendiente» abajo).
- **Backend (punto 2): Render.** Render no tiene región en Argentina ni en Sudamérica (opciones: Ohio, Virginia, Oregon, Frankfurt, Singapur). Ver punto de región abajo.
- **Pautas institucionales (punto 13): se importan** como documentos `INSTITUCIONAL` asociados a la **escuela**, sin materia ni año lectivo ni curso. Reglas en `04` y `10`.

## Pendiente

- **Cuenta compartida de profesores:** con una sola cuenta, `creadoPorId` ya no identifica al profesor, y no se puede limitar la edición a «lo propio» sin otra forma de atribución. Opciones a elegir: (a) la cuenta de profesores puede editar cualquier documento cargado por esa cuenta, y el profesor se indica con `DocumentTeacher`; (b) un login por profesor con su propia cuenta; (c) la cuenta compartida solo carga, y el admin revisa y publica.
- **Región:** Supabase en São Paulo (`sa-east-1`), la más cercana a Argentina. Render en Virginia u Ohio, la más cercana a Sudamérica que ofrece Render. Backend en EE. UU. y base en Brasil implican varios viajes de red por consulta; hay que medirlo. Alternativa: base en Virginia junto al backend.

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
