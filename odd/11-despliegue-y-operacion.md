# 11 — Despliegue y operación

## Piezas

| Pieza | Servicio | Plan |
|---|---|---|
| Frontend Next.js | Vercel | Hobby (gratis) |
| Backend NestJS | Servicio Node gratuito (tipo Render) | Gratis, **verificar límites al desplegar** |
| Base PostgreSQL | Supabase | Free |
| Archivos | Supabase Storage (bucket privado) o Google Drive | Free (ver `03`, `decisiones-abiertas.md` punto 10) |

## Variables de entorno

Solo nombres y propósito. Los valores nunca se versionan.

### Backend

| Variable | Propósito |
|---|---|
| `DATABASE_URL` | Conexión de Prisma (pooler de Supabase para la app) |
| `DIRECT_URL` | Conexión directa, para migraciones |
| `JWT_SECRET` | Firma de JWT, 32+ caracteres |
| `JWT_EXPIRES_IN` | Duración de la sesión, ej. `8h` |
| `CORS_ORIGINS` | Origen del frontend en Vercel |
| `STORAGE_PROVIDER` | `SUPABASE` o `GOOGLE_DRIVE` |
| `SUPABASE_URL` | Solo si `SUPABASE` |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo si `SUPABASE`. Nunca al frontend |
| `STORAGE_BUCKET` | Nombre del bucket privado |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` | Solo si `GOOGLE_DRIVE` |
| `UPLOAD_MAX_MB` | Tamaño máximo por archivo (default 50) |
| `SIGNED_URL_TTL_SEC` | Duración de la descarga firmada (default 300) |
| `SWAGGER_HABILITADO` | `true` o `false` (default `false` en producción) |
| `NODE_ENV` | `development` o `production` |

Todas se validan con Joi al arranque, con `allowUnknown: true`. Si falta una obligatoria, el servicio no levanta y el error dice cuál.

### Frontend

| Variable | Propósito |
|---|---|
| `NEXT_PUBLIC_API_URL` | URL pública del backend |

Ninguna clave secreta en variables `NEXT_PUBLIC_*`.

## Procedimiento de despliegue (orden)

1. **Supabase**: crear proyecto (región más cercana, `decisiones-abiertas.md` punto 3). Guardar la contraseña de la base en el gestor de contraseñas de la bibliotecaria.
2. **Storage**: crear bucket **privado**. Verificar que no tiene política pública.
3. **Base**: aplicar migraciones del proyecto con `prisma migrate deploy` sobre el proyecto nuevo (acá sí corresponde: es una base nueva, no un espejo legado). Cargar escuelas.
4. **Usuario inicial**: crear el usuario `ADMIN` por un comando de consola, no por la API pública. La clave inicial se cambia al primer ingreso.
5. **Backend**: desplegar el servicio Node. Health check en `/health`.
6. **Frontend**: importar el repositorio en Vercel con `frontend/` como directorio raíz. Configurar `NEXT_PUBLIC_API_URL`.
7. **CORS**: poner el dominio de Vercel en `CORS_ORIGINS` del backend.
8. **Importación**: correr el dry-run (`10`) y revisar el reporte con la bibliotecaria antes de `--apply`.
9. **Smoke test**: checklist de `12`.

## Operación diaria

- **Proyecto pausado**: Supabase pausa proyectos gratuitos tras ~7 días sin actividad. Si la app no responde con error de base, reactivar desde el panel de Supabase. Un uso diario de la librería evita la pausa.
- **Servicio del backend dormido**: el primer request puede tardar. Aceptable para el mostrador; si molesta, un monitor externo gratuito que consulte `/health` cada 10 minutos lo evita. Verificar que el monitor no consuma otros límites.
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

## Regiones (decisión pendiente de confirmar)

- Base: Supabase proyecto `schooltracker`, **West US (Oregon), us-west-2**, plan Free. Ref: `fusbdmpmqjtrlasbtdyl`.
- Backend: Render, región **Oregon** (misma región que la base; Render no tiene Sudamérica).
- Frontend: Vercel (red global).
- Conexiones: `DATABASE_URL` por el pooler (puerto 6543, `pgbouncer=true`); `DIRECT_URL` directa (5432) para migraciones. Si la conexión directa falla por IPv6 desde la PC, usar el pooler en modo sesión (5432) como `DIRECT_URL`.

## Costos

| Concepto | Costo mensual esperado |
|---|---|
| Vercel Hobby | $0 (uso no comercial; revisar términos si la librería factura por la app) |
| Servicio Node gratuito | $0 |
| Supabase Free | $0 |
| Google Drive (si se usa) | $0 dentro de 15 GB |
| Dominio propio (opcional) | Costo anual del dominio |

Si el uso crece más allá de los límites gratuitos, el siguiente paso es Supabase Pro. Antes de eso, revisar el volumen real en el primer mes.
