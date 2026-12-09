# ODD — Biblioteca de Fotocopias (schoolTracker)

Especificación para desarrollo con agentes IA. **Todavía no hay código.**

Idioma: la documentación va en español (idioma del proyecto y de RHPro). Identificadores de código y mensajes de commit van en inglés.

## Cómo leer esta carpeta

| Orden | Archivo | Qué define |
|---|---|---|
| 1 | `01-contexto-y-alcance.md` | Problema, usuarios, objetivos y qué queda fuera |
| 2 | `02-relevamiento-corpus.md` | Análisis real de la carpeta `Fotocopias de Escuelas`: volúmenes, duplicados, archivos sensibles |
| 3 | `03-arquitectura-y-stack.md` | Stack, hosting gratuito y sus límites, decisiones técnicas |
| 4 | `04-modelo-de-datos.md` | Entidades, campos, relaciones e índices |
| 5 | `05-busqueda.md` | Regla de la caja de búsqueda única |
| 6 | `06-carga-y-archivos.md` | Flujo de subida, validaciones, almacenamiento |
| 7 | `07-seguridad-y-privacidad.md` | Roles, acceso a archivos, datos personales, respaldos |
| 8 | `08-api.md` | Contrato de endpoints |
| 9 | `09-frontend-ui.md` | Páginas y patrones de interfaz |
| 10 | `10-importacion-corpus.md` | Migración de la carpeta actual a la base |
| 11 | `11-despliegue-y-operacion.md` | Vercel, backend, Supabase, variables de entorno, operación |
| 12 | `12-verificacion-y-criterios.md` | Criterios de aceptación y checks |
| — | `decisiones-abiertas.md` | Puntos que necesitan confirmación del usuario |
| — | `tasks/biblioteca-fotocopias.md` | Documento de feature con el plan de tareas (ODD) |

## Reglas heredadas de RHPro que aplican acá

- Stack: Next.js App Router + React + TypeScript + Tailwind (frontend); NestJS + Prisma + TypeScript (backend).
- Sin impresión desde la app. Si hace falta un archivo, se descarga.
- Sin `window.confirm`: confirmaciones con `AlertDialog`; feedback con `toast`.
- Sin tests generados por el agente (`AGENTS.md` de RHPro, sección 1). Ver `decisiones-abiertas.md` punto 6.
- Respuesta de API `{ success, data, meta? }`; variables de entorno validadas con Joi al arranque.

## Cómo se usa con agentes

1. El orquestador lee `tasks/biblioteca-fotocopias.md` y toma la siguiente tarea sin marcar.
2. Cada worker recibe la tarea, los specs que referencia y sus "Allowed edit surfaces".
3. Al terminar, la tarea se marca solo con evidencia observada (build, lint, smoke manual).
4. Los cambios de alcance se registran en el documento de feature, no en un plan paralelo.
