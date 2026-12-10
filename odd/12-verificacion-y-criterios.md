# 12 — Verificación y criterios de aceptación

## Política de verificación

- **Sin tests generados por el agente** (estándar de RHPro, `AGENTS.md` sección 1). Ver `decisiones-abiertas.md`, punto 6. Si el usuario cambia esta decisión, se agrega una sección de tests unitarios por módulo.
- La verificación se hace con: build del backend, build y typecheck del frontend, lint, y una **checklist manual** de esta página ejecutada sobre el corpus real.
- Cada tarea se marca como completa solo con evidencia observada (salida de comando, captura, resultado de la checklist). Lo no ejecutado se marca como pendiente, no como hecho.

## Comandos de verificación (a ejecutar por tarea)

| Ámbito | Comando esperado | Criterio |
|---|---|---|
| Backend | build del proyecto Nest | Compila sin errores |
| Backend | lint configurado | Sin errores nuevos |
| Backend | arranque con `.env` incompleto | Falla con mensaje que nombra la variable faltante |
| Frontend | build de Next | Compila sin errores |
| Frontend | typecheck | Sin errores |
| Frontend | lint | Sin errores nuevos |
| Migraciones | `prisma migrate deploy` sobre base vacía | Aplica sin errores |

## Criterios de aceptación (por funcionalidad)

### Búsqueda

- [ ] Una sola caja de texto es el camino principal; no hay filtros obligatorios.
- [ ] "mat" encuentra documentos de Matemática.
- [ ] "garcia" encuentra documentos con "García" (con tilde en el dato original).
- [ ] "2026 mat" exige ambos tokens (AND).
- [ ] Un documento con varias materias aparece al buscar cualquiera de ellas.
- [ ] Un documento con varios cursos aparece al buscar cualquiera de sus años o cursos.
- [ ] Buscar la sigla de la escuela devuelve sus documentos.
- [ ] Búsqueda vacía muestra los 20 más recientes.
- [ ] Sin resultados: mensaje claro, sin pantalla en blanco.
- [ ] Un documento `ELIMINADO` o `PENDIENTE_CARGA` no aparece nunca.
- [ ] Responde en menos de 300 ms con el corpus importado (medición en el navegador).

### Carga

- [ ] Un documento puede tener varias materias y varias filas de curso.
- [ ] Sin declaración de cátedra no se puede guardar.
- [ ] Un archivo con extensión PDF pero contenido distinto es rechazado.
- [ ] Un archivo ya cargado (mismo contenido, otro nombre) es rechazado con enlace al existente.
- [ ] Un archivo de más de 50 MB es rechazado antes de subir.
- [ ] Una subida interrumpida deja el documento fuera de la búsqueda.
- [ ] Un profesor creado desde el formulario por un `PROFESOR` queda pendiente de revisión.
- [ ] Los nombres con tildes, `ñ` o símbolos se guardan y se descargan con el nombre original.

### Descarga y acceso

- [ ] Sin sesión, ningún endpoint de documentos responde datos.
- [ ] La cuenta de profesores (`PROFESOR`) puede buscar, descargar y cargar, pero no editar, agregar o quitar archivos, ni eliminar. Los intentos devuelven 403.
- [ ] La cuenta del kiosco (`ADMIN`) puede editar, corregir y eliminar cualquier documento, y gestionar usuarios.
- [ ] Solo `ADMIN` puede eliminar, fusionar y ver auditoría.
- [ ] Una URL de descarga vencida (más de 5 minutos) devuelve error.
- [ ] El bucket no tiene acceso público: una URL directa del objeto sin firma no funciona.
- [ ] Ninguna respuesta, log o auditoría contiene URLs firmadas ni claves de servicio.
- [ ] Cinco intentos fallidos de login en un minuto bloquean el siguiente intento por ese minuto.

### Catálogos y revisión

- [ ] Crear una materia que ya existe con otra tilde no duplica: sugiere la existente.
- [ ] Fusionar dos profesores reapunta todos sus documentos y no deja filas duplicadas en la tabla de unión.
- [ ] Un documento `EN_REVISION` no aparece en la búsqueda y sí en `/admin/revision`.

### Importación

- [ ] El dry-run no escribe en la base ni en el storage (verificable por conteo antes y después).
- [ ] Los 34 archivos sensibles de `02` aparecen como `EXCLUIR_SENSIBLE` y no se suben.
- [ ] Los 8 duplicados exactos se detectan y ninguno genera un segundo documento.
- [ ] Reejecutar `--apply` no duplica documentos.
- [ ] La carpeta original queda sin cambios (comparar tamaños y conteo antes y después).

## Checklist manual de búsqueda (20 casos)

Ejecutar sobre el corpus importado, después de la revisión de la bibliotecaria. Cada caso se marca con el resultado observado.

| # | Consulta | Resultado esperado |
|---|---|---|
| 1 | `mat` | Documentos de Matemática |
| 2 | `matematica` | Idem, sin tilde |
| 3 | `garcia` | Documentos con García |
| 4 | `2026` | Documentos de año lectivo 2026 |
| 5 | `2025` | Documentos de 2025 (las pautas y el material de 2025) |
| 6 | `2a` | Documentos de curso 2° A |
| 7 | `2 a` | Idem a 6 |
| 8 | `cpem` | Todo lo de CPEM N° 31 |
| 9 | `epet` | Todo lo de EPET N° 26 |
| 10 | `quimica` | Química (con o sin tilde en el archivo) |
| 11 | `ingles` | IFCA 4 Ingles |
| 12 | `chamorro` | Documentos firmados por Chamorro |
| 13 | `lengua 2026` | Lengua de 2026 |
| 14 | `propuesta` | Propuestas por título o nombre de archivo |
| 15 | `geografia` | Documentos de Geografía |
| 16 | `esi` | ESI |
| 17 | `sociales` | Ciencias Sociales |
| 18 | `naturales` | Ciencias Naturales |
| 19 | `zzzz` | Sin resultados, mensaje claro |
| 20 | (vacía) | Los 20 más recientes |

Criterio global: 18 de 20 casos correctos en la primera ejecución. Cada fallo se registra con la causa (normalización, dato mal clasificado en la importación, o regla de búsqueda) y se corrige en la tarea que corresponda.

## Checklist de smoke en producción

- [ ] Login desde Render con el usuario `ADMIN`.
- [ ] Búsqueda de `mat 2026` devuelve resultados.
- [ ] Descarga de un PDF desde el resultado.
- [ ] Carga de un PDF de prueba, búsqueda de su título, y eliminación posterior (como `ADMIN`).
- [ ] Ingreso con la cuenta de profesores: búsqueda, descarga y carga funcionan; el menú no muestra administración ni edición.
- [ ] `/api/health` responde.
- [ ] Respaldo de base generado y restaurado en un proyecto de prueba.

## Definición de terminado (fase 1)

1. Todas las tareas de `tasks/biblioteca-fotocopias.md` marcadas con evidencia.
2. Checklist de búsqueda con 18 de 20 o más, y la bibliotecaria confirmó que sus casos reales se encuentran.
3. Checklist de smoke completa.
4. Respaldo probado.
5. Documento de uso breve para la bibliotecaria (tarea T-14).
