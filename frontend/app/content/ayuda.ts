export type AyudaSeccion = {
  id: string;
  titulo: string;
  parrafos?: string[];
  pasos?: string[];
  items?: string[];
  nota?: string;
};

export type AyudaGuia = {
  rol: "PROFESOR" | "ADMIN";
  titulo: string;
  intro: string;
  secciones: AyudaSeccion[];
};

export const GUIA_PROFESOR: AyudaGuia = {
  rol: "PROFESOR",
  titulo: "Guía para profesores",
  intro: "Esta guía es para usar la cuenta compartida de profesores.",
  secciones: [
    {
      id: "que-podes-hacer",
      titulo: "Qué podés hacer",
      items: [
        "Buscar documentos.",
        "Ver la ficha de un documento y descargar sus archivos.",
        "Cargar documentos nuevos.",
      ],
    },
    {
      id: "como-buscar",
      titulo: "Cómo buscar",
      pasos: [
        "Entrá en **Buscar** (es la pantalla de inicio).",
        "Escribí en la caja una o más palabras: materia, profesor, año, escuela o parte del título.",
        "La búsqueda admite coincidencia parcial y no distingue mayúsculas ni tildes.",
        "Ejemplos: `mat`, `cpem`, `2026`, `lengua 2026`.",
        "Si querés afinar, abrí **Filtros** y elegí año lectivo, curso y/o división (son opcionales).",
        "Si cargás una división, también tenés que elegir un curso.",
        "Si filtrás por una división, también aparecen documentos cargados para todas las divisiones de ese curso. En la carga, dejar la división vacía significa \"todas las divisiones\".",
      ],
    },
    {
      id: "como-leer-un-resultado-y-la-ficha",
      titulo: "Cómo leer un resultado y la ficha",
      items: [
        "Cada resultado muestra título, materias, cursos, profesores, escuela, tipo y fecha de actualización.",
        "Hacé clic en un resultado para abrir la ficha.",
        "En la ficha ves los datos del documento y la lista de archivos.",
        "Para bajar un archivo, usá **Descargar**. La descarga se abre con un enlace temporal.",
      ],
    },
    {
      id: "como-cargar-un-documento",
      titulo: "Cómo cargar un documento",
      pasos: [
        "Entrá en **Cargar documento**.",
        "**Archivos**: seleccioná uno o más archivos (PDF, DOCX, JPG o PNG). Máximo 10 archivos y hasta 50 MB por archivo.",
        "Si elegís un PDF, la app intenta completar datos desde el nombre del archivo y la primera página.",
        "Revisá los datos completados: los campos autocompletados muestran la marca **auto**. Podés cambiarlos o usar **Quitar autocompletado** para limpiar solo esos campos.",
        "Si el PDF es un escaneo, no se completa nada y tenés que cargar los datos a mano. No se usa OCR.",
        "**Datos**: completá título, escuela, tipo y al menos una materia.",
        "**Materias y profesores**: podés buscar en la lista. Si cargás una materia o un profesor nuevo, queda pendiente de revisión.",
        "**Cursos**: agregá al menos una fila con año lectivo. El curso y la división son opcionales. Si dejás la división vacía, aplica a todas las divisiones de ese curso.",
        "**Palabras clave** (opcional): ayudan a encontrar el documento. Máximo 15, de 2 a 60 caracteres cada una.",
        "Marcá la declaración: \"Confirmo que este material es de cátedra y no contiene datos personales\".",
        "Tocá **Subir documento**. Vas a ver el progreso de cada archivo.",
        "Al terminar, el documento queda cargado y disponible para buscar.",
      ],
    },
    {
      id: "duplicados",
      titulo: "Duplicados",
      items: [
        "Si un archivo ya existe, la app te avisa y no lo vuelve a subir. En ese caso, revisá el documento existente antes de cargar otra copia.",
      ],
    },
    {
      id: "limites-y-cosas-que-no-hace",
      titulo: "Límites y cosas que no hace",
      items: [
        "No procesa PDF escaneados con OCR.",
        "No imprime desde la app.",
        "No permite editar o eliminar documentos. Si necesitás corregir algo, avisá a la biblioteca.",
      ],
    },
    {
      id: "si-algo-no-funciona",
      titulo: "Si algo no funciona",
      items: [
        "Reintentá la acción.",
        "Revisá tu conexión.",
        "Si el problema sigue, avisá a quien administra el sistema.",
      ],
    },
  ],
};

export const GUIA_BIBLIOTECARIA: AyudaGuia = {
  rol: "ADMIN",
  titulo: "Guía para bibliotecaria",
  intro: "Esta guía es para la cuenta de administración (kiosco).",
  secciones: [
    {
      id: "que-agrega-el-rol-de-administracion",
      titulo: "Qué agrega el rol de administración",
      parrafos: ["Además de buscar y cargar documentos, podés:"],
      items: [
        "Editar, publicar y dar de baja documentos.",
        "Revisar documentos y catálogos pendientes.",
        "Administrar catálogos de materias y profesores.",
        "Gestionar usuarios.",
        "Ver el historial de auditoría.",
      ],
    },
    {
      id: "revision",
      titulo: "Revisión",
      parrafos: ["Entrá en **Revisión** para trabajar con lo pendiente."],
    },
    {
      id: "revision-documentos",
      titulo: "Revisión · Documentos",
      items: [
        "La pestaña **Documentos** muestra los documentos en estado de revisión. Mientras estén en revisión, no aparecen en la búsqueda.",
        "Seleccioná un documento para habilitar acciones.",
        "**Publicar**: vuelve a dejar el documento disponible en la búsqueda.",
        "**Editar**: abre un formulario para corregir datos (título, tipo, escuela, descripción, materias, profesores, cursos y palabras clave) y guardar cambios.",
        "**Eliminar**: da de baja el documento y deja de aparecer en la búsqueda.",
        "**Abrir ficha**: abre la ficha del documento.",
      ],
    },
    {
      id: "revision-materias-y-profesores-pendientes",
      titulo: "Revisión · Materias y profesores pendientes",
      items: [
        "Las pestañas **Materias** y **Profesores** muestran nombres creados durante una carga y pendientes de revisión.",
        "**Aprobar**: confirma el nombre (podés corregirlo antes de aprobar).",
        "**Fusionar**: mueve las referencias al catálogo destino y evita duplicados. Conviene fusionar cuando es el mismo nombre escrito distinto.",
      ],
    },
    {
      id: "catalogos",
      titulo: "Catálogos",
      parrafos: ["Entrá en **Catálogos**."],
      items: [
        "**Escuelas**: solo lectura en esta versión. Se cargan por importación.",
        "**Materias** y **Profesores**: podés buscar, crear, renombrar y fusionar.",
        "Para editar o fusionar, seleccioná un elemento de la lista.",
        "Antes de fusionar, revisá bien el destino: las referencias pasan al catálogo elegido.",
      ],
    },
    {
      id: "usuarios",
      titulo: "Usuarios",
      parrafos: ["Entrá en **Usuarios**."],
      items: [
        "Las cuentas son compartidas; no se asocian a un profesor en particular.",
        "Podés crear usuarios, editar rol (Profesor o Administrador) y activar o desactivar una cuenta.",
        "Para cambiar la clave, usá **Restablecer clave**. La clave anterior deja de funcionar y la nueva no se vuelve a mostrar: comunicala por un canal seguro.",
      ],
    },
    {
      id: "auditoria",
      titulo: "Auditoría",
      parrafos: ["Entrá en **Auditoría** para revisar movimientos del sistema."],
      items: [
        "Podés filtrar por entidad, usuario y rango de fechas.",
        "Usá **Filtrar** para aplicar los filtros y **Limpiar filtros** para volver a ver todo.",
        "La lista muestra fecha y hora, usuario, acción, entidad y detalle.",
        "Si hay muchos resultados, usá **Anterior** y **Siguiente**.",
      ],
    },
    {
      id: "operacion-diaria",
      titulo: "Operación diaria",
      items: [
        "**Documento mal cargado**: buscá el documento, revisalo en **Revisión** y corregilo con **Editar**. Si no corresponde conservarlo, usá **Eliminar**.",
        "**Catálogo duplicado**: entrá en **Catálogos** o en **Revisión** y usá **Fusionar** para dejar un solo nombre.",
        "**Carga duplicada**: si al cargar aparece un aviso de archivo ya existente, revisá el documento indicado antes de volver a subirlo.",
        "**Arranque lento**: si el servicio estuvo inactivo, la primera respuesta puede tardar alrededor de 1 minuto. Esperá y volvé a intentar.",
      ],
    },
    {
      id: "limites",
      titulo: "Límites",
      items: [
        "No hay OCR para PDF escaneados.",
        "No hay impresión desde la app.",
        "No hay respaldos automáticos en esta versión.",
      ],
    },
    {
      id: "si-algo-no-funciona",
      titulo: "Si algo no funciona",
      items: [
        "Reintentá la acción.",
        "Revisá tu conexión.",
        "Si el problema sigue, avisá a quien administra el sistema.",
      ],
    },
  ],
};
