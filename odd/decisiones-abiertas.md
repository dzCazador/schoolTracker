# Decisiones abiertas

Cada punto tiene un **default** que la spec ya usa. Si el usuario no cambia nada, se aplica el default. Los puntos marcados como prioritarios bloquean tareas concretas.

| # | DecisiÃ³n | Default | Alternativas | Bloquea |
|---|---|---|---|---|
| 1 | Â¿La bÃºsqueda exige login o es abierta en el mostrador? | Exige login (cuenta de kiosco `ADMIN`, compartida) | Abierta en la red del local; abierta en internet (no recomendado: archivos de cÃ¡tedra) | T-03, T-08 |
| 2 | Â¿DÃ³nde corre el backend? | Servicio Node gratuito tipo Render, con lÃ­mites verificados al desplegar | Vercel con adaptador (frÃ¡gil); VPS pago (sale del costo cero) | T-13 |
| 3 | RegiÃ³n de Supabase | La mÃ¡s cercana a Argentina disponible en el panel | â€” | T-13 |
| 4 | **Archivos sensibles** (CVs, fichas mÃ©dicas, matrÃ­cula, salarios, actas, entrevistas) | Sacarlos de la carpeta de trabajo a un archivo privado y no importarlos. La app no los acepta | Importarlos en un bucket separado con acceso solo de `ADMIN` (mÃ¡s riesgo y mÃ¡s complejidad) | T-11 (importaciÃ³n) |
| 5 | Filtros de bÃºsqueda: visibles u ocultos | Ocultos bajo "Filtros" | Solo la caja de texto; filtros siempre visibles | T-09 |
| 6 | Â¿Se generan tests automatizados? | No (estÃ¡ndar RHPro). VerificaciÃ³n con build, lint y checklist manual | Tests de backend (servicios de bÃºsqueda, permisos y normalizaciÃ³n) desde el inicio | T-01 |
| 7 | Cursos: formato | Curso `1` a `6` mÃ¡s divisiÃ³n libre (`A`, `F`, `T.M.`). Se muestran como "2Â° A" | Lista cerrada de divisiones; sin divisiÃ³n | T-02 |
| 8 | Alta de profesores y usuarios | Usuarios creados por el `ADMIN`; profesores sin cuenta hasta que se les asigne una | Autoregistro con cÃ³digo de invitaciÃ³n | T-03 |
| 9 | BÃºsqueda dentro del contenido de los PDF | Fuera de fase 1 | ExtracciÃ³n de texto (PDF con texto) en fase 2; OCR para escaneos | Fase 2 |
| 10 | **Almacenamiento de archivos** | Supabase Storage (bucket privado, URL firmada) | Google Drive con OAuth de la cuenta de la librerÃ­a (proxy de descarga; riesgo de token en modo Testing y dependencia de una cuenta personal); Google Drive con Unidad compartida (requiere Workspace pago) | T-05, T-13 |
| 11 | TamaÃ±o mÃ¡ximo por archivo | 50 MB | 25 MB; 100 MB (verificar lÃ­mites del servicio gratuito) | T-05 |
| 12 | DuraciÃ³n de la sesiÃ³n | 8 horas, sin renovaciÃ³n | 1 hora con renovaciÃ³n silenciosa | T-03 |
| 13 | InclusiÃ³n de "Pautas institucionales" | Importar como `INSTITUCIONAL` solo si la bibliotecaria confirma | Excluir | T-11 |
| 14 | Significado de "IFCA" en los nombres | Se guarda como texto buscable, sin campo propio | Campo de programa (requiere confirmar quÃ© es) | T-02 |

## Confirmaciones ya resueltas

- **Cuentas de acceso (punto 1):** dos cuentas compartidas. Kiosco (`ADMIN`): corrige, modifica, elimina y administra. Profesores (`PROFESOR`): solo carga, busca y descarga. Ver `07`.
- **AtribuciÃ³n de la cuenta de profesores:** decidida. No hay atribuciÃ³n por persona; el profesor del documento se registra en `DocumentTeacher`, y la correcciÃ³n la hace el kiosco.
- **Backend (punto 2): Render.** Render no tiene regiÃ³n en Argentina ni en SudamÃ©rica (opciones: Ohio, Virginia, Oregon, Frankfurt, Singapur). Ver punto de regiÃ³n abajo.
- **Pautas institucionales (punto 13): se importan** como documentos `INSTITUCIONAL` asociados a la **escuela**, sin materia ni aÃ±o lectivo ni curso. Reglas en `04` y `10`.

## Pendiente

- **RegiÃ³n:** Supabase en SÃ£o Paulo (`sa-east-1`), la mÃ¡s cercana a Argentina. Render en Virginia u Ohio, la mÃ¡s cercana a SudamÃ©rica que ofrece Render. Backend en EE. UU. y base en Brasil implican varios viajes de red por consulta; hay que medirlo. Alternativa: base en Virginia junto al backend.

- **Almacenamiento (punto 10): Supabase Storage**, bucket privado con URL firmada. Google Drive queda descartado para v1.
- **Unicidad de sha256 (decisiÃ³n de T-02): opciÃ³n A.** `DocumentFile.documentoEliminado` lo mantiene el servicio al cambiar el estado del documento, y un Ã­ndice Ãºnico parcial `WHERE NOT "documentoEliminado"` lo impone en la base. Pendiente de implementar en el schema (T-02 correctivo) antes de T-05.

- Un documento puede tener varias materias y varios cursos/aÃ±os. Resuelto (`04`).
- Documentos de una o varias materias y de uno o varios aÃ±os. Resuelto (`04`).
- Google Drive como almacenamiento. Viable, con las condiciones de `03`. Pendiente de elegir (punto 10).
- Base de datos: PostgreSQL de Supabase en lugar de SQLite. Motivo en `03`.
- Sin impresiÃ³n desde la app. Regla de RHPro aplicada.
- Idioma de la documentaciÃ³n: espaÃ±ol. Identificadores y commits en inglÃ©s.

## Riesgos que dependen de estas decisiones

- Si se elige Drive (punto 10) con la cuenta personal de la librerÃ­a, hay que contemplar que una pÃ©rdida o bloqueo de esa cuenta afecta a todo el corpus. El respaldo mensual fuera de Drive deja de ser opcional.
- Si se importan los sensibles (punto 4), el alcance de seguridad sube y la spec de `07` no alcanza: habrÃ­a que revisarla antes.
