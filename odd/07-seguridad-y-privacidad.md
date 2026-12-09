# 07 — Seguridad y privacidad

## Autenticación

- Login con usuario y contraseña (`POST /api/auth/login`).
- Contraseñas con **argon2id** (como RHPro). Nunca en claro, nunca en logs.
- JWT en `Authorization: Bearer`, expiración configurable (`JWT_EXPIRES_IN`, default 8 horas). Sin refresh token en v1: al vencer, se vuelve a entrar.
- Secreto `JWT_SECRET` de al menos 32 caracteres, distinto por ambiente.
- Límite de intentos de login: 5 por minuto por IP (throttler de Nest). Respuesta genérica "usuario o clave incorrectos", sin revelar cuál falló.
- Guard JWT global. Solo `POST /api/auth/login` es público.
- Logout: el cliente borra el token. El JWT no se revoca antes de expirar (limitación conocida, igual que RHPro).

## Roles y permisos

| Acción | `ADMIN` | `PROFESOR` | `MOSTRADOR` |
|---|---|---|---|
| Buscar y ver fichas | ✅ | ✅ | ✅ |
| Descargar archivos | ✅ | ✅ | ✅ |
| Cargar documento nuevo | ✅ | ✅ | ❌ |
| Editar documento propio | ✅ | ✅ | ❌ |
| Editar documento ajeno | ✅ | ❌ | ❌ |
| Agregar o quitar archivos (propio) | ✅ | ✅ | ❌ |
| Eliminar documento | ✅ | ❌ | ❌ |
| Crear materia o profesor | ✅ (aprobado) | ✅ (pendiente) | ✅ (pendiente) |
| Aprobar, fusionar catálogos | ✅ | ❌ | ❌ |
| Gestionar usuarios | ✅ | ❌ | ❌ |
| Ver auditoría | ✅ | ❌ | ❌ |

`MOSTRADOR` es la cuenta de la librería para que el personal busque en el mostrador sin poder modificar nada. Un usuario `PROFESOR` debe tener `profesorId` asignado, para que sus documentos queden atribuidos.

**Regla de ownership:** "propio" significa `creadoPorId = usuario actual`. Un profesor que dejó de dar clase no pierde acceso de lectura.

## Acceso a archivos

- El almacenamiento es **privado**. Ningún archivo tiene URL pública.
- El navegador nunca recibe la clave de servicio de Supabase ni el token de Google.
- Descargas: URL firmada de 5 minutos (Supabase) o stream por el backend (Drive). Se generan por petición autenticada.
- La URL firmada no se guarda ni aparece en listados, logs ni auditoría.

## Datos personales y material de cátedra

La app es una biblioteca de material de cátedra, no un archivo administrativo de las escuelas.

- **Lista de tipos permitidos** en el formulario: `FOTOCOPIA`, `TRABAJO_PRACTICO`, `PROPUESTA`, `CRONOGRAMA`, `INSTITUCIONAL`, `OTRO`. No hay tipo para CVs, fichas, matrículas, actas ni nóminas.
- **Declaración obligatoria** antes de guardar: "Confirmo que el archivo es material de cátedra y no contiene datos personales de alumnos, docentes u otras personas (salud, DNI, domicilio, salarios, calificaciones individuales)." Sin marcar, no se guarda.
- La importación inicial excluye los archivos sensibles listados en `02` (34 archivos). Las reglas están en `10`.
- Un documento marcado como sospechoso por un usuario pasa a `EN_REVISION`: sale de la búsqueda hasta que el admin lo resuelva. El botón está en la ficha (`09`).
- Nada de esto reemplaza una revisión legal. **Ver `decisiones-abiertas.md`, punto 4**, para la decisión sobre los archivos sensibles.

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
- Clave de servicio de Supabase y credenciales de Google: **solo en el backend**.
- Tokens de OAuth de Drive (si se usa): cifrados en la base o en variable de entorno del servicio, nunca en el repositorio.

## Transporte y cabeceras

- HTTPS en todo el camino (Vercel y el servicio del backend lo proveen).
- CORS: solo el origen del frontend (`CORS_ORIGINS`). Nunca `origin: true`.
- Swagger (`/api`) desactivado en producción por defecto.
- Cabeceras de seguridad básicas en Next (`X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` restrictivo).

## Respaldos (obligatorio)

Supabase gratuito **no tiene respaldos automáticos**. Por eso:

1. **Base**: exportación semanal (`pg_dump` o el export del panel), guardada fuera de la nube principal.
2. **Archivos**: la carpeta original `Fotocopias de Escuelas` se conserva como respaldo inicial. Después, copia periódica del bucket o de la carpeta de Drive.
3. **Prueba de restauración**: al menos una vez antes de depender de la app.

Procedimiento en `11`.

## Riesgos conocidos

| Riesgo | Mitigación |
|---|---|
| Se pierde la cuenta de Google (si Drive) | Respaldo de archivos fuera de Drive; por eso Supabase es la opción por defecto |
| Proyecto pausado por inactividad | Procedimiento de reactivación en `11`; uso diario lo evita |
| Filtración de una contraseña de staff | Cambio de clave por `ADMIN`; intentos limitados; auditoría de accesos |
| Subida de un archivo sensible por error | Declaración obligatoria, tipos cerrados, cola de revisión y baja lógica |
