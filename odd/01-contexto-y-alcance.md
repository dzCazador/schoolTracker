# 01 — Contexto y alcance

## Problema

La librería imprime y vende fotocopias de material que los profesores envían por WhatsApp o dejan en el local, casi siempre como PDF. Hoy los archivos se guardan en carpetas de Windows (`Fotocopias de Escuelas/<escuela>/<carpetas por materia>`). Cuando un alumno llega a buscar, encontrar el archivo correcto tarda mucho: los nombres son inconsistentes, la carpeta no siempre coincide con la materia y no hay forma de buscar por profesor o por año.

## Objetivo

Una aplicación web con dos pantallas principales:

1. **Buscar**: una sola caja de texto que encuentra documentos por cualquier parte de cualquier dato (profesor, materia, año, escuela, título o nombre de archivo).
2. **Cargar**: un formulario para subir archivos con sus datos. La usa la bibliotecaria hoy; más adelante la usan los profesores.

## Usuarios

| Usuario | Necesidad | Rol en la app |
|---|---|---|
| Bibliotecaria (dueña) | Encontrar y cargar rápido; administrar catálogos | `ADMIN` |
| Alumno (en el mostrador) | Que la bibliotecaria encuentre su fotocopia en segundos | Uso indirecto, desde la cuenta del kiosco (`ADMIN`) |
| Profesores | Subir sus materiales sin pasar por la librería | Cuenta compartida de profesores (`PROFESOR`, solo carga) |

## Objetivos medibles

- Encontrar un documento conocido en menos de 10 segundos desde que se abre la búsqueda.
- Un único campo de búsqueda, sin filtros obligatorios.
- Coincidencia parcial: "mat" encuentra "Matemática", "garcia" encuentra "García".
- Cargar un documento nuevo (metadatos + archivo) en menos de 1 minuto.
- Costo mensual de infraestructura: $0 en el plan gratuito, con sus límites documentados (`03`).

## Alcance v1

- Búsqueda de texto libre sobre documentos activos.
- Carga de uno o varios archivos por documento (PDF, DOCX, JPG, PNG).
- Descarga de archivos desde el resultado, con enlace temporal.
- Catálogos de escuelas, materias y profesores, con alta rápida desde el formulario.
- Login con dos cuentas compartidas: kiosco (`ADMIN`, corrige y administra) y profesores (`PROFESOR`, solo carga).
- Importación única de la carpeta actual (`10`), con revisión manual de los casos dudosos.
- Detección de duplicados exactos por hash.
- Registro de auditoría de altas, cambios y bajas.

## Fuera de alcance v1

- Impresión desde la app (regla RHPro: si algo se imprime, se descarga el archivo).
- Cobro, stock, facturación o pedidos de fotocopias.
- OCR o búsqueda dentro del contenido de los PDF. Se evalúa en fase 2 (`decisiones-abiertas.md`, punto 9).
- Conversión de DOCX a PDF.
- Notificaciones automáticas a profesores (WhatsApp, email).
- Tolerancia a errores de tipeo (fase 2, con `pg_trgm`).
- Versionado de archivos: reemplazar un archivo lo reemplaza, sin historial.
- Aplicación móvil nativa. La web debe verse bien en celular, pero no es un requisito de app.

## Glosario

| Término | Significado en esta app |
|---|---|
| Escuela | Institución: CPEM N° 31, EPET N° 26, EPEA N° 3, Jardín N° 67 |
| Materia | Asignatura (Matemática, Química, ESI, Lenguaje…). Catálogo propio, no carpeta |
| Profesor | Docente que envía el material. Un documento puede tener varios |
| Año lectivo | Año del calendario en que se dictó (2026). Campo `anioLectivo` |
| Año de cursada | Curso del alumno (1°, 2°, 3° A…). Campo `anioCursada`, opcional |
| Documento | Unidad de búsqueda: título + metadatos + uno o más archivos |
| Archivo | Archivo físico guardado (PDF, DOCX, imagen) asociado a un documento |
| Cátedra | Material que el profesor da a sus alumnos. Es el contenido que la app debe albergar |
| Dato sensible / no cátedra | CVs, fichas médicas, matrículas, nóminas de pagos, actas. No entran en la biblioteca (`02`, `07`) |

## Criterios de éxito de la fase 1

1. La bibliotecaria encuentra los 20 casos de prueba de `12-verificacion-y-criterios.md` sobre el corpus real importado.
2. Un profesor puede cargar un PDF desde el celular sin ayuda.
2. Ningún archivo es accesible sin sesión ni con un enlace caducado.
