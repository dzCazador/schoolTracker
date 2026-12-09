# 02 — Relevamiento del corpus actual

Fuente: `D:\Programacion\Nest\schoolTracker\Fotocopias de Escuelas\`. Medido sobre el disco, con hash SHA-256 para duplicados. Esta carpeta es **la fuente original**: la importación la copia, nunca la mueve ni la modifica.

## Volumen

| Concepto | Valor |
|---|---|
| Archivos totales | 102 |
| Tamaño total | 101,8 MB |
| Carpetas | 12 |
| Archivos > 4,5 MB | 3 (límite de body en Vercel, ver `03`) |
| Archivo más grande | ~12,3 MB (DOCX de matemática) |
| Extensiones | PDF 74 · DOCX 23 · JPG 4 · JPEG 1 |

## Por escuela

| Carpeta raíz | Archivos | Tamaño | Observación |
|---|---|---|---|
| `CPEM N 31` | 60 | 95,5 MB | Casi todo el material de cátedra; contiene subcarpetas por área |
| `EPET N 26` | 38 | 5,4 MB | Mezcla cátedra con documentación personal (ver sensibles) |
| `JARDIN N 67` | 4 | 1,0 MB | Solo formularios y pautas: no hay material de cátedra |
| `EPEA N 3` | 0 | — | Carpeta vacía |

## Duplicados exactos (SHA-256)

7 grupos, 8 copias sobrantes. La importación conserva una copia y registra el resto como duplicado.

| Grupo | Copias | Nota |
|---|---|---|
| IFCA Química 4° F | 2 | Una en raíz de CPEM, otra en `Area de quimica` |
| POEC Geografía 5E.docx | 3 | Repetido en tres carpetas |
| IFCA 2°A 2026 (+ variante "matematica") | 2 | Mismo PDF con y sin la palabra "matematica" en el nombre |
| IFCA 2°E 2026 (+ variante) | 2 | Idem |
| IFCA 4°F-2026 (+ variante) | 2 | Idem |
| Imágenes WhatsApp (2 pares) | 2 + 2 | En EPET; revisar antes de decidir |

Consecuencia: el nombre del archivo no identifica un documento. La deduplicación debe basarse en el hash.

## Clasificación propuesta

Clasificación por archivo, aplicada por la importación (`10`). "Excluir" significa que no entra a la base.

| Clase | Cantidad | Criterio | Destino |
|---|---|---|---|
| Cátedra | ~61 (≈55 únicos) | Material que el profesor da a alumnos | Importar |
| Institucional | 2 | `Pautas de convicencia EFI 2025`, `Pautas institucionales 2025` | Importar como tipo `INSTITUCIONAL` solo si la bibliotecaria confirma |
| Revisar | 5 | Imágenes de WhatsApp sin contexto | Cola de revisión |
| Excluir (sensible) | 34 | Ver lista abajo | No importar |

### Archivos sensibles — excluir

**Estado (actualizado):** 32 de estos archivos se eliminaron de la carpeta de ejemplo (la bibliotecaria confirmó que existe backup). Además se eliminaron `entrevista 2025 lista[2].pdf` y `SOLICITUD DE MATRICULA 2025.pdf` (con confirmación explícita). La carpeta quedó con 68 archivos, todos candidatos de cátedra, institucionales o imágenes a revisar.

No son material de cátedra. Contienen datos personales de terceros, de salud o laborales, y pueden ser de menores.

| Ubicación | Archivos | Motivo |
|---|---|---|
| `EPET N 26\CV\` | 28 PDF (CVs de personas) | Datos personales de postulantes |
| `EPET N 26\Ficha_Médica_de_Estudiante EPET.docx` | 1 | Dato de salud de un alumno |
| `EPET N 26\SOLICITUD DE MATRICULA 2025.pdf` | 1 | Datos de matrícula de un alumno |
| `EPET N 26\nota peticion pago de salario.docx` | 1 | Dato laboral y salarial |
| `JARDIN N 67\Acta de retiro 2025[1].pdf` | 1 | Acta de un menor |
| `JARDIN N 67\entrevista 2025 lista[2].pdf` | 1 | Entrevistas a familias |
| `JARDIN N 67\Ficha de salud area de educacion fisica (2025)[1].pdf` | 1 | Dato de salud de un menor |

**Recomendación:** sacar estos archivos de la carpeta de trabajo a un lugar privado o archivarlos. La app no debe guardarlos. Ver `decisiones-abiertas.md`, punto 4.

## Problemas de nombres y de estructura

1. **La carpeta no coincide con la materia.** `Trabajo de Geografia 5to\Trabajos de matematica e informatica\` contiene matemática e informática; `Trabajos de lenguaje y produccion` mezcla 1°, 2°, 3° y 4° años. La materia debe salir del nombre del archivo o asignarse a mano.
2. **Los profesores aparecen en el nombre**, con formas variables: `profe chamorro y peralta`, `profes chamorro y nuñez`, `profe farfan, y leguiza`. Hay que extraerlos y confirmarlos.
3. **Años y cursos en formatos distintos**: `2026`, `F.2026`, `1ro`, `1°`, `1�`, `1era`, `2doa�o`, `4to año`, `4A`, `2D`.
4. **Caracteres rotos.** 34 nombres tienen caracteres no ASCII (ñ, º, acentos). En la consola aparecen como `�`. Verificar la codificación real antes de importar y guardar siempre el nombre original como metadato.
5. **Títulos genéricos.** Ejemplos: `IFCA 4 Ingles`, `Propuesta 1° F LENGUAJE`, `ciencias sociales 1era año para rendir`.
6. **Archivos sueltos en la raíz de la escuela** (16 archivos) sin subcarpeta de materia.
7. **Imágenes sin contexto**: `WhatsApp Image 2026-12-09 at 10.09.53.jpeg` y las imágenes de WhatsApp de EPET.

## Grupos de materia detectados

Base para el mapeo de la importación (`10`):

| Carpeta | Materia propuesta |
|---|---|
| `Area de quimica` | Química |
| `Trabajo de ESI` | ESI |
| `Trabajo de Geografia 5to` | Geografía (con excepciones por archivo) |
| `Trabajos ciencias sociales` | Ciencias Sociales |
| `Trabajos de ciencias naturales` | Ciencias Naturales |
| `Trabajos de lenguaje y produccion` | Lenguaje y Producción Cultural |
| `Trabajos de matematica e informatica` | Matemática / Informática (por archivo) |

## Otros datos

- Prefijo **"IFCA"** en muchos nombres. Significado a confirmar con la bibliotecaria (probablemente un programa de instancias de fortalecimiento). Se guarda como texto buscable, no como campo propio.
- Años presentes: 2025 y 2026. Un documento de 2025 debe aparecer en la búsqueda igual que uno de 2026.
- Hay propuestas de "fortalecimiento" y "cierre lectivo": son documentos de cátedra y se importan.
