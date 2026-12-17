// Newsletter subscribers: public subscribe + unsubscribe flow, and admin
// list/filter/update/export/unsubscribe-link endpoints.

import crypto from 'node:crypto';
import { HttpError, problems, queryString, queryBool } from '../http.mjs';
import {
  Validator,
  // patterns,
  isUuid,
  isPlainObject,
  isValidIsoDate,
  nowIso,
  newId,
  parsePagination,
  paginated,
  likePattern,
} from '../validate.mjs';
import { makeSessionAudit } from '../auth.mjs';

const SUBSCRIBER_STATUSES = ['SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED', 'SUPPRESSED'];
const UNSUBSCRIBE_REASONS = [
  'NO_LONGER_NEEDED',
  'TOO_FREQUENT',
  'NOT_RELEVANT',
  'FOUND_MY_VENUE',
  'NEVER_SUBSCRIBED',
  'OTHER',
];
const SYSTEM_PLACEHOLDERS = new Set(['unsubscribe_url', 'unsubscribeUrl']);
const EXPORT_MAX_ROWS = 50000;

// ── stateless HMAC unsubscribe tokens (version u1) ─────────────────────────
function signStatelessPayload(signingInput, secret) {
  return crypto.createHmac('sha256', secret).update(signingInput, 'utf8').digest('base64url');
}

export function generateStatelessUnsubscribeToken(subscriberId, secret, issuedAt = Date.now()) {
  const id = Buffer.from(subscriberId, 'utf8').toString('base64url');
  const ts = Buffer.from(String(issuedAt), 'utf8').toString('base64url');
  const signingInput = `u1.${id}.${ts}`;
  return `${signingInput}.${signStatelessPayload(signingInput, secret)}`;
}

export function verifyStatelessUnsubscribeToken(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [version, id, ts, signature] = parts;
  if (version !== 'u1' || !id || !ts || !signature) return null;
  const signingInput = `${version}.${id}.${ts}`;
  const expected = signStatelessPayload(signingInput, secret);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  let subscriberId;
  let issuedAt;
  try {
    subscriberId = Buffer.from(id, 'base64url').toString('utf8');
    issuedAt = Number(Buffer.from(ts, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (subscriberId.length === 0 || !Number.isFinite(issuedAt)) return null;
  return { subscriberId, issuedAt };
}

export function maskSubscriberEmail(email) {
  const text = String(email ?? '');
  const at = text.indexOf('@');
  if (at <= 0) return '***';
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);
  if (local.length <= 2) return `${local[0] ?? ''}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function buildUnsubscribeUrl(publicBaseUrl, token) {
  const url = new URL('/unsubscribe', publicBaseUrl);
  url.searchParams.set('token', token);
  return url.toString();
}

function nowForDb() {
  return nowIso();
}

function resolveSubscriberByToken(app, token) {
  const verified = verifyStatelessUnsubscribeToken(token, app.config.sessionSecret);
  if (!verified) return null;
  return app.db.get('SELECT * FROM subscribers WHERE id = ?', verified.subscriberId) ?? null;
}

export function issueUnsubscribeToken(app, input) {
  const email = String(input.email ?? '').trim().toLowerCase();
  const existing = app.db.get('SELECT id FROM subscribers WHERE lower(email) = ?', email);
  const ts = nowForDb();
  if (existing) {
    return {
      token: generateStatelessUnsubscribeToken(existing.id, app.config.sessionSecret),
      subscriberId: existing.id,
      created: false,
    };
  }
  const id = newId();
  app.db.run(
    `INSERT INTO subscribers (id, email, name, city, phone, source, status, consent_at, subscribed_at,
       unsubscribed_at, unsubscribe_reason, unsubscribe_feedback, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, 'SUBSCRIBED', NULL, ?, NULL, NULL, NULL, ?, ?)`,
    id,
    email,
    input.name ?? null,
    input.city ?? null,
    input.source ?? 'admin_campaign',
    ts,
    ts,
    ts,
  );
  return {
    token: generateStatelessUnsubscribeToken(id, app.config.sessionSecret),
    subscriberId: id,
    created: true,
  };
}

export function captureEnquirySubscriber(app, input) {
  const email = String(input.email ?? '').trim().toLowerCase();
  if (!email) return;
  const existing = app.db.get('SELECT * FROM subscribers WHERE lower(email) = ?', email);
  const ts = nowForDb();
  if (!existing) {
    app.db.run(
      `INSERT INTO subscribers (id, email, name, city, phone, source, status, consent_at, subscribed_at,
         unsubscribed_at, unsubscribe_reason, unsubscribe_feedback, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'SUBSCRIBED', ?, ?, NULL, NULL, NULL, ?, ?)`,
      newId(),
      email,
      input.name ?? null,
      input.city ?? null,
      input.phone ?? null,
      input.source ?? 'enquiry',
      ts,
      ts,
      ts,
      ts,
    );
    return;
  }
  if (existing.status !== 'SUBSCRIBED') return;
  const sets = [];
  const params = [];
  if (!existing.name && input.name) {
    sets.push('name = ?');
    params.push(input.name);
  }
  if (!existing.city && input.city) {
    sets.push('city = ?');
    params.push(input.city);
  }
  if (!existing.phone && input.phone) {
    sets.push('phone = ?');
    params.push(input.phone);
  }
  if (!existing.source && input.source) {
    sets.push('source = ?');
    params.push(input.source);
  }
  if (!existing.consent_at) {
    sets.push('consent_at = ?');
    params.push(ts);
  }
  if (sets.length === 0) return;
  sets.push('updated_at = ?');
  params.push(ts, existing.id);
  app.db.run(`UPDATE subscribers SET ${sets.join(', ')} WHERE id = ?`, ...params);
}

function csvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

function buildFilterWhere(filter, { includeStatus = true } = {}) {
  const clauses = [];
  const params = [];
  if (includeStatus && filter.status) {
    clauses.push('status = ?');
    params.push(filter.status);
  }
  if (filter.city) {
    clauses.push('lower(coalesce(city, \'\')) = lower(?)');
    params.push(filter.city);
  }
  if (filter.source) {
    clauses.push('lower(coalesce(source, \'\')) = lower(?)');
    params.push(filter.source);
  }
  if (filter.from) {
    clauses.push('subscribed_at >= ?');
    params.push(`${filter.from}T00:00:00.000Z`);
  }
  if (filter.to) {
    clauses.push('subscribed_at <= ?');
    params.push(`${filter.to}T23:59:59.999Z`);
  }
  return { clauses, params };
}

function queryExportRows(app, filter) {
  const { clauses, params } = buildFilterWhere(filter);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return app.db.all(
    `SELECT * FROM subscribers ${where} ORDER BY subscribed_at DESC LIMIT ?`,
    ...params,
    EXPORT_MAX_ROWS,
  );
}

function validateOptionalTrimmedString(v, field, value, opts) {
  const { max, min = 1 } = opts;
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    v.add(field, `${field} must be text.`);
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    v.add(field, `${field} is required.`);
    return undefined;
  }
  if (trimmed.length > max) {
    v.add(field, `${field} must be at most ${max} characters.`);
    return undefined;
  }
  return trimmed;
}

function validateIsoDateField(v, field, value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !isValidIsoDate(value)) {
    v.add(field, 'Invalid date');
    return undefined;
  }
  return value;
}

function validateFilterFields(v, src, { includeStatus = true } = {}) {
  const out = {};
  if (includeStatus && src?.status !== undefined && src?.status !== null && src?.status !== '') {
    out.status = v.enumValue('status', src.status, SUBSCRIBER_STATUSES);
  }
  out.city = validateOptionalTrimmedString(v, 'city', src?.city, { max: 80 });
  out.source = validateOptionalTrimmedString(v, 'source', src?.source, { max: 60 });
  out.from = validateIsoDateField(v, 'from', src?.from);
  out.to = validateIsoDateField(v, 'to', src?.to);
  return out;
}

function normalizeFilterValue(value) {
  if (Array.isArray(value)) return value[0];
  if (value === undefined || value === null || value === '') return undefined;
  return String(value);
}

export function registerSubscriberRoutes(router) {
  // ── public: subscribe ───────────────────────────────────────────────────
  router.post('/api/v1/subscribers', async (ctx) => {
    const { app, body } = ctx;
    const v = new Validator();

    const email = v.email('email', body?.email, { required: true });
    if (email !== undefined && email.length > 254) {
      v.add('email', 'Enter a valid email address.');
    }
    const name = validateOptionalTrimmedString(v, 'name', body?.name, { max: 120 });
    const city = validateOptionalTrimmedString(v, 'city', body?.city, { max: 80 });
    const source = validateOptionalTrimmedString(v, 'source', body?.source, { max: 60 });
    let consent;
    if (body?.consent !== undefined && body?.consent !== null) {
      if (typeof body.consent !== 'boolean') v.add('consent', 'consent must be true or false.');
      else consent = body.consent;
    }
    v.check();
    if (email === undefined) v.check();

    const existing = app.db.get('SELECT * FROM subscribers WHERE lower(email) = ?', email);
    if (!existing) {
      const ts = nowForDb();
      try {
        app.db.run(
          `INSERT INTO subscribers (id, email, name, city, phone, source, status, consent_at, subscribed_at,
             unsubscribed_at, unsubscribe_reason, unsubscribe_feedback, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, ?, 'SUBSCRIBED', ?, ?, NULL, NULL, NULL, ?, ?)`,
          newId(),
          email,
          name ?? null,
          city ?? null,
          source ?? 'web_footer',
          consent ? ts : null,
          ts,
          ts,
          ts,
        );
      } catch {
        return {
          status: 'SUBSCRIBED',
          isNew: false,
          reactivated: false,
          message: 'You are already on the list.',
        };
      }
      return {
        status: 'SUBSCRIBED',
        isNew: true,
        reactivated: false,
        message: 'You are subscribed. Look out for curated venue ideas soon.',
      };
    }

    if (existing.status === 'SUBSCRIBED') {
      return {
        status: 'SUBSCRIBED',
        isNew: false,
        reactivated: false,
        message: 'You are already on the list.',
      };
    }

    if (existing.status === 'UNSUBSCRIBED') {
      const ts = nowForDb();
      app.db.run(
        `UPDATE subscribers
         SET status = 'SUBSCRIBED', subscribed_at = ?, unsubscribed_at = NULL,
             unsubscribe_reason = NULL, unsubscribe_feedback = NULL,
             consent_at = ?, updated_at = ?
         WHERE id = ?`,
        ts,
        consent ? ts : existing.consent_at ?? null,
        ts,
        existing.id,
      );
      return {
        status: 'SUBSCRIBED',
        isNew: false,
        reactivated: true,
        message: 'Welcome back — your subscription is active again.',
      };
    }

    return {
      status: 'SUBSCRIBED',
      isNew: false,
      reactivated: false,
      message:
        'We could not complete your request. Please contact our team for help with this address.',
    };
  });

  // ── public: verify unsubscribe token ────────────────────────────────────
  router.get('/api/v1/subscribers/unsubscribe/verify', async (ctx) => {
    const { app, query } = ctx;
    const v = new Validator();
    const tokenRaw = normalizeFilterValue(query.token);
    const token = v.string('token', tokenRaw, { min: 16, max: 256, trim: false });
    v.check();
    const row = resolveSubscriberByToken(app, token);
    if (!row) return { valid: false, alreadyUnsubscribed: false };
    return {
      valid: true,
      maskedEmail: maskSubscriberEmail(row.email),
      status: row.status,
      alreadyUnsubscribed: row.status === 'UNSUBSCRIBED',
    };
  });

  // ── public: submit unsubscribe ──────────────────────────────────────────
  router.post('/api/v1/subscribers/unsubscribe', async (ctx) => {
    const { app, body } = ctx;
    const v = new Validator();
    const token = v.string('token', body?.token, { min: 16, max: 256, trim: false });
    let reason;
    if (body?.reason !== undefined && body?.reason !== null) {
      reason = v.enumValue('reason', body.reason, UNSUBSCRIBE_REASONS);
    }
    let feedback;
    if (body?.feedback !== undefined && body?.feedback !== null) {
      if (typeof body.feedback !== 'string') v.add('feedback', 'feedback must be text.');
      else {
        const trimmed = body.feedback.trim();
        if (trimmed.length > 2000) v.add('feedback', 'feedback must be at most 2000 characters.');
        else feedback = trimmed;
      }
    }
    v.check();

    const row = resolveSubscriberByToken(app, token);
    if (!row) {
      throw new HttpError(404, 'Invalid unsubscribe link', 'This unsubscribe link is invalid.');
    }
    const trimmedFeedback = feedback ? feedback || null : null;
    const ts = nowForDb();

    if (row.status === 'UNSUBSCRIBED') {
      const sets = [];
      const params = [];
      if (reason) {
        sets.push('unsubscribe_reason = ?');
        params.push(reason);
      }
      if (trimmedFeedback) {
        sets.push('unsubscribe_feedback = ?');
        params.push(trimmedFeedback);
      }
      if (!row.unsubscribed_at) {
        sets.push('unsubscribed_at = ?');
        params.push(ts);
      }
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        params.push(ts, row.id);
        app.db.run(`UPDATE subscribers SET ${sets.join(', ')} WHERE id = ?`, ...params);
      }
      return {
        status: 'UNSUBSCRIBED',
        maskedEmail: maskSubscriberEmail(row.email),
        message: 'You are already unsubscribed. No further emails will be sent.',
      };
    }

    if (row.status === 'SUPPRESSED' || row.status === 'BOUNCED') {
      return {
        status: row.status,
        maskedEmail: maskSubscriberEmail(row.email),
        message: 'This address is already excluded from future campaigns.',
      };
    }

    app.db.run(
      `UPDATE subscribers
       SET status = 'UNSUBSCRIBED', unsubscribed_at = ?, unsubscribe_reason = ?,
           unsubscribe_feedback = ?, updated_at = ?
       WHERE id = ?`,
      ts,
      reason ?? null,
      trimmedFeedback,
      ts,
      row.id,
    );
    return {
      status: 'UNSUBSCRIBED',
      maskedEmail: maskSubscriberEmail(row.email),
      message: 'You have been unsubscribed. We are sorry to see you go.',
    };
  });

  // ── admin: list ─────────────────────────────────────────────────────────
  const requireAdmin = { auth: true };

  router.get(
    '/api/v1/admin/subscribers',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const v = new Validator();
      const statusRaw = normalizeFilterValue(query.status);
      const filters = validateFilterFields(
        v,
        {
          status: statusRaw,
          city: normalizeFilterValue(query.city),
          source: normalizeFilterValue(query.source),
          from: normalizeFilterValue(query.from),
          to: normalizeFilterValue(query.to),
        },
        { includeStatus: true },
      );
      let q;
      const qRaw = normalizeFilterValue(query.q);
      q = validateOptionalTrimmedString(v, 'q', qRaw, { max: 120 });
      v.check();

      const { clauses, params } = buildFilterWhere(filters);
      if (q) {
        const pattern = likePattern(q);
        clauses.push(
          "(lower(coalesce(email, '')) LIKE lower(?) ESCAPE '\\' OR lower(coalesce(name, '')) LIKE lower(?) ESCAPE '\\')",
        );
        params.push(pattern, pattern);
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const { page, pageSize, offset } = parsePagination(query);
      const rows = app.db.all(
        `SELECT * FROM subscribers ${where} ORDER BY subscribed_at DESC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM subscribers ${where}`, ...params)?.c ?? 0,
      );
      return paginated(rows.map(ser.subscriber), total, page, pageSize);
    },
    requireAdmin,
  );

  // ── admin: filter options ───────────────────────────────────────────────
  router.get(
    '/api/v1/admin/subscribers/filter-options',
    async (ctx) => {
      const { app } = ctx;
      const cityRows = app.db.all('SELECT DISTINCT city FROM subscribers WHERE city IS NOT NULL');
      const sourceRows = app.db.all(
        'SELECT DISTINCT source FROM subscribers WHERE source IS NOT NULL',
      );
      const normalize = (rows, field) =>
        [...new Set(rows.map((row) => String(row[field] ?? '').trim()).filter(Boolean))].sort(
          (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }),
        );
      return {
        cities: normalize(cityRows, 'city').slice(0, 500),
        sources: normalize(sourceRows, 'source').slice(0, 500),
      };
    },
    requireAdmin,
  );

  // ── admin: export CSV ───────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/subscribers/export',
    async (ctx) => {
      const { app, query } = ctx;
      const v = new Validator();
      const filters = validateFilterFields(
        v,
        {
          status: normalizeFilterValue(query.status),
          city: normalizeFilterValue(query.city),
          source: normalizeFilterValue(query.source),
          from: normalizeFilterValue(query.from),
          to: normalizeFilterValue(query.to),
        },
        { includeStatus: true },
      );
      v.check();
      const status = filters.status ?? 'SUBSCRIBED';
      const rows = queryExportRows(app, { ...filters, status });

      const lines = ['email,name,city,source,status,subscribedAt,unsubscribedAt'];
      for (const row of rows) {
        lines.push(
          [
            row.email,
            row.name ?? '',
            row.city ?? '',
            row.source ?? '',
            row.status,
            row.subscribed_at,
            row.unsubscribed_at ?? '',
          ]
            .map(csvCell)
            .join(','),
        );
      }
      const stamp = new Date().toISOString().slice(0, 10);
      return {
        __download: {
          body: Buffer.from(`${lines.join('\r\n')}\r\n`, 'utf8'),
          contentType: 'text/csv; charset=utf-8',
          fileName: `subscribers-${stamp}.csv`,
        },
      };
    },
    requireAdmin,
  );

  // ── admin: export recipients CSV ────────────────────────────────────────
  router.post(
    '/api/v1/admin/subscribers/export-recipients',
    async (ctx) => {
      const { app, body } = ctx;
      const v = new Validator();
      const rawFilters = body?.filters === undefined || body?.filters === null ? {} : body.filters;
      if (!isPlainObject(rawFilters)) {
        v.add('filters', 'filters must be an object.');
      }
      const filterSrc = isPlainObject(rawFilters) ? rawFilters : {};
      const filterErrorsBefore = Object.keys(v.errors).length;
      const filters = validateFilterFields(v, filterSrc, { includeStatus: false });
      if (Object.keys(v.errors).length > filterErrorsBefore) {
        for (const key of ['city', 'source', 'from', 'to']) {
          if (v.errors[key]) {
            v.errors[`filters.${key}`] = v.errors[key];
            delete v.errors[key];
          }
        }
      }

      let placeholders = [];
      if (body?.placeholders !== undefined && body?.placeholders !== null) {
        if (!Array.isArray(body.placeholders)) {
          v.add('placeholders', 'placeholders must be an array.');
        } else if (body.placeholders.length > 50) {
          v.add('placeholders', 'placeholders must contain at most 50 item(s).');
        } else {
          body.placeholders.forEach((item, index) => {
            if (typeof item !== 'string') {
              v.add(`placeholders.${index}`, 'Expected string');
              return;
            }
            const trimmed = item.trim();
            if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(trimmed)) {
              v.add(
                `placeholders.${index}`,
                'Placeholder must start with a letter and use only letters, numbers or underscores',
              );
              return;
            }
            if (trimmed.length > 60) {
              v.add(`placeholders.${index}`, 'Too long');
              return;
            }
            placeholders.push(trimmed);
          });
        }
      }
      v.check();

      const rows = queryExportRows(app, { ...filters, status: 'SUBSCRIBED' });
      const columns = [];
      const seenColumns = new Set();
      for (const placeholder of placeholders) {
        if (SYSTEM_PLACEHOLDERS.has(placeholder)) continue;
        const normalized = placeholder === 'unsubscribeUrl' ? 'unsubscribe_url' : placeholder;
        if (normalized === 'unsubscribe_url') continue;
        if (seenColumns.has(normalized)) continue;
        seenColumns.add(normalized);
        columns.push(normalized);
      }
      const lines = [['email', ...columns].map(csvCell).join(',')];
      const seen = new Set();
      for (const row of rows) {
        const key = String(row.email ?? '').trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const cells = [row.email];
        for (const column of columns) {
          if (column === 'name') cells.push(row.name ?? '');
          else if (column === 'city') cells.push(row.city ?? '');
          else cells.push('');
        }
        lines.push(cells.map(csvCell).join(','));
      }
      const stamp = new Date().toISOString().slice(0, 10);
      return {
        __download: {
          body: Buffer.from(`${lines.join('\r\n')}\r\n`, 'utf8'),
          contentType: 'text/csv; charset=utf-8',
          fileName: `recipients-${stamp}.csv`,
        },
      };
    },
    requireAdmin,
  );

  // ── admin: get one ──────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/subscribers/:id',
    async (ctx) => {
      const { app, params, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const row = app.db.get('SELECT * FROM subscribers WHERE id = ?', params.id);
      if (!row) {
        throw new HttpError(404, 'Subscriber not found', 'No subscriber exists for the supplied id.');
      }
      return ser.subscriber(row);
    },
    requireAdmin,
  );

  // ── admin: update status ────────────────────────────────────────────────
  router.patch(
    '/api/v1/admin/subscribers/:id',
    async (ctx) => {
      const { app, params, body, user, req, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      const status = v.enumValue('status', body?.status, SUBSCRIBER_STATUSES);
      let note;
      if (body?.note !== undefined && body?.note !== null) {
        if (typeof body.note !== 'string') v.add('note', 'note must be text.');
        else {
          const trimmed = body.note.trim();
          if (trimmed.length > 2000) v.add('note', 'note must be at most 2000 characters.');
          else note = trimmed;
        }
      }
      v.check();
      const row = app.db.get('SELECT * FROM subscribers WHERE id = ?', params.id);
      if (!row) {
        throw new HttpError(404, 'Subscriber not found', 'No subscriber exists for the supplied id.');
      }
      const ts = nowForDb();
      const sets = ['status = ?', 'updated_at = ?'];
      const values = [status, ts];
      if (status === 'UNSUBSCRIBED') {
        sets.push('unsubscribed_at = ?');
        values.push(row.unsubscribed_at ?? ts);
      } else if (status === 'SUBSCRIBED') {
        sets.push(
          'subscribed_at = ?',
          'unsubscribed_at = NULL',
          'unsubscribe_reason = NULL',
          'unsubscribe_feedback = NULL',
        );
        values.push(ts);
      }
      void note;
      values.push(params.id);
      app.db.run(`UPDATE subscribers SET ${sets.join(', ')} WHERE id = ?`, ...values);
      makeSessionAudit(app, {
        action: 'subscriber.update',
        actor: user,
        req,
        entityType: 'Subscriber',
        entityId: params.id,
        statusCode: 200,
      });
      return ser.subscriber(app.db.get('SELECT * FROM subscribers WHERE id = ?', params.id));
    },
    requireAdmin,
  );

  // ── admin: generate unsubscribe link ────────────────────────────────────
  router.post(
    '/api/v1/admin/subscribers/:id/unsubscribe-link',
    async (ctx) => {
      const { app, params, user, req } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const row = app.db.get('SELECT * FROM subscribers WHERE id = ?', params.id);
      if (!row) {
        throw new HttpError(404, 'Subscriber not found', 'No subscriber exists for the supplied id.');
      }
      if (row.status === 'SUPPRESSED' || row.status === 'BOUNCED') {
        throw new HttpError(
          400,
          'Unsubscribe link unavailable',
          'Suppressed and bounced contacts are already blocked from future campaigns.',
        );
      }
      const { token } = issueUnsubscribeToken(app, {
        email: row.email,
        name: row.name,
        city: row.city,
        source: row.source ?? 'admin_subscribers',
      });
      const unsubscribeUrl = buildUnsubscribeUrl(app.config.publicWebUrl, token);
      makeSessionAudit(app, {
        action: 'subscriber.unsubscribe_link.generate',
        actor: user,
        req,
        entityType: 'Subscriber',
        entityId: params.id,
        statusCode: 200,
      });
      return { unsubscribeUrl, invalidatesPreviousLinks: false };
    },
    requireAdmin,
  );
}

void problems;
void isUuid;
void queryBool;
void queryString;
