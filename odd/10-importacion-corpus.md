# 10 — Importación del corpus actual

## Objetivo

Cargar a la base lo que hoy está en `Fotocopias de Escuelas\`, con materias, cursos y profesores propuestos automáticamente, y dejar en revisión humana lo que no se puede decidir sin la bibliotecaria.

## Principios

1. **La carpeta original no se toca.** La importación copia, nunca mueve ni borra.
2. **Dry-run por defecto.** Sin `--apply` no escribe nada en la base ni en el storage. Solo genera el reporte.
3. **Idempotente.** Reejecutar no duplica: el sha256 y `ImportRun` lo impiden.
4. **Ante la duda, revisión.** Un archivo sin materia o sin año claro no se inventa: queda `EN_REVISION` o con materia "Sin materia" hasta que la bibliotecaria lo corrija.
5. **Exclusiones explícitas.** Los archivos sensibles se excluyen por lista y por patrón, y el reporte los muestra igual para que se vea qué se dejó afuera.

## Herramienta

Script de línea de comandos del backend (`backend/scripts/`), ejecutado a mano una o pocas veces. No es una pantalla de la app. Argumentos previstos:

- `--origen <ruta>`: carpeta raíz (por defecto la de este proyecto).
- `--apply`: escribe en base y storage. Sin este flag, solo reporta.
- `--reporte <ruta>`: carpeta de salida para los reportes.

## Pasos

1. **Recorrer** todos los archivos (ignorar carpetas vacías y archivos ocultos del sistema).
2. **Calcular sha256** de cada archivo. Agrupar duplicados; conservar una copia por grupo (la de la ruta más corta o la de la carpeta de materia más específica) y registrar las demás como `duplicado de <ruta conservada>`.
3. **Clasificar** cada archivo (ver tabla más abajo): `CATEDRA`, `INSTITUCIONAL`, `REVISAR`, `EXCLUIR_SENSIBLE`.
4. **Escuela**: se deduce del primer nivel de carpeta (`CPEM N 31` → CPEM N° 31; `EPET N 26` → EPET N° 26; `JARDIN N 67` → Jardín N° 67; `EPEA N 3` → EPEA N° 3, sin archivos).
5. **Materias**: se propone una o más por archivo, a partir de la carpeta (mapeo de `02`) y de palabras clave del nombre de archivo. Si aparecen dos materias (ej.: "matematica e informatica"), se asignan las dos. Sin coincidencia: "Sin materia" y revisión.
6. **Profesores**: se extraen del nombre de archivo con patrones como `profe X`, `profes X y Y`, `profe X, y Y`. Los nombres extraídos se normalizan y se proponen como profesores. Si no hay patrón, no se asigna ninguno.
7. **Cursos**: se extraen años lectivos (`20\d\d`) y cursos (`1`–`6` con sufijos como `ro`, `do`, `to`, `°`, `º`, `era`, `ero`, o letra de división). Un archivo puede tener varios cursos (ej.: "2° A y 2° B"). Sin año en el nombre: se usa el año de la fecha de modificación y se marca como **inferido** en el reporte.
8. **Título**: nombre del archivo sin extensión, con guiones bajos a espacios, espacios colapsados y encoding corregido. Se mantiene el nombre original como metadato.
9. **Tipo**: por palabras clave: `propuesta` → PROPUESTA; `tp`, `trabajo practico`, `TP_` → TRABAJO_PRACTICO; `cronograma` → CRONOGRAMA; `pautas` → INSTITUCIONAL; el resto → FOTOCOPIA. Si no hay certeza → `OTRO` y revisión.
10. **Agrupar archivos de un mismo documento**: un mismo material en DOCX y PDF (mismo nombre, distinta extensión) se propone como un documento con dos archivos. Ej.: `POEC_Geografia_5E.docx` y su PDF, si existiera.
11. **Reporte** (dry-run): ver formato.
12. **Apply** (solo con confirmación de la bibliotecaria sobre el reporte): crea escuelas, materias y profesores pendientes, documentos con sus relaciones, sube los archivos al storage y registra `ImportRun`.

## Clasificación inicial de archivos

| Clase | Regla |
|---|---|
| `EXCLUIR_SENSIBLE` | Carpeta `CV`; nombre con `ficha`, `solicitud`, `acta`, `entrevista`, `nota peticion`, `salario`; los archivos de `02` por nombre exacto |
| `INSTITUCIONAL` | `Pautas` (EPET y JARDIN). Importar solo si la bibliotecaria confirma |
| `REVISAR` | Imágenes (`.jpg`, `.jpeg`) de WhatsApp sin texto identificable |
| `CATEDRA` | Todo lo demás |

Las listas de exclusión viven en un archivo de configuración versionado (no en el código), para que la bibliotecaria pueda ver y ajustar qué se excluye.

## Mapeo de carpetas a materias (propuesta inicial)

| Carpeta | Materia propuesta |
|---|---|
| `CPEM N 31\Area de quimica` | Química |
| `CPEM N 31\Trabajo de ESI` | ESI |
| `CPEM N 31\Trabajo de Geografia 5to` | Geografía |
| `CPEM N 31\Trabajo de Geografia 5to\Trabajos de matematica e informatica` | Matemática; Informática (según el nombre de archivo) |
| `CPEM N 31\Trabajos ciencias sociales` | Ciencias Sociales |
| `CPEM N 31\Trabajos de ciencias naturales` | Ciencias Naturales |
| `CPEM N 31\Trabajos de lenguaje y produccion` | Lenguaje y Producción Cultural; Lengua y Literatura si el nombre lo indica |

Los archivos en la raíz de la escuela se asignan por palabras clave del nombre (matemática, química, geografía, ESI, lengua, inglés, sociales, naturales, informática, genética, comunicación y medios, arte).

## Formato del reporte

Dos archivos:

1. `reporte.json`: resumen por clase, duplicados, años inferidos, materias y profesores nuevos propuestos, errores.
2. `revision.csv`: una fila por archivo, con columnas:

`ruta_relativa; sha256; clase; decision; escuela; materias; cursos; profesores; tipo; titulo; motivo`

`decision` es `incluir`, `excluir`, `revisar` o `duplicado`. La bibliotecaria puede editar el CSV y reimportar: el script toma la decisión editada (`--desde-revision <csv>`).

## Revisión posterior

Después del apply, todo lo que quedó en `EN_REVISION` o con "Sin materia" aparece en `/admin/revision`. La bibliotecaria corrige desde la app. No hay que repetir la importación para eso.

## Errores y reanudación

- Un archivo que falla (lectura, subida, firma inválida) no detiene el proceso. Se registra en el reporte.
- Al final, un resumen indica cuántos quedaron pendientes. Reejecutar con `--apply` retoma solo los pendientes.
- Límite de tamaño: los archivos mayores a `UPLOAD_MAX_MB` se reportan y no se suben.

## Estimación

- ~61 archivos de cátedra candidatos, ~55 documentos únicos tras deduplicar (`02`).
- Tiempo de ejecución: minutos. El cuello de botella es la revisión humana de `revision.csv`.
