# 11 â€” Despliegue y operaciÃ³n

## Piezas

| Pieza | Servicio | Plan |
|---|---|---|
| Frontend Next.js | Vercel | Hobby (gratis) |
| Backend NestJS | Servicio Node gratuito (tipo Render) | Gratis, **verificar lÃ­mites al desplegar** |
| Base PostgreSQL | Supabase | Free |
| Archivos | Supabase Storage (bucket privado) o Google Drive | Free (ver `03`, `decisiones-abiertas.md` punto 10) |

## Variables de entorno

Solo nombres y propÃ³sito. Los valores nunca se versionan.

### Backend

| Variable | PropÃ³sito |
|---|---|
| `DATABASE_URL` | ConexiÃ³n de Prisma (pooler de Supabase para la app) |
| `DIRECT_URL` | ConexiÃ³n directa, para migraciones |
| `JWT_SECRET` | Firma de JWT, 32+ caracteres |
| `JWT_EXPIRES_IN` | DuraciÃ³n de la sesiÃ³n, ej. `8h` |
| `CORS_ORIGINS` | Origen del frontend en Vercel |
| `STORAGE_PROVIDER` | `SUPABASE` o `GOOGLE_DRIVE` |
| `SUPABASE_URL` | Solo si `SUPABASE` |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo si `SUPABASE`. Nunca al frontend |
| `STORAGE_BUCKET` | Nombre del bucket privado |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` | Solo si `GOOGLE_DRIVE` |
| `UPLOAD_MAX_MB` | TamaÃ±o mÃ¡ximo por archivo (default 50) |
| `SIGNED_URL_TTL_SEC` | DuraciÃ³n de la descarga firmada (default 300) |
| `SWAGGER_HABILITADO` | `true` o `false` (default `false` en producciÃ³n) |
| `NODE_ENV` | `development` o `production` |

Todas se validan con Joi al arranque, con `allowUnknown: true`. Si falta una obligatoria, el servicio no levanta y el error dice cuÃ¡l.

### Frontend

| Variable | PropÃ³sito |
|---|---|
| `NEXT_PUBLIC_API_URL` | URL pÃºblica del backend |

Ninguna clave secreta en variables `NEXT_PUBLIC_*`.

## Procedimiento de despliegue (orden)

1. **Supabase**: crear proyecto (regiÃ³n mÃ¡s cercana, `decisiones-abiertas.md` punto 3). Guardar la contraseÃ±a de la base en el gestor de contraseÃ±as de la bibliotecaria.
2. **Storage**: crear bucket **privado**. Verificar que no tiene polÃ­tica pÃºblica.
3. **Base**: aplicar migraciones del proyecto con `prisma migrate deploy` sobre el proyecto nuevo (acÃ¡ sÃ­ corresponde: es una base nueva, no un espejo legado). Cargar escuelas.
4. **Usuario inicial**: crear el usuario `ADMIN` por un comando de consola, no por la API pÃºblica. La clave inicial se cambia al primer ingreso.
5. **Backend**: desplegar el servicio Node. Health check en `/health`.
6. **Frontend**: importar el repositorio en Vercel con `frontend/` como directorio raÃ­z. Configurar `NEXT_PUBLIC_API_URL`.
7. **CORS**: poner el dominio de Vercel en `CORS_ORIGINS` del backend.
8. **ImportaciÃ³n**: correr el dry-run (`10`) y revisar el reporte con la bibliotecaria antes de `--apply`.
9. **Smoke test**: checklist de `12`.

## OperaciÃ³n diaria

- **Proyecto pausado**: Supabase pausa proyectos gratuitos tras ~7 dÃ­as sin actividad. Si la app no responde con error de base, reactivar desde el panel de Supabase. Un uso diario de la librerÃ­a evita la pausa.
- **Servicio del backend dormido**: el primer request puede tardar. Aceptable para el mostrador; si molesta, un monitor externo gratuito que consulte `/health` cada 10 minutos lo evita. Verificar que el monitor no consuma otros lÃ­mites.
- **Egress**: el plan gratuito de Supabase tiene un tope mensual de trÃ¡fico. Revisar el consumo en el panel una vez por mes en el primer trimestre.

## Respaldos

| QuÃ© | CÃ³mo | Frecuencia | DÃ³nde se guarda |
|---|---|---|---|
| Base de datos | Export lÃ³gico (`pg_dump` o el export del panel) | Semanal | Disco externo o nube personal, fuera de Supabase |
| Archivos | Copia completa del bucket (o de la carpeta de Drive) | Mensual | Disco externo |
| Carpeta original | Se conserva intacta | Permanente hasta confirmar la migraciÃ³n | Disco actual |
| Variables de entorno | Gestor de contraseÃ±as | Al cambiar | Gestor de contraseÃ±as |

**Prueba de restauraciÃ³n**: antes de dar la app por operativa, restaurar un respaldo de la base en un proyecto de prueba y confirmar que la bÃºsqueda devuelve los mismos resultados.

## Mantenimiento automÃ¡tico

Dos jobs diarios, programados en el backend o con cron del servicio:

1. Borrar borradores `PENDIENTE_CARGA` de mÃ¡s de 24 horas y sus objetos huÃ©rfanos.
2. Purgar archivos `ELIMINADO` de mÃ¡s de 30 dÃ­as.

Cada job registra en el log el resultado (cantidad procesada, errores), sin nombres de archivo ni URLs.

## Actualizaciones

- Dependencias: revisiÃ³n mensual. Mismas versiones mayores que RHPro mientras se pueda.
- Cambios de esquema: migraciÃ³n Prisma, con la misma versiÃ³n en todos los ambientes. Antes de aplicar en producciÃ³n, probar con el respaldo.

## Regiones (decisiÃ³n pendiente de confirmar)

- Base: Supabase `sa-east-1` (SÃ£o Paulo) o `us-east-1` (Virginia), a elegir segÃºn la mediciÃ³n de latencia.
- Backend: Render, regiÃ³n Ohio o Virginia (Render no tiene regiÃ³n en Argentina ni en SudamÃ©rica).
- Frontend: Vercel (red global).
- Antes de T-13, medir el tiempo de una consulta de bÃºsqueda desde Argentina con cada combinaciÃ³n.

## Costos

| Concepto | Costo mensual esperado |
|---|---|
| Vercel Hobby | $0 (uso no comercial; revisar tÃ©rminos si la librerÃ­a factura por la app) |
| Servicio Node gratuito | $0 |
| Supabase Free | $0 |
| Google Drive (si se usa) | $0 dentro de 15 GB |
| Dominio propio (opcional) | Costo anual del dominio |

Si el uso crece mÃ¡s allÃ¡ de los lÃ­mites gratuitos, el siguiente paso es Supabase Pro. Antes de eso, revisar el volumen real en el primer mes.
