# 07 — Seguridad y privacidad

## Autenticación

- Login con usuario y contraseña (`POST /api/auth/login`).
- Contraseñas con **argon2id** (como RHPro). Nunca en claro, nunca en logs.
- JWT en `Authorization: Bearer`, expiración configurable (`JWT_EXPIRES_IN`, default 8 horas). Sin refresh token en v1: al vencer, se vuelve a entrar.
- Secreto `JWT_SECRET` de al menos 32 caracteres, distinto por ambiente.
- Límite de intentos de login: 5 por minuto por IP (throttler de Nest). Respuesta genérica "usuario o clave incorrectos", sin revelar cuál falló.
- Guard JWT global. Solo `POST /api/auth/login` es público.
- Logout: el cliente borra el token. El JWT no se revoca antes de expirar (limitación conocida, igual que RHPro).

## Cuentas y roles

Hay exactamente dos cuentas de uso, ambas compartidas, cada una con un rol:

| Cuenta | Rol | Para qué |
|---|---|---|
| Kiosco | `ADMIN` | Busca, descarga, carga, corrige y modifica cualquier documento. Administra catálogos, usuarios y auditoría |
| Profesores | `PROFESOR` | **Solo carga.** Busca y descarga, pero no edita ni elimina nada |

Decisión vigente: la cuenta de profesores carga; la del kiosco corrige. Un documento cargado por error se corrige desde el kiosco, nunca desde la cuenta de profesores.

| Acción | `ADMIN` (kiosco) | `PROFESOR` (profesores) |
|---|---|---|
| Buscar y ver fichas | ✅ | ✅ |
| Descargar archivos | ✅ | ✅ |
| Cargar documento nuevo | ✅ | ✅ |
| Editar cualquier documento (metadatos, materias, cursos, profesores) | ✅ | ❌ |
| Agregar o quitar archivos de un documento existente | ✅ | ❌ |
| Eliminar documento (baja lógica) | ✅ | ❌ |
| Marcar un documento para revisión | ✅ | ✅ |
| Crear materia o profesor (catálogo) | ✅ (aprobado) | ✅ (pendiente de revisión) |
| Aprobar, corregir y fusionar catálogos | ✅ | ❌ |
| Gestionar usuarios y cambiar claves | ✅ | ❌ |
| Ver auditoría | ✅ | ❌ |

**Sin atribución por autor.** Como ambas cuentas son compartidas, `creadoPorId` identifica la cuenta, no a la persona. Quién envió el material se registra en `DocumentTeacher` (el profesor del documento), no en la cuenta. La auditoría registra la cuenta.

**Riesgo asumido:** la cuenta de kiosco administra usuarios, así que quien la conozca puede crear cuentas o cambiar claves. Por eso la clave del kiosco es la más sensible del sistema. Ver «Riesgos conocidos».

Un `PROFESOR` debe tener la clave de su cuenta compartida cambiada por el `ADMIN` si se comparte fuera de la escuela.

## Acceso a archivos

- El almacenamiento es **privado** (Supabase Storage). Ningún archivo tiene URL pública.
- El navegador nunca recibe la clave de servicio de Supabase.
- Descargas: URL firmada de 5 minutos, generada por petición autenticada.
- La URL firmada no se guarda ni aparece en listados, logs ni auditoría.

## Datos personales y material de cátedra

La app es una biblioteca de material de cátedra y de documentos institucionales, no un archivo administrativo de las escuelas.

- **Lista de tipos permitidos** en el formulario: `FOTOCOPIA`, `TRABAJO_PRACTICO`, `PROPUESTA`, `CRONOGRAMA`, `INSTITUCIONAL`, `OTRO`. No hay tipo para CVs, fichas, matrículas, actas ni nóminas.
- **Declaración obligatoria** antes de guardar: "Confirmo que el archivo es material de cátedra o institucional y no contiene datos personales de alumnos, docentes u otras personas (salud, DNI, domicilio, salarios, calificaciones individuales)." Sin marcar, no se guarda.
- Los archivos sensibles se eliminaron de la carpeta de ejemplo (`02`). La importación los excluye por lista (`10`).
- Un documento marcado como sospechoso pasa a `EN_REVISION`: sale de la búsqueda hasta que el `ADMIN` lo resuelva.
- Nada de esto reemplaza una revisión legal.

### Marco legal (orientativo)

En Argentina rige la Ley 25.326 de protección de datos personales. Los datos de salud y de menores tienen tratamiento más estricto. La spec aplica **minimización**: no guardar lo que no hace falta. Consultar con un profesional antes de publicar la app con documentos de terceros.

## Auditoría

Se registra en `AuditLog`:
- `LOGIN` (éxito y fracaso, sin contraseña).
- `CREAR`, `MODIFICAR`, `ELIMINAR` sobre documentos, catálogos y usuarios.
- `DESCARGAR` por archivo.
- `FUSIONAR`.

Visible solo para `ADMIN`. Sin contenido de archivos, sin URLs firmadas, sin tokens.

## Secretos y configuración

- Todo secreto va en variables de entorno. `.env` en `.gitignore`. Se versiona solo `.env.example`, sin valores.
- Clave de servicio de Supabase: **solo en el backend**.

## Transporte y cabeceras

- HTTPS en todo el camino (Render lo provee para el servicio público).
- CORS: en producción el frontend y la API comparten el mismo origen (servicio único en Render), por lo que `CORS_ORIGINS` importa solo para desarrollo local (`http://localhost:3000`). Nunca `origin: true`.
- Swagger (`/api`) desactivado en producción por defecto.
- Cabeceras de seguridad básicas en Next (`X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` restrictivo).

## Respaldos (obligatorio)

Supabase gratuito **no tiene respaldos automáticos**. Por eso:

1. **Base**: exportación semanal (`pg_dump` o el export del panel), guardada fuera de la nube principal.
2. **Archivos**: la carpeta original `Fotocopias de Escuelas` (ya sin los sensibles, con backup de la bibliotecaria) se conserva. Después, copia periódica del bucket.
3. **Prueba de restauración**: al menos una vez antes de depender de la app.

Procedimiento en `11`.

## Riesgos conocidos

| Riesgo | Mitigación |
|---|---|
| Clave de la cuenta de kiosco filtrada (administra usuarios) | Cambio de clave por el propio kiosco; intentos limitados; auditoría de accesos; considerar un segundo `ADMIN` personal en el futuro |
| Clave de la cuenta de profesores filtrada | Solo puede cargar y ver; no edita, no elimina; la bibliotecaria corrige desde el kiosco |
| Carga errónea o sensible por la cuenta de profesores | Declaración obligatoria, tipos cerrados, corrección y baja desde el kiosco, cola de revisión |
| Proyecto de Supabase pausado por inactividad | Procedimiento de reactivación en `11` |
| Pérdida de la base | Respaldo semanal fuera de Supabase, prueba de restauración |
