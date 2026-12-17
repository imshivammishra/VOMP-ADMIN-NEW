// i18n: public translation dictionaries + admin key/translation management.

import { HttpError, problems, queryString } from '../http.mjs';
import { Validator, patterns, nowIso, parsePagination, likePattern } from '../validate.mjs';
import { makeSessionAudit } from '../auth.mjs';

const SUPPORTED_LOCALES = ['en'];

function normalizeLocale(locale) {
  return SUPPORTED_LOCALES.includes(locale) ? locale : 'en';
}

function prefixForKey(key) {
  const parts = String(key).split('.');
  if (parts.length >= 3) return `${parts[0]}.${parts[1]}.${parts[2]}`;
  if (parts.length >= 2) return `${parts[0]}.${parts[1]}`;
  return parts[0] ?? 'misc';
}

function escapeLikePrefix(prefix) {
  return String(prefix).replace(/[\\%_]/g, (m) => `\\${m}`);
}

function validateLocale(v, field, raw, defaultValue = 'en') {
  if (raw === undefined || raw === null) return defaultValue;
  if (typeof raw !== 'string') {
    v.add(field, 'Locale must look like en or en-IN');
    return undefined;
  }
  if (raw.length < 2 || raw.length > 10 || !patterns.locale.test(raw)) {
    v.add(field, 'Locale must look like en or en-IN');
    return undefined;
  }
  return raw;
}

export function registerI18nRoutes(router) {
  // ── public ──────────────────────────────────────────────────────────────
  router.get('/api/v1/public/i18n', async (ctx) => {
    const { app, query } = ctx;
    const raw = queryString(query, 'locale');
    const v = new Validator();
    const locale = validateLocale(v, 'locale', raw, 'en');
    v.check();
    const rows = app.db.all(
      `SELECT key, value FROM i18n_translations
       WHERE locale = ? AND active = 1 AND value != ''
       ORDER BY key ASC`,
      normalizeLocale(locale),
    );
    const dict = {};
    for (const row of rows) {
      const value = String(row.value ?? '').trim();
      if (value) dict[row.key] = value;
    }
    return dict;
  });

  router.get('/api/v1/public/i18n/locales', async () => {
    return { locales: [...SUPPORTED_LOCALES] };
  });

  // ── admin: list ─────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/i18n/keys',
    async (ctx) => {
      const { app, query } = ctx;
      const v = new Validator();
      const qRaw = queryString(query, 'q');
      const prefixRaw = queryString(query, 'prefix');
      const statusRaw = queryString(query, 'status');

      let q;
      if (qRaw !== undefined) {
        q = v.string('q', qRaw, { min: 1 });
      }
      let prefix;
      if (prefixRaw !== undefined) {
        prefix = v.string('prefix', prefixRaw, { min: 1, max: 255 });
      }
      let status;
      if (statusRaw !== undefined) {
        status = v.enumValue('status', statusRaw, ['complete', 'missing', 'inactive']);
      }
      v.check();

      const { page, pageSize, offset } = parsePagination(query);

      const clauses = [];
      const params = [];
      if (prefix) {
        clauses.push("t.key LIKE ? ESCAPE '\\'");
        params.push(`${escapeLikePrefix(prefix)}%`);
      }
      if (q && q.trim()) {
        const pattern = likePattern(q.trim());
        clauses.push(
          "(lower(t.key) LIKE lower(?) ESCAPE '\\' OR lower(coalesce(k.admin_label, '')) LIKE lower(?) ESCAPE '\\' OR lower(t.value) LIKE lower(?) ESCAPE '\\')",
        );
        params.push(pattern, pattern, pattern);
      }
      if (status === 'inactive') {
        clauses.push("t.locale = 'en' AND t.active = 0");
      } else if (status === 'missing') {
        clauses.push("t.locale = 'en' AND t.active = 1 AND t.value = ''");
      } else if (status === 'complete') {
        clauses.push("t.locale = 'en' AND t.active = 1 AND t.value != ''");
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

      const baseFrom = `
        FROM i18n_translations t
        LEFT JOIN i18n_keys k ON k.key = t.key
      `;

      const keyRows = app.db.all(
        `SELECT DISTINCT t.key AS key ${baseFrom} ${where} ORDER BY t.key ASC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      const totalRow = app.db.get(
        `SELECT COUNT(DISTINCT t.key) AS c ${baseFrom} ${where}`,
        ...params,
      );
      const total = Number(totalRow?.c ?? 0);

      const allKeyRows = app.db.all(`SELECT DISTINCT t.key AS key ${baseFrom} ORDER BY t.key ASC`);
      const prefixes = [...new Set(allKeyRows.map((row) => prefixForKey(row.key)))];

      const complete = Number(
        app.db.get(
          "SELECT COUNT(*) AS c FROM i18n_translations WHERE locale = 'en' AND active = 1 AND value != ''",
        )?.c ?? 0,
      );
      const missing = Number(
        app.db.get(
          "SELECT COUNT(*) AS c FROM i18n_translations WHERE locale = 'en' AND active = 1 AND value = ''",
        )?.c ?? 0,
      );
      const inactive = Number(
        app.db.get(
          "SELECT COUNT(*) AS c FROM i18n_translations WHERE locale = 'en' AND active = 0",
        )?.c ?? 0,
      );

      const pageKeys = keyRows.map((row) => row.key);
      let translationRows = [];
      if (pageKeys.length > 0) {
        const placeholders = pageKeys.map(() => '?').join(', ');
        translationRows = app.db.all(
          `SELECT t.key, t.locale, t.value, t.active, k.admin_label
           FROM i18n_translations t
           LEFT JOIN i18n_keys k ON k.key = t.key
           WHERE t.key IN (${placeholders})
           ORDER BY t.key ASC, t.locale ASC`,
          ...pageKeys,
        );
      }

      const grouped = new Map();
      for (const row of translationRows) {
        let entry = grouped.get(row.key);
        if (!entry) {
          entry = { key: row.key, adminLabel: row.admin_label ?? null, translations: {} };
          grouped.set(row.key, entry);
        }
        entry.translations[row.locale] = {
          value: row.value ?? '',
          active: Boolean(row.active),
        };
        if (row.admin_label) entry.adminLabel = row.admin_label;
      }

      return {
        keys: [...grouped.values()],
        prefixes,
        counts: { complete, missing, inactive },
        page,
        pageSize,
        total,
      };
    },
    { auth: true },
  );

  // ── admin: get one key ──────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/i18n/keys/:key',
    async (ctx) => {
      const { app, params } = ctx;
      const v = new Validator();
      const key = v.string('key', params.key, {
        min: 3,
        max: 255,
        pattern: patterns.i18nKey,
        patternMessage: 'Use lowercase keys like p.home.hero.title',
        label: 'Key',
      });
      v.check();
      const rows = app.db.all(
        `SELECT t.key, t.locale, t.value, t.active, k.admin_label
         FROM i18n_translations t
         LEFT JOIN i18n_keys k ON k.key = t.key
         WHERE t.key = ?
         ORDER BY t.locale ASC`,
        key,
      );
      if (rows.length === 0) {
        throw new HttpError(404, 'Translation key not found', `No translation key exists for "${key}".`);
      }
      return groupRows(rows);
    },
    { auth: true },
  );

  // ── admin: update/upsert one key + locale value ─────────────────────────
  router.put(
    '/api/v1/admin/i18n/keys/:key',
    async (ctx) => {
      const { app, body, params, user, req } = ctx;
      const v = new Validator();
      const key = v.string('key', params.key, {
        min: 3,
        max: 255,
        pattern: patterns.i18nKey,
        patternMessage: 'Use lowercase keys like p.home.hero.title',
        label: 'Key',
      });

      let adminLabel;
      if (body?.adminLabel !== undefined && body?.adminLabel !== null) {
        adminLabel = v.string('adminLabel', body.adminLabel, {
          required: true,
          min: 0,
          max: 255,
          trim: false,
          label: 'adminLabel',
        });
      }

      let value;
      if (body?.value === undefined || body?.value === null) {
        v.add('value', 'Required');
      } else if (typeof body.value !== 'string') {
        v.add('value', 'Expected string');
      } else if (body.value.length > 10000) {
        v.add('value', `value must be at most 10000 characters.`);
      } else {
        value = body.value;
      }

      let active = true;
      if (body?.active !== undefined && body?.active !== null) {
        if (typeof body.active !== 'boolean') v.add('active', 'active must be true or false.');
        else active = body.active;
      }

      const locale = validateLocale(v, 'locale', body?.locale, 'en');
      v.check();

      const ts = nowIso();
      const { transaction } = ctx.helpers;
      transaction(() => {
        const existingKey = app.db.get('SELECT key FROM i18n_keys WHERE key = ?', key);
        if (!existingKey) {
          app.db.run(
            'INSERT INTO i18n_keys (key, admin_label, created_at, updated_at) VALUES (?, ?, ?, ?)',
            key,
            adminLabel ?? null,
            ts,
            ts,
          );
        } else {
          if (adminLabel !== undefined) {
            app.db.run(
              'UPDATE i18n_keys SET admin_label = ?, updated_at = ? WHERE key = ?',
              adminLabel,
              ts,
              key,
            );
          } else {
            app.db.run('UPDATE i18n_keys SET updated_at = ? WHERE key = ?', ts, key);
          }
        }
        app.db.run(
          `INSERT INTO i18n_translations (key, locale, value, active, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(key, locale) DO UPDATE SET
             value = excluded.value,
             active = excluded.active,
             updated_at = excluded.updated_at`,
          key,
          normalizeLocale(locale),
          value,
          active ? 1 : 0,
          ts,
        );
      });

      makeSessionAudit(app, {
        action: 'i18n.update',
        actor: user,
        req,
        entityType: 'I18nTranslation',
        entityId: key,
        statusCode: 200,
      });

      const rows = app.db.all(
        `SELECT t.key, t.locale, t.value, t.active, k.admin_label
         FROM i18n_translations t
         LEFT JOIN i18n_keys k ON k.key = t.key
         WHERE t.key = ?
         ORDER BY t.locale ASC`,
        key,
      );
      return groupRows(rows);
    },
    { auth: true },
  );
}

function groupRows(rows) {
  const grouped = new Map();
  for (const row of rows) {
    let entry = grouped.get(row.key);
    if (!entry) {
      entry = { key: row.key, adminLabel: row.admin_label ?? null, translations: {} };
      grouped.set(row.key, entry);
    }
    entry.translations[row.locale] = {
      value: row.value ?? '',
      active: Boolean(row.active),
    };
    if (row.admin_label) entry.adminLabel = row.admin_label;
  }
  return [...grouped.values()][0];
}

void problems;

