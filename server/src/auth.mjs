// Authentication primitives: scrypt password hashes, HS256 access tokens, and
// opaque refresh sessions persisted in the dedicated Redis store.

import crypto from 'node:crypto';
import { problems, parseCookies, serializeCookie, getClientIp } from './http.mjs';
import { nowIso } from './validate.mjs';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, saltB64, hashB64] = String(stored || '').split('$');
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');
    const actual = crypto.scryptSync(String(password), salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function signJwt(payload, secret, ttlSeconds) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSeconds };
  const head = b64url(JSON.stringify(header));
  const bodyPart = b64url(JSON.stringify(body));
  const signature = crypto.createHmac('sha256', secret).update(`${head}.${bodyPart}`).digest('base64url');
  return `${head}.${bodyPart}.${signature}`;
}

export function verifyJwt(token, secret) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [head, bodyPart, signature] = parts;
    const expected = crypto.createHmac('sha256', secret).update(`${head}.${bodyPart}`).digest('base64url');
    if (signature.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(bodyPart, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (payload.typ !== 'access') return null;
    return payload;
  } catch {
    return null;
  }
}

export function publicUser(row) {
  return {
    id: row.id,
    mobile: row.mobile,
    name: row.name ?? null,
    role: row.role,
  };
}

export function isAdminRole(role) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

function sessionKey(token) {
  return `session:${crypto.createHash('sha256').update(String(token)).digest('hex')}`;
}

export function issueAccessToken(app, user) {
  return signJwt(
    { sub: user.id, role: user.role, typ: 'access' },
    app.config.jwtAccessSecret,
    app.config.jwtAccessTtlSeconds,
  );
}

export async function createRefreshSession(app, userId) {
  const token = crypto.randomBytes(48).toString('base64url');
  const now = Date.now();
  const record = {
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + app.config.sessionTtlSeconds * 1000).toISOString(),
  };
  await app.store.set(sessionKey(token), JSON.stringify(record), app.config.sessionTtlSeconds);
  return token;
}

export async function readRefreshSession(app, token) {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const raw = await app.store.get(sessionKey(token));
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    if (!record?.userId) return null;
    if (record.expiresAt && Date.parse(record.expiresAt) <= Date.now()) return null;
    return record;
  } catch {
    return null;
  }
}

export async function destroyRefreshSession(app, token) {
  if (!token) return;
  await app.store.del(sessionKey(token));
}

export function buildCookie(app, req, token, maxAgeSeconds) {
  const { cookieSameSite, cookieSecure, cookieDomain } = app.config;
  const secure =
    cookieSecure === 'auto'
      ? req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted)
      : cookieSecure === 'true';
  const sameSite = ['Lax', 'Strict', 'None'].includes(cookieSameSite) ? cookieSameSite : 'Lax';
  return serializeCookie(app.config.cookieName, token, {
    maxAge: maxAgeSeconds,
    sameSite,
    secure: secure || sameSite === 'None',
    httpOnly: true,
    path: '/',
    domain: cookieDomain || undefined,
  });
}

export function clearCookie(app, req) {
  return buildCookie(app, req, '', 0);
}

export function readRefreshCookie(app, req) {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[app.config.cookieName] || null;
}

export async function buildSessionResponse(app, req, user, refreshToken) {
  return {
    session: {
      accessToken: issueAccessToken(app, user),
      user: publicUser(user),
    },
    cookie: buildCookie(app, req, refreshToken, app.config.sessionTtlSeconds),
  };
}

export async function authenticateRequest(app, req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) throw problems.unauthorized('Authentication required. Please sign in.');
  const payload = verifyJwt(match[1], app.config.jwtAccessSecret);
  if (!payload) throw problems.unauthorized('Your session has expired. Please sign in again.');
  const user = app.db.get('SELECT * FROM users WHERE id = ?', payload.sub);
  if (!user || !isAdminRole(user.role)) {
    throw problems.unauthorized('Your account no longer has admin access.');
  }
  return user;
}

export function getRequestIp(req) {
  return getClientIp(req);
}

export function makeSessionAudit(app, { action, actor, req, entityType, entityId, statusCode = 200 }) {
  app.db.run(
    `INSERT INTO audit_log (id, action, actor_id, actor_name, entity_type, entity_id, ip_address, status_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(),
    action,
    actor?.id ?? null,
    actor?.name ?? actor?.email ?? null,
    entityType ?? null,
    entityId ?? null,
    getRequestIp(req),
    statusCode,
    nowIso(),
  );
}
