// Standalone Vomp Admin API bootstrap.
//
// - Loads optional server/.env (explicit process env always wins).
// - Opens the SQLite database + uploads directory and runs idempotent seeds.
// - Connects the dedicated Redis store (falls back to in-process memory).
// - Registers every route module on the dependency-free router.
// - Serves JSON (RFC 7807 problems), raw upload PUTs, and /uploads/* files.

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.resolve(here, '..', '.env');
if (fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch (error) {
    console.warn(`[env] Could not load ${envFile}: ${error?.message ?? error}`);
  }
}

const { config } = await import('./config.mjs');
const { openDatabase, createDbHelpers } = await import('./db.mjs');
const { seedDatabase } = await import('./seed.mjs');
const { createStore } = await import('./redis.mjs');
const {
  createRouter,
  parseQuery,
  applyCors,
  sendProblem,
  sendResult,
  readRawBody,
  getClientIp,
  HttpError,
  problems,
} = await import('./http.mjs');
const { authenticateRequest } = await import('./auth.mjs');
const { makeSerializers } = await import('./serializers.mjs');

const logger = console;
const JSON_BODY_LIMIT = Number(process.env.JSON_BODY_LIMIT_BYTES) > 0
  ? Number(process.env.JSON_BODY_LIMIT_BYTES)
  : 6 * 1024 * 1024;

// ── App context ───────────────────────────────────────────────────────────────

const db = openDatabase(config.databasePath);
const helpers = createDbHelpers(db);
seedDatabase(db, config, logger);

const store = await createStore({
  redisUrl: config.redisUrl,
  keyPrefix: config.redisKeyPrefix,
  logger,
});

const fallbackBaseUrl = config.publicApiUrl || `http://localhost:${config.port}`;
const app = {
  config,
  db,
  helpers,
  store,
  ser: makeSerializers(db, fallbackBaseUrl),
};

// ── Router + routes ───────────────────────────────────────────────────────────

const router = createRouter();

router.get('/api/v1/health', async () => ({
  status: 'ok',
  service: 'vomp-admin-api',
  database: 'sqlite',
  store: store.kind ?? 'memory',
  time: new Date().toISOString(),
}));

const routeRegistrations = [
  ['./routes/auth.mjs', 'registerAuthRoutes'],
  ['./routes/settings.mjs', 'registerSettingsRoutes'],
  ['./routes/media.mjs', 'registerMediaRoutes'],
  ['./routes/filters.mjs', 'registerFilterRoutes'],
  ['./routes/locations.mjs', 'registerLocationRoutes'],
  ['./routes/venues.mjs', 'registerVenueRoutes'],
  ['./routes/reels.mjs', 'registerReelRoutes'],
  ['./routes/i18n.mjs', 'registerI18nRoutes'],
  ['./routes/audit.mjs', 'registerAuditRoutes'],
  ['./routes/subscribers.mjs', 'registerSubscriberRoutes'],
  ['./routes/enquiries.mjs', 'registerEnquiryRoutes'],
  ['./routes/messaging.mjs', 'registerMessagingRoutes'],
];

for (const [modulePath, exportName] of routeRegistrations) {
  const mod = await import(modulePath);
  if (typeof mod[exportName] !== 'function') {
    throw new Error(`Route module ${modulePath} does not export ${exportName}()`);
  }
  mod[exportName](router, app);
}

// ── Request helpers ───────────────────────────────────────────────────────────

function baseUrlFor(req) {
  if (config.publicApiUrl) return config.publicApiUrl;
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    (typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : '') ||
    (req.socket?.encrypted ? 'https' : 'http');
  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : '') ||
    req.headers.host ||
    `localhost:${config.port}`;
  return `${proto}://${host}`;
}

function isRawUploadRoute(route) {
  return (
    route.pattern === '/api/v1/media/upload/:mediaId' ||
    route.pattern === '/api/v1/media/quotation/upload/:uploadId'
  );
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, JSON_BODY_LIMIT);
  if (raw.length === 0) return undefined;
  const text = raw.toString('utf8');
  if (text.trim().length === 0) return undefined;
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  try {
    return JSON.parse(text);
  } catch {
    throw problems.badRequest('Invalid JSON body.');
  }
}

// ── HTTP server ───────────────────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  const method = String(req.method || 'GET').toUpperCase();
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    sendProblem(res, problems.badRequest('Invalid request URL.'), '/');
    return;
  }
  const pathname = url.pathname;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const corsApplied = applyCors(req, res, config);
  if (method === 'OPTIONS') {
    res.statusCode = corsApplied ? 204 : 403;
    res.setHeader('Content-Length', '0');
    res.end();
    return;
  }

  const matched = router.match(method, pathname);
  if (!matched) {
    sendProblem(
      res,
      new HttpError(404, 'Not Found', `No route matches ${method} ${pathname}.`),
      pathname,
    );
    return;
  }

  const { route, params } = matched;
  const options = route.options ?? {};

  try {
    let user = null;
    if (options.auth) {
      user = await authenticateRequest(app, req);
      if (options.superAdmin && user.role !== 'SUPER_ADMIN') {
        throw problems.forbidden('Only a super admin can perform this action.');
      }
    }

    let body;
    let rawReader = null;
    if (isRawUploadRoute(route)) {
      rawReader = (limit) => readRawBody(req, limit ?? JSON_BODY_LIMIT);
    } else if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      body = await readJsonBody(req);
    }

    const baseUrl = baseUrlFor(req);
    const ctx = {
      app,
      req,
      res,
      params,
      query: parseQuery(url.searchParams),
      body,
      user,
      ip: getClientIp(req),
      baseUrl,
      ser: makeSerializers(db, baseUrl),
      now: new Date().toISOString(),
      helpers,
      readRaw: rawReader ?? ((limit) => readRawBody(req, limit ?? JSON_BODY_LIMIT)),
    };

    const result = await route.handler(ctx);
    if (res.writableEnded || res.headersSent) return;
    sendResult(res, result, options.status ?? 200);
  } catch (error) {
    if (res.writableEnded) return;
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof HttpError) {
      sendProblem(res, error, pathname);
      return;
    }
    logger.error(`[api] ${method} ${pathname} failed:`, error);
    sendProblem(res, problems.internal(), pathname);
  }
});

server.requestTimeout = 0;
server.headersTimeout = 65_000;
server.keepAliveTimeout = 65_000;

server.listen(config.port, config.host, () => {
  logger.info(`[api] Vomp Admin API listening on http://${config.host}:${config.port}`);
  logger.info(`[api] SQLite: ${config.databasePath}`);
  logger.info(`[api] Uploads: ${config.uploadsDir}`);
  logger.info(`[api] CORS origins: ${config.corsOrigins.join(', ')}`);
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`[api] ${signal} received — shutting down.`);
  server.close(() => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
  });
  try {
    await store.close?.();
  } catch {
    /* ignore */
  }
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
