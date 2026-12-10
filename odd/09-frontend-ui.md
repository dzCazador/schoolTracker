# 09 — Frontend y UI

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, componentes shadcn/radix, `sonner` para toasts, `lucide-react` para íconos. Mismas versiones que RHPro.

## Mapa de pantallas

| Ruta | Quién | Contenido |
|---|---|---|
| `/login` | Público | Usuario y clave |
| `/buscar` | Todos (pantalla de inicio) | Caja de búsqueda y resultados |
| `/documentos/[id]` | Todos | Ficha del documento y descarga de archivos |
| `/cargar` | `ADMIN`, `PROFESOR` | Formulario de alta |
| `/documentos/[id]/editar` | `ADMIN` | Mismo formulario, con datos cargados |
| `/admin/revision` | `ADMIN` | Documentos `EN_REVISION` y catálogos pendientes |
| `/admin/catalogos` | `ADMIN` | Escuelas, materias, profesores; fusionar |
| `/admin/usuarios` | `ADMIN` | Usuarios, roles, asociación a profesor |
| `/admin/auditoria` | `ADMIN` | Historial filtrable |

Menú lateral según rol. Un ítem sin permiso no aparece. El ocultamiento es cosmético: la API vuelve a validar.

## Pantalla de búsqueda (la principal)

- **Caja de texto única**, grande, con foco al entrar. Etiqueta accesible ("Buscar documentos") aunque no se vea.
- Búsqueda con **debounce de 300 ms**. Enter también busca.
- Texto de ayuda debajo, breve: "Escribí materia, profesor, año, escuela o parte del título. Ej.: `mat 2026`".
- Contador: "42 resultados".
- Botón "Filtros" colapsado (escuela, año, materia). Ver `05`.
- **Resultados** como lista de tarjetas en móvil y tabla en escritorio, con `DataTable` de RHPro como referencia de patrón:
  - Columnas: Título · Materias · Cursos · Profesores · Escuela · Tipo · Actualizado.
  - Varias materias o cursos se muestran como badges, con "+2" si son muchos.
  - Click en la fila abre la ficha. Sin botones de acción dentro de la fila.
- Estado de carga: esqueleto con la forma de las filas, no spinner.
- Estado vacío: `EmptyState` con el mensaje "No hay resultados para «{texto}»" y la sugerencia de probar con menos palabras.
- Paginación al pie con "Mostrar más" o paginador numérico.

## Ficha de documento

- Título, escuela, tipo, descripción.
- Materias, cursos (con año), profesores: cada uno con su badge.
- Lista de archivos con nombre original, tipo, tamaño y botón **Descargar** por archivo.
- Botones de toolbar: Editar (si corresponde), Marcar para revisión, Eliminar (solo `ADMIN`).
- Sin botón de imprimir.

## Formulario de carga

Pasos visibles en una sola pantalla (no un asistente de varios pasos):

1. **Archivos**: zona de arrastre con selector de archivos. Lista con nombre, tamaño, tipo y progreso individual. Quitar un archivo de la lista antes de subir. Al elegir un PDF se dispara el autocompletado de los datos (ver abajo).
2. **Datos**:
   - Título (se sugiere desde el primer archivo).
   - Escuela (select).
   - Materias (combobox multiselección con alta rápida).
   - Cursos (filas: año lectivo, curso, división; agregar y quitar filas). Dejar la división vacía significa "todas las divisiones" de ese curso. El año por defecto es el actual.
   - Profesores (combobox multiselección con alta rápida, opcional).
   - Tipo (select).
   - Descripción (opcional).
3. **Declaración**: checkbox de cátedra (texto en `07`). El botón "Guardar" queda deshabilitado hasta marcarla.

### Autocompletado desde el PDF

Al elegir un PDF se intenta completar el formulario con lo inferible del nombre del archivo y del texto de la primera página (detalle de reglas en `06`). Las limitaciones son visibles para el usuario:

- Solo aplica a PDF con capa de texto. Si el PDF es un escaneo, no se completa nada y se muestra una nota breve ("No se pudo leer texto del PDF; completá los datos a mano"). Nunca se hace OCR.
- Lo inferido se precarga como valor editable y se marca qué campos se completaron automáticamente; hay un botón **"Quitar autocompletado"** que limpia solo esos campos.
- Nunca se pisa un valor que el usuario ya escribió: el autocompletado solo llena campos vacíos.
- Las materias y profesores sugeridos se mapean al catálogo; no se crean catálogos nuevos desde el autocompletado.
- Mientras se procesa se muestra un estado de carga discreto en el formulario; el procesamiento es en el navegador y puede tardar en PDFs grandes.

Flujo: al guardar, se muestra progreso por archivo; al terminar, toast de éxito y link a la ficha. Si un duplicado bloquea la carga, se muestra el aviso con enlace al documento existente.

Campos con `FormField` (label, ayuda, error, marcado de obligatorio). Validación en el cliente y en la API; los errores de la API se muestran junto al campo.

## Alta rápida de catálogos

En el combobox: "Crear «{texto}»" cuando no hay coincidencia. Si el usuario no es `ADMIN`, aparece la leyenda "Quedará pendiente de revisión". Se busca antes de crear, sin distinguir tildes.

## Cola de revisión (`ADMIN`)

- Pestañas: Documentos · Materias · Profesores.
- Por cada ítem: aprobar, editar, fusionar con otro existente (selector), o marcar como no corresponde.
- Un documento `EN_REVISION` tiene motivo visible y botón "Volver a publicar" o "Eliminar".

## Patrones heredados de RHPro

- **Toolbar** arriba con acciones globales. Sin botones dentro de las filas.
- **Click selecciona, doble click abre** en tablas de administración (catálogos, usuarios).
- **Sin `window.confirm`**: confirmaciones con `AlertDialog` que describe la acción ("Se va a dar de baja el documento «X» y dejará de aparecer en la búsqueda").
- **Toasts** para éxito y error de acciones. Los errores de sección o carga usan un banner de error de sección.
- **Sin impresión**: no hay botón de imprimir ni estilos `@media print`. Los archivos se descargan.
- **Fechas** en formato argentino (día/mes/año), con la zona horaria del navegador.
- **Accesibilidad**: foco visible, navegación por teclado en listados, roles y etiquetas en los combobox, contraste suficiente.
- **Textos de UI en español**, sin nombres de tablas ni campos internos (`searchText`, `claveStorage`).

## Responsive

- Diseñado primero para escritorio del mostrador.
- Móvil funcional para profesores: la carga se puede hacer desde el celular, con selector de archivos nativo.

## Estados y errores

- Sin sesión: redirección a `/login`, con mensaje "Tu sesión venció".
- 403: pantalla de "No tenés permiso para esta acción", sin detalles técnicos.
- Error de red: banner con botón "Reintentar".

## Lo que la UI nunca muestra

- URLs de storage, claves de archivo, ids internos, nombres de tablas.
- Hashes sha256 (solo se usan internamente).
- Mensajes de stack o de base de datos.
