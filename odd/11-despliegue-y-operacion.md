# 11 — Despliegue y operación

## Piezas

| Pieza | Servicio | Plan |
|---|---|---|
| API + frontend estático (servicio único) | Render Web Service (Node) | Free, región **Oregon** |
| Base PostgreSQL | Supabase | Free |
| Archivos | Supabase Storage (bucket privado) o Google Drive | Free (ver `03`, `decisiones-abiertas.md` punto 10) |

El frontend se construye como export estático de Next (`output: 'export'`, carpeta `frontend/out`) y lo sirve el mismo backend Nest. No se usa Vercel. No se usa Render Postgres (la base es Supabase).

## Variables de entorno

Solo nombres y propósito. Los valores nunca se versionan.

### Backend (Render)

| Variable | Propósito |
|---|---|
| `DATABASE_URL` | Conexión de Prisma (pooler de Supabase para la app, puerto 6543) |
| `DIRECT_URL` | Conexión directa, para migraciones (5432). Usar desde una máquina de desarrollo, no en Render |
| `JWT_SECRET` | Firma de JWT, 32+ caracteres |
| `JWT_EXPIRES_IN` | Duración de la sesión, ej. `8h` |
| `CORS_ORIGINS` | Origen permitido para desarrollo local (`http://localhost:3000`). En producción mismo origen; nunca `origin: true` |
| `STORAGE_PROVIDER` | `SUPABASE` o `GOOGLE_DRIVE` |
| `SUPABASE_URL` | Solo si `SUPABASE` |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo si `SUPABASE`. Nunca al frontend |
| `STORAGE_BUCKET` | Nombre del bucket privado |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` | Solo si `GOOGLE_DRIVE` |
| `UPLOAD_MAX_MB` | Tamaño máximo por archivo (default 20) |
| `SIGNED_URL_TTL_SEC` | Duración de la descarga firmada (default 300) |
| `SWAGGER_HABILITADO` | `true` o `false` (default vacío; desactivado en producción) |
| `NODE_ENV` | `production` |
| `FRONTEND_DIST` | (Opcional) Ruta al build estático (`frontend/out`). Por defecto se resuelve relativo al backend compilado |

Ninguna clave secreta en variables `NEXT_PUBLIC_*`. El frontend es estático y no recibe secretos.

Todas se validan con Joi al arranque, con `allowUnknown: true`. Si falta una obligatoria, el servicio no levanta y el error dice cuál.

## Procedimiento de despliegue (orden)

1. **Supabase**: crear proyecto (región más cercana, `decisiones-abiertas.md` punto 3). Guardar la contraseña de la base en el gestor de contraseñas de la bibliotecaria.
2. **Storage**: crear bucket **privado**. Verificar que no tiene política pública.
3. **Base**: aplicar migraciones del proyecto con `prisma migrate deploy` sobre el proyecto nuevo (acá sí corresponde: es una base nueva, no un espejo legado). Cargar escuelas.
4. **Usuario inicial**: crear el usuario `ADMIN` por un comando de consola, no por la API pública. La clave inicial se cambia al primer ingreso.
5. **Render (servicio único)**: crear un Web Service desde el repositorio de GitHub.
   - Root directory: raíz del repo (vacío / `.`)
   - Region: **Oregon**
   - Plan: **Free**
   - Runtime: **Node**
   - Build command: `npm --prefix frontend ci --include=dev && NODE_ENV=production npm --prefix frontend run build && cd backend && npm ci --include=dev && npx prisma generate && npm run build`
   - `NODE_ENV=production` explícito en el build del frontend: si el entorno trae otro valor (reproducido con `development`), Next prerenderiza `/_global-error` con React de desarrollo y falla con `Cannot read properties of null (reading 'useContext')`. Además, la variable `NODE_ENV` del servicio en Render debe ser exactamente `production`.
   - `--include=dev` es obligatorio: Render define `NODE_ENV=production` y `npm ci` omitiría `@nestjs/cli`, `prisma` y `typescript`, que el build necesita. Verificado localmente con `NODE_ENV=production`: exit 0, deja `backend/dist/main.js` y `frontend/out/index.html`.
   - Error observado en el primer deploy (`nest: not found`): el build corrió sin instalar dependencias y sin el paso de frontend. Causa: comando de build por defecto (`npm run build`) con Root Directory distinto de la raíz. Solución: Root directory vacío y el comando de arriba.
   - Start command: `npm --prefix backend run start:prod` (script `node dist/main.js`; escribir exactamente `start:prod`, sin abreviar)
   - Health check path: `/api/health`
   - Variables de entorno: las de la tabla anterior (no cargar `DIRECT_URL` en Render; se usa solo para migraciones manuales).
6. **Migraciones (limitación conocida del plan Free)**: Render Free no tiene pre-deploy command. Ejecutar `prisma migrate deploy` manualmente desde una máquina de desarrollo con `DIRECT_URL` apuntando a la base de Supabase, antes o después del primer deploy según corresponda.
7. **Smoke test**: checklist de `12`.

## Operación diaria

- **Cold start (spin-down)**: Render Free duerme el servicio tras 15 minutos sin tráfico entrante y tarda ~1 minuto en despertar. Aceptable para uso de mostrador. Un keep-alive externo opcional (ping periódico a `/api/health`) lo evita, pero consume horas gratis (un servicio 24x7 usa ~720 de 750 h/mes en un mes de 30 días).
- **Proyecto pausado**: Supabase pausa proyectos gratuitos tras ~7 días sin actividad. Si la app no responde con error de base, reactivar desde el panel de Supabase. Un uso diario de la librería evita la pausa.
- **Egress**: el plan gratuito de Supabase tiene un tope mensual de tráfico. Revisar el consumo en el panel una vez por mes en el primer trimestre.

## Respaldos

| Qué | Cómo | Frecuencia | Dónde se guarda |
|---|---|---|---|
| Base de datos | Export lógico (`pg_dump` o el export del panel) | Semanal | Disco externo o nube personal, fuera de Supabase |
| Archivos | Copia completa del bucket (o de la carpeta de Drive) | Mensual | Disco externo |
| Carpeta original | Se conserva intacta | Permanente hasta confirmar la migración | Disco actual |
| Variables de entorno | Gestor de contraseñas | Al cambiar | Gestor de contraseñas |

**Prueba de restauración**: antes de dar la app por operativa, restaurar un respaldo de la base en un proyecto de prueba y confirmar que la búsqueda devuelve los mismos resultados.

## Mantenimiento automático

Dos jobs diarios, programados en el backend o con cron del servicio:

1. Borrar borradores `PENDIENTE_CARGA` de más de 24 horas y sus objetos huérfanos.
2. Purgar archivos `ELIMINADO` de más de 30 días.

Cada job registra en el log el resultado (cantidad procesada, errores), sin nombres de archivo ni URLs.

## Actualizaciones

- Dependencias: revisión mensual. Mismas versiones mayores que RHPro mientras se pueda.
- Cambios de esquema: migración Prisma, con la misma versión en todos los ambientes. Antes de aplicar en producción, probar con el respaldo.

## Regiones (decisión confirmada)

- Base: Supabase proyecto `schooltracker`, **West US (Oregon), us-west-2**, plan Free. Ref: `fusbdmpmqjtrlasbtdyl`.
- Backend + frontend estático: Render, región **Oregon** (misma región que la base; Render no tiene Sudamérica).
- Conexiones: `DATABASE_URL` por el pooler (puerto 6543, `pgbouncer=true`); `DIRECT_URL` directa (5432) para migraciones. Si la conexión directa falla por IPv6 desde la PC, usar el pooler en modo sesión (5432) como `DIRECT_URL`.

## Costos

| Concepto | Costo mensual esperado |
|---|---|
| Render Web Service (Free) | $0 (750 h/mes; un servicio 24x7 usa ~720 h/mes) |
| Supabase Free | $0 |
| Google Drive (si se usa) | $0 dentro de 15 GB |
| Dominio propio (opcional) | Costo anual del dominio |

Si el uso crece más allá de los límites gratuitos, el siguiente paso es Supabase Pro. Antes de eso, revisar el volumen real en el primer mes.
