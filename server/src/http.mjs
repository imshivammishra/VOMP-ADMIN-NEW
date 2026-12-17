// Tiny HTTP framework built on node:http — router, RFC 7807 problems, JSON body
// parsing, cookies, CORS helpers.

export class HttpError extends Error {
  constructor(status, title, detail, errors, extra = {}) {
    super(detail || title);
    this.name = 'HttpError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.errors = errors;
    this.type = 'about:blank';
    this.extra = extra;
  }
}

export const problems = {
  badRequest(detail = 'The request is invalid.', errors) {
    return new HttpError(400, 'Bad Request', detail, errors);
  },
  validation(errors, detail = 'Please fix the highlighted fields.') {
    return new HttpError(400, 'Validation failed', detail, errors);
  },
  unauthorized(detail = 'Authentication required.') {
    return new HttpError(401, 'Unauthorized', detail);
  },
  forbidden(detail = 'You do not have permission to perform this action.') {
    return new HttpError(403, 'Forbidden', detail);
  },
  notFound(detail = 'The requested resource was not found.') {
    return new HttpError(404, 'Not Found', detail);
  },
  conflict(detail = 'The resource conflicts with an existing record.', errors) {
    return new HttpError(409, 'Conflict', detail, errors);
  },
  tooManyRequests(detail = 'Too many requests. Please try again later.', retryAfterSeconds = 60) {
    return new HttpError(429, 'Too Many Requests', detail, undefined, { retryAfterSeconds });
  },
  payloadTooLarge(detail = 'The request payload is too large.') {
    return new HttpError(413, 'Payload Too Large', detail);
  },
  internal(detail = 'Something went wrong on the server.') {
    return new HttpError(500, 'Internal Server Error', detail);
  },
};

function compilePattern(pattern) {
  const keys = [];
  const tokens = pattern.split('/').filter((segment, index) => !(index === 0 && segment === ''));
  let regexSource = '^';
  for (const token of tokens) {
    if (token === '*') {
      keys.push('*');
      regexSource += '/(.*)';
    } else if (token.startsWith(':')) {
      keys.push(token.slice(1));
      regexSource += '/([^/]+)';
    } else {
      regexSource += '/' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  if (tokens.length === 0) regexSource += '/';
  regexSource += '/?$';
  return { regex: new RegExp(regexSource), keys };
}

export function createRouter() {
  const routes = [];
  const router = {
    routes,
    add(method, pattern, handler, options = {}) {
      const { regex, keys } = compilePattern(pattern);
      routes.push({ method: method.toUpperCase(), pattern, regex, keys, handler, options });
      return router;
    },
    match(method, pathname) {
      const upper = method.toUpperCase();
      for (const route of routes) {
        if (route.method !== upper) continue;
        const m = route.regex.exec(pathname);
        if (!m) continue;
        const params = {};
        route.keys.forEach((key, index) => {
          try {
            params[key] = decodeURIComponent(m[index + 1]);
          } catch {
            params[key] = m[index + 1];
          }
        });
        return { route, params };
      }
      return null;
    },
  };
  for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
    router[method] = (pattern, handler, options) => router.add(method.toUpperCase(), pattern, handler, options);
  }
  return router;
}

export function parseQuery(searchParams) {
  const query = {};
  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    query[key] = values.length > 1 ? values : values[0];
  }
  return query;
}

export function queryString(query, key, fallback = undefined) {
  const value = query[key];
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(value)) return value[0] ?? fallback;
  const text = String(value);
  return text === '' ? fallback : text;
}

export function queryBool(query, key, fallback = undefined) {
  const value = queryString(query, key);
  if (value === undefined) return fallback;
  const lower = String(value).toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(lower)) return true;
  if (['false', '0', 'no', 'off'].includes(lower)) return false;
  return fallback;
}

export function queryInt(query, key, fallback = undefined) {
  const value = queryString(query, key);
  if (value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function queryList(query, key) {
  const value = query[key];
  if (value === undefined || value === null) return undefined;
  const list = (Array.isArray(value) ? value : [value])
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length > 0 ? Array.from(new Set(list)) : undefined;
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const raw = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(raw);
    } catch {
      out[name] = raw;
    }
  }
  return out;
}

export function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? '/'}`);
  if (options.maxAge !== undefined && options.maxAge !== null) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (options.domain) parts.push(`Domain=${options.domain}`);
  parts.push(`SameSite=${options.sameSite ?? 'Lax'}`);
  if (options.secure) parts.push('Secure');
  if (options.httpOnly !== false) parts.push('HttpOnly');
  return parts.join('; ');
}

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().replace(/^::ffff:/, '');
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  return String(req.socket?.remoteAddress ?? '').replace(/^::ffff:/, '') || 'unknown';
}

export function readRawBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const fail = (error) => {
      if (done) return;
      done = true;
      reject(error);
    };
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limitBytes) {
        req.pause();
        fail(problems.payloadTooLarge(`Request body exceeds the ${Math.round(limitBytes / (1024 * 1024))} MB limit.`));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (error) => fail(error));
    req.on('aborted', () => fail(problems.badRequest('Request was aborted before the body was received.')));
  });
}

export function applyCors(req, res, config) {
  const origin = req.headers.origin;
  if (!origin) return false;
  const allowed = config.corsOrigins.includes(origin);
  if (!allowed) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    req.headers['access-control-request-headers'] ||
      'Content-Type, Authorization, Accept, x-upload-token, X-Requested-With',
  );
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Type');
  return true;
}

export function sendProblem(res, error, instance) {
  const status = error instanceof HttpError ? error.status : 500;
  const title = error instanceof HttpError ? error.title : 'Internal Server Error';
  const detail = error instanceof HttpError ? error.detail : 'Something went wrong on the server.';
  const payload = {
    type: error?.type || 'about:blank',
    title,
    status,
    detail: detail || title,
    instance,
  };
  if (error?.errors && Object.keys(error.errors).length > 0) payload.errors = error.errors;
  if (error?.extra?.retryAfterSeconds) res.setHeader('Retry-After', String(error.extra.retryAfterSeconds));
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}

export function sendResult(res, result, defaultStatus = 200) {
  if (result && typeof result === 'object' && result.__download) {
    const download = result.__download;
    const body = Buffer.isBuffer(download.body) ? download.body : Buffer.from(String(download.body ?? ''), 'utf8');
    const fileName = download.fileName || 'download.bin';
    const asciiName = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    res.statusCode = download.status ?? 200;
    res.setHeader('Content-Type', download.contentType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${download.inline ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    );
    res.setHeader('Content-Length', body.length);
    res.end(body);
    return;
  }

  if (result === undefined) {
    res.statusCode = defaultStatus === 200 ? 204 : defaultStatus;
    res.end();
    return;
  }

  const body = JSON.stringify(result);
  res.statusCode = defaultStatus;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}
