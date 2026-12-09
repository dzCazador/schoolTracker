# 03 — Arquitectura y stack

## Resumen de decisiones

| Área | Decisión | Alternativa descartada y motivo |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind 4, shadcn/radix, sonner, lucide | — (igual que RHPro) |
| Backend | NestJS 12, TypeScript 6, Prisma 5.22, class-validator, Joi, @nestjs/swagger, @nestjs/jwt, argon2 | — (igual que RHPro) |
| Base de datos | **PostgreSQL en Supabase (plan gratuito)** | SQLite: necesita disco persistente. Vercel no lo tiene (ver límites) |
| Archivos | **Supabase Storage, bucket privado** por defecto. **Google Drive** como adaptador alternativo (ver sección siguiente) | Guardar archivos en la base o en el disco del backend: se pierden o crecen sin control |
| Autenticación | JWT propio emitido por Nest, contraseñas con argon2id | Supabase Auth: dejaría dos fuentes de verdad para permisos |
| Frontend hosting | Vercel (plan Hobby) | — |
| Backend hosting | Servicio Node gratuito tipo Render (a confirmar al desplegar) | Backend en Vercel: más frágil con Nest y sin ventaja para esta carga |

### Por qué no SQLite

SQLite es un archivo en disco. Vercel ejecuta funciones con sistema de archivos efímero: el archivo se pierde en cada despliegue o reinicio. Para usar SQLite habría que alquilar un servidor con disco (VPS), lo que deja de ser gratis. Como los archivos ya van a Supabase, usar también su Postgres gratuito simplifica el despliegue. El schema de Prisma se mantiene portable: si más adelante se quiere SQLite en un VPS, el cambio es el `provider` y ajustar tipos.

### Regla de SQL Server de RHPro

`AGENTS.md` de RHPro obliga a SQL Server como motor por defecto. Es una regla de ese sistema legado, no de este proyecto. No aplica acá.

## Límites gratuitos que condicionan el diseño

| Servicio | Límite relevante | Consecuencia en el diseño |
|---|---|---|
| Vercel Functions (Hobby) | Body de request máximo 4,5 MB; 413 si se excede | Los archivos **no pasan por la API**: se suben directo a Supabase con URL firmada (`06`) |
| Supabase Free | 500 MB de base; 1 GB de storage; ~5 GB de egress por mes | El corpus actual ocupa ~102 MB: entra con holgura. Medir egress si crece el uso |
| Supabase Free | Proyecto se pausa tras ~7 días sin actividad | Ver operación en `11`: no se pierde data, pero hay que reactivarlo |
| Supabase Free | Sin backups automáticos | Respaldo propio obligatorio (`07`, `11`) |
| Servicio Node gratuito | Suele dormirse sin tráfico y tardar en despertar | Aceptable para uso de mostrador; confirmar límites vigentes al desplegar |

Las cifras se tomaron de la documentación pública consultada al armar esta spec. **Verificarlas antes de desplegar**, porque los planes cambian.

## Almacenamiento: Supabase Storage o Google Drive

El backend accede a los archivos solo a través de un puerto `StoragePort` (operaciones: `iniciarSubida`, `confirmarSubida`, `obtenerEnlaceDescarga`, `eliminar`). Hay dos adaptadores; se elige uno por variable de entorno. La base de datos no cambia.

### Google Drive: qué implica

| Punto | Realidad verificada |
|---|---|
| Cuenta de servicio | No tiene cuota de almacenamiento y **no puede ser dueña de archivos**. Solo sirve con una **Unidad compartida** |
| Unidad compartida | Requiere Google Workspace de pago. En una cuenta gratuita de Gmail no está disponible |
| Alternativa sin Workspace | OAuth 2.0 con la cuenta de la librería: el backend actúa como esa cuenta. Usa su cuota gratuita (15 GB compartidos con Gmail y Fotos) |
| Subida | Desde el backend o con sesión reanudable firmada. El navegador nunca recibe el token de la cuenta |
| Descarga | No hay URL firmada equivalente. Opciones: el backend hace de proxy (stream), o enlace con permiso restringido. Recomendado: proxy, para no exponer archivos |
| Token de OAuth | Si la app de Google Cloud queda en modo "Testing", el refresh token expira a los pocos días. Hay que publicar la app o usar una cuenta de tipo interna. **Verificar al configurar** |
| Cuotas de la API | Límites por minuto por usuario y por proyecto. Con el volumen de la librería no son un problema |
| Ventaja | La bibliotecaria puede ver y ordenar los archivos desde Drive directamente |

### Comparación

| Criterio | Supabase Storage | Google Drive (OAuth de la librería) |
|---|---|---|
| Costo | Gratis hasta 1 GB | Gratis, 15 GB compartidos con Gmail |
| Descarga segura | URL firmada de 5 minutos | Proxy por el backend |
| Complejidad de configuración | Baja | Media: consentimiento OAuth, refresh token, pantalla de consentimiento |
| Dependencia de cuenta personal | No | Sí: si se pierde o se bloquea la cuenta, se pierden los archivos |
| Acceso manual a los archivos | Dashboard de Supabase | Carpeta de Drive conocida |

**Recomendación:** Supabase por defecto, porque el manejo de permisos es más simple y la descarga queda firmada. Drive es viable si la bibliotecaria prefiere tener los archivos a la vista en su cuenta. Ambas opciones quedan en `decisiones-abiertas.md`, punto 10.

## Diagrama

```
 Navegador (bibliotecaria, profesor, mostrador)
   │  HTML/JS                         │  JSON + Bearer JWT
   ▼                                  ▼
 Next.js en Vercel ───────────►  API NestJS (servicio Node gratuito)
                                      │ Prisma                 │ service key (solo backend)
                                      ▼                        ▼
                               PostgreSQL (Supabase)   Storage privado (Supabase)
                                                              ▲
 Subida y descarga: el navegador usa URLs firmadas ───────────┘
```

## Estructura del repositorio (propuesta)

```
schoolTracker/
  odd/                 ← esta especificación
  backend/             ← NestJS + Prisma (módulos por dominio)
  frontend/            ← Next.js App Router
  docs/                ← guía de uso para bibliotecaria y profesores (fase de cierre)
```

Sin carpeta `deploy/` ni `knowledge/` en v1: no hay legado que mantener.

## Reglas de arquitectura (heredadas de RHPro)

- **Backend por dominio**: `auth/`, `escuelas/`, `profesores/`, `materias/`, `documentos/`, `usuarios/`, `auditoria/`. Cada módulo con `dto/`, controller, service y module.
- **DTOs con class-validator**; cadenas recortadas con `@Transform`.
- **Respuesta estándar**: `{ success, data, meta? }` con `meta = { total, limit, offset }` en listados.
- **Errores**: `ConflictException` para duplicados, `NotFoundException` solo si el service lo lanza, `UnprocessableEntityException` para validación de archivo.
- **Configuración**: `.env` validado con Joi al arranque (`src/config/env.validation.ts`), `allowUnknown: true`, y cada variable nueva se agrega en tres lugares: esquema, lectura y `.env.example`.
- **Swagger** en `/api` con `@ApiTags` y `@ApiOperation` en español. Desactivado en producción salvo que se pida lo contrario.
- **Guard JWT global** con `@Public()` solo en login. Autorización por rol con un decorador `@Roles()`.
- **Auditoría**: todo alta, cambio o baja de documento o usuario se escribe en `auditoria` dentro de la misma transacción.
- **Frontend**: un solo helper `apiFetch` que no dispara requests sin token; servicios en `app/services/<modulo>/`.
- **Imports**: seguir la convención de imports del backend de RHPro al crear el proyecto (verificar en su `tsconfig`).

## Versiones

Las versiones de RHPro (`backend/package.json` y `frontend/package.json`) son la referencia. Al crear el proyecto se toman las mismas versiones mayores. Prisma se queda en 5.22 para coincidir con RHPro; la migración a Prisma 7 es un tema aparte (`RHPro/specs/prisma7-impacto-migracion.md`).
