// Standalone Vomp Admin API — runtime configuration.
// Every value can be overridden with an environment variable (see .env.example).

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const serverRoot = path.resolve(here, '..');

function env(name, fallback = '') {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function boolEnv(name, fallback = false) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function intEnv(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function listEnv(name, fallback) {
  const raw = process.env[name];
  return String(raw ?? fallback)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const dataDir = path.resolve(env('DATA_DIR', path.join(serverRoot, 'data')));

export const config = {
  serverRoot,
  nodeEnv: env('NODE_ENV', 'development'),
  port: intEnv('PORT', intEnv('API_PORT', 4100)),
  host: env('HOST', '0.0.0.0'),

  dataDir,
  databasePath: env('DATABASE_PATH', path.join(dataDir, 'vomp-admin.sqlite')),
  uploadsDir: path.resolve(env('UPLOADS_DIR', path.join(dataDir, 'uploads'))),

  // Public origin of this API (used for media URLs and upload targets).
  // Leave empty locally to derive it from each request (http://localhost:4100).
  publicApiUrl: env('PUBLIC_API_URL', '').replace(/\/+$/, ''),
  // Public website origin used when building campaign links + unsubscribe URLs.
  publicWebUrl: env('PUBLIC_WEB_URL', 'https://venueonmyplate.in').replace(/\/+$/, ''),

  corsOrigins: listEnv(
    'CORS_ORIGINS',
    'http://localhost:5173,http://127.0.0.1:5173,https://dev-admin.venueonmyplate.com',
  ),

  // Dedicated Redis for this admin stack (sessions + login throttling).
  // When empty or unreachable the API transparently falls back to an in-process store.
  redisUrl: env('REDIS_URL', ''),
  redisKeyPrefix: env('REDIS_KEY_PREFIX', 'vomp:'),

  // Auth
  jwtAccessSecret: env('JWT_ACCESS_SECRET', 'dev-only-vomp-access-secret-change-me'),
  jwtAccessTtlSeconds: intEnv('JWT_ACCESS_TTL_SECONDS', 900),
  sessionSecret: env('SESSION_SECRET', env('JWT_REFRESH_SECRET', 'dev-only-vomp-session-secret-change-me')),
  sessionTtlSeconds: intEnv('SESSION_TTL_SECONDS', 7 * 24 * 60 * 60),
  cookieName: env('COOKIE_NAME', 'vomp_admin_refresh'),
  cookieSameSite: env('COOKIE_SAMESITE', 'Lax'), // Lax | Strict | None
  cookieSecure: env('COOKIE_SECURE', 'auto').toLowerCase(), // auto | true | false
  cookieDomain: env('COOKIE_DOMAIN', ''),

  // Seeded super-admin (only created when the users table is empty)
  seedAdminEmail: env('SEED_ADMIN_EMAIL', 'admin@venueonmyplate.local').toLowerCase(),
  seedAdminPassword: env('SEED_ADMIN_PASSWORD', 'VompAdmin@2026#Change'),
  seedAdminMobile: env('SEED_ADMIN_MOBILE', '+919400000001'),
  seedDemoData: boolEnv('SEED_DEMO_DATA', true),

  // Login throttling
  loginMaxAttempts: intEnv('LOGIN_MAX_ATTEMPTS', 10),
  loginWindowSeconds: intEnv('LOGIN_WINDOW_SECONDS', 300),

  // SQL runner (super admin only, off by default)
  sqlRunnerEnabled: boolEnv('ENABLE_DB_QUERY_RUNNER', false),
  sqlRunnerPhrase: env('SQL_RUNNER_CONFIRMATION_PHRASE', 'RUN SQL'),
  sqlRunnerMaxPreviewRows: intEnv('SQL_RUNNER_MAX_PREVIEW_ROWS', 100),

  // Mail / SMS integration readiness flags surfaced in Settings -> env-status
  integrations: {
    mailDriver: env('MAIL_DRIVER', 'console'),
    zeptomailToken: env('ZEPTOMAIL_TOKEN', ''),
    mailFrom: env('MAIL_FROM', ''),
    mailReplyTo: env('MAIL_REPLY_TO', ''),
    adminAlertEmail: env('ADMIN_ALERT_EMAIL', ''),
    msg91AuthKey: env('MSG91_AUTH_KEY', ''),
    msg91SenderId: env('MSG91_SENDER_ID', ''),
    msg91OtpTemplateId: env('MSG91_OTP_TEMPLATE_ID', ''),
    ipHashSalt: env('IP_HASH_SALT', ''),
  },
};

export const isProduction = config.nodeEnv === 'production';
