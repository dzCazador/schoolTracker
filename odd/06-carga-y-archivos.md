# 06 — Carga y archivos

## Formatos y límites

| Regla | Valor |
|---|---|
| Tipos permitidos | PDF, DOCX, JPG/JPEG, PNG |
| Tamaño máximo por archivo | 50 MB (configurable, `UPLOAD_MAX_MB`, default 50) |
| Archivos por documento | Hasta 10 |
| Validación | Por **firma de archivo** (bytes iniciales), no solo por extensión |

Firmas esperadas:

| Tipo | Inicio de bytes |
|---|---|
| PDF | `%PDF` |
| DOCX | `PK` (contenedor ZIP) y entrada `word/document.xml` |
| JPG | `FF D8 FF` |
| PNG | `89 50 4E 47` |

Si la firma no coincide con la extensión, se rechaza con `422 SIGNATURE_MISMATCH`.

## Nombres y claves

- La clave en el storage nunca contiene el nombre original: `docs/<documentoId>/<uuid>.<ext>`. Los nombres con tildes, `ñ` o caracteres raros no rompen nada.
- El nombre original se guarda como metadato (`nombreOriginal`) y se usa en la descarga como nombre de archivo.
- El título sugerido sale del nombre del primer archivo, limpiado: sin extensión, guiones bajos a espacios, espacios colapsados. Siempre editable.

## Flujo de subida (dos pasos, sin pasar archivos por la API)

Los archivos van directo al almacenamiento. Así la API no carga con binarios grandes y no depende de límites de body del hosting (`03`).

1. **Crear borrador**: el formulario envía metadatos y la lista de archivos (nombre, tamaño, tipo, sha256 calculado en el navegador con Web Crypto).
   - La API valida metadatos, rechaza tipos y tamaños no permitidos, y verifica si algún sha256 ya existe.
   - Si existe: `409 DUPLICATE_FILE` con el id del documento existente. El formulario muestra el enlace y no sube nada.
   - Si no existe: crea el documento en `PENDIENTE_CARGA` y devuelve, por archivo, una **URL de subida firmada** de vida corta (10 minutos).
2. **Subir**: el navegador sube cada archivo a esa URL con progreso visible por archivo. Fallos parciales no bloquean a los demás.
3. **Confirmar**: el navegador llama a `confirmar`. La API comprueba que el objeto existe, que el tamaño coincide, que la firma es válida (lee los primeros bytes) y que el sha256 sigue sin duplicar. Si todo está bien, el documento pasa a `ACTIVO` y entra a la búsqueda. La confirmación de un profesor activa el documento directamente; el ADMIN puede deshabilitarlo o eliminarlo después.

Si el usuario cierra la pestaña a mitad de camino, el documento queda en `PENDIENTE_CARGA`. Un job de limpieza (diario) borra borradores de más de 24 horas y sus objetos huérfanos.

### Variante Google Drive

Con el adaptador de Drive, `iniciarSubida` devuelve una sesión reanudable de Drive creada por el backend. La URL de sesión es una credencial temporal y solo se entrega al usuario autenticado. Si el backend no puede conceder eso, la alternativa es que el navegador suba al backend, que reenvía a Drive en stream. Esa alternativa obliga a que el backend acepte bodies grandes (no aplica al diseño elegido de subida directa).

## Metadatos del documento al cargar

Obligatorios:
- **Título**.
- **Escuela** (una).
- **Materias**: una o más. Selector con búsqueda; permite crear una nueva en el momento.
- **Cursos**: una o más filas. Cada fila tiene año lectivo, curso (opcional) y división (opcional). Dejar la división vacía significa "todas las divisiones" de ese curso. Por defecto la primera fila trae el año actual.
- **Tipo**.
- **Declaración de cátedra** (checkbox, ver `07`).

Opcionales:
- **Profesores**: cero o más, con selector que permite crear uno nuevo.
- **Descripción**.

### Cómo se crean catálogos desde el formulario

- Un `PROFESOR` que crea una materia o profesor nuevo lo guarda con `pendienteRevision = true`.
- Un `ADMIN` lo crea ya aprobado.
- Antes de crear, el selector busca por nombre normalizado. Si el texto ya existe (con o sin tilde), no se crea otro: se sugiere el existente.
- Las entradas pendientes aparecen en la cola de revisión (`09`), donde el admin las aprueba o las fusiona.

## Autocompletado desde el título y la primera página

Al elegir un archivo PDF, el formulario intenta completar solo lo que se puede inferir con confianza del **nombre del archivo** y del **texto de la primera página**; el resto queda vacío para que lo complete el usuario.

- **Solo PDF con capa de texto.** Si el PDF es un escaneo (sin texto) no se procesa: nunca se hace OCR. La extracción ocurre en el navegador con `pdfjs-dist` y no sube texto al servidor.
- **Qué se intenta inferir** (cada campo por separado; si no hay confianza, no se completa):
  - **Título**: nombre del archivo sin extensión, guiones bajos a espacios y encoding corregido.
  - **Tipo**: por palabras clave (`propuesta` → PROPUESTA; `tp`/`trabajo practico`/`practico` → TRABAJO_PRACTICO; `cronograma` → CRONOGRAMA; `pauta` → INSTITUCIONAL; si no hay certeza, se deja FOTOCOPIA).
  - **Escuela**: si el nombre o el texto coincide con la sigla o el nombre de una escuela conocida.
  - **Materias**: si el texto coincide (sin distinguir tildes) con materias del catálogo; se proponen como selección, no se crean materias nuevas automáticamente.
  - **Año lectivo** y **curso/división**: patrones `20\d{2}` y `1`–`6` con sufijos (`1ro`, `2°`, `3er`, letra de división). División ausente con curso presente = "todas las divisiones".
  - **Profesores**: patrones `profe X`, `profes X y Y`, `profesor X`; se mapean al catálogo existente, sin crear nuevos.
  - **Palabras clave**: además de las del título, las más frecuentes de la primera página (hasta 10), como sugerencias para aceptar o descartar.
- **Cómo se muestra**: lo inferido se precarga como valor editable; se indica qué campos se completaron automáticamente y se puede limpiar con un botón "Quitar autocompletado". Nunca se pisa un valor que el usuario ya haya escrito.
- **Privacidad**: el texto de la primera página se usa solo en memoria del navegador para sugerir; no se persiste ni se envía a ningún servicio.

## Reemplazo y modificación

- Editar metadatos, agregar o quitar archivos: solo `ADMIN` (cuenta del kiosco). La cuenta de profesores no corrige lo que cargó; si hay un error, lo corrige el kiosco.
- Agregar archivo: mismo flujo de subida, sobre un documento existente.
- Quitar archivo: se marca el `DocumentFile` como eliminado y su sha256 queda liberado. Se purga del storage con el job de 30 días.
- Reemplazar un archivo es quitar uno y agregar otro. **No hay versionado en v1.**

## Eliminación

- Solo `ADMIN`. Baja lógica (`estado = ELIMINADO`). Confirmación con `AlertDialog` que muestra título y cantidad de archivos.
- El documento deja de aparecer en la búsqueda de inmediato y se audita.

## Duplicados

- Mismo sha256 = mismo archivo, aunque tenga otro nombre. Se bloquea la carga y se muestra el documento existente.
- Mismo título con archivo distinto no se bloquea: puede ser otra versión. Se muestra un aviso "ya existe un documento con este título" para que el usuario decida.
- Un `ADMIN` puede fusionar dos documentos (mismo contenido, metadatos distintos): los archivos y las relaciones pasan al documento que se conserva y el otro queda `ELIMINADO`.

## Descarga

- Se descarga desde el resultado o la ficha del documento, por archivo.
- Con Supabase: URL firmada de 5 minutos, generada en el momento del clic. Nunca se guarda ni se devuelve en listados.
- Con Drive: el backend hace stream del archivo, con el nombre original.
- Cada descarga queda en auditoría (`DESCARGAR`).
- Sin impresión: la app no tiene botón de imprimir. El navegador abre el PDF si el usuario lo decide.
