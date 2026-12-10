import Joi from 'joi';

const POSTGRES_URL = /^postgres(ql)?:\/\//i;

const EXPIRES_IN = /^\d+(\.\d+)?\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?|y|years?)?$/i;

const VERDADEROS = ['1', 'si', 'true', 'on', 'enabled'];

/**
 * Boolean environment flag. Avoid `Joi.boolean()`: it only accepts true/false,
 * while the project also accepts 1/0, si/no, on/off and enabled.
 */
const flag = (porDefecto = ''): Joi.StringSchema =>
  Joi.string()
    .trim()
    .lowercase()
    .allow('', '1', '0', 'si', 'no', 'true', 'false', 'on', 'off', 'enabled')
    .default(porDefecto);

export const esVerdadero = (valor: string | undefined): boolean =>
  VERDADEROS.includes((valor ?? '').trim().toLowerCase());

const enteroDesde = (minimo: number): Joi.NumberSchema =>
  Joi.number().integer().min(minimo);

const requeridoSi = (proveedor: 'SUPABASE' | 'GOOGLE_DRIVE', schema: Joi.Schema): Joi.Schema =>
  schema.when('STORAGE_PROVIDER', {
    is: proveedor,
    // oxlint-disable-next-line unicorn/no-thenable -- `then` is the Joi.when option key, not a thenable
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  });

export const envSchema = Joi.object({
  // --- Server -----------------------------------------------------------------
  PORT: Joi.number().port().default(4000),
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),

  // --- Database (Supabase Postgres) -------------------------------------------
  // DIRECT_URL is required for Prisma migrations (direct connection, no pooler).
  DATABASE_URL: Joi.string()
    .trim()
    .pattern(POSTGRES_URL, 'formato postgresql://usuario:clave@host:puerto/base')
    .required(),
  DIRECT_URL: Joi.string()
    .trim()
    .pattern(POSTGRES_URL, 'formato postgresql://usuario:clave@host:puerto/base')
    .required(),

  // --- Authentication ---------------------------------------------------------
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().trim().pattern(EXPIRES_IN).default('8h'),
  CORS_ORIGINS: Joi.string().trim().min(1).required(),

  // --- Storage ----------------------------------------------------------------
  STORAGE_PROVIDER: Joi.string().trim().valid('SUPABASE', 'GOOGLE_DRIVE').required(),
  SUPABASE_URL: requeridoSi(
    'SUPABASE',
    Joi.string().trim().uri({ scheme: ['http', 'https'] }),
  ),
  SUPABASE_SERVICE_ROLE_KEY: requeridoSi('SUPABASE', Joi.string().trim()),
  STORAGE_BUCKET: requeridoSi('SUPABASE', Joi.string().trim()),
  GOOGLE_CLIENT_ID: requeridoSi('GOOGLE_DRIVE', Joi.string().trim()),
  GOOGLE_CLIENT_SECRET: requeridoSi('GOOGLE_DRIVE', Joi.string().trim()),
  GOOGLE_REFRESH_TOKEN: requeridoSi('GOOGLE_DRIVE', Joi.string().trim()),
  GOOGLE_DRIVE_FOLDER_ID: requeridoSi('GOOGLE_DRIVE', Joi.string().trim()),
  UPLOAD_MAX_MB: enteroDesde(1).default(20),
  SIGNED_URL_TTL_SEC: enteroDesde(1).default(300),

  // --- Documentation ----------------------------------------------------------
  SWAGGER_HABILITADO: flag(),

  // --- Frontend estático (servicio único) ------------------------------------
  // Ruta al build exportado del frontend (frontend/out). Opcional: por defecto se
  // resuelve relativo al backend compilado. Si no existe, la API sigue funcionando.
  FRONTEND_DIST: Joi.string().trim().allow('').optional(),
});

/**
 * `allowUnknown: true` keeps OS variables (APPDATA, USERNAME, ...) from failing
 * startup. `abortEarly: false` reports every bad variable at once.
 */
export const envValidationOptions = {
  libraryOptions: {
    allowUnknown: true,
    abortEarly: false,
    convert: true,
  } satisfies Joi.ValidationOptions,
};
