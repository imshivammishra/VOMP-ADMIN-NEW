// Admin settings + env status, SQL runner, campaign links, footer popular
// cities, contact offices, and the public settings endpoint.

import {
  problems,
  queryString,
  // queryBool,
  // queryInt,
  // queryList,
} from '../http.mjs';
import { Validator, isUuid, nowIso, newId } from '../validate.mjs';
import {
  SETTINGS_REGISTRY,
  SETTINGS_BY_KEY,
  validateSettingValue,
  decodeSettingValue,
  readSettingsMap,
} from '../settings-registry.mjs';
import { makeSessionAudit } from '../auth.mjs';

const _JSON_NULL = 'null';

function jsonValue(value) {
  return JSON.stringify(value === undefined ? null : value);
}

// ── campaign link URL builder ────────────────────────────────────────────────
export function buildCampaignUrl(webBase, link, cityName) {
  const base = String(webBase || 'https://venueonmyplate.in').replace(/\/+$/, '');
  const paths = {
    home: '/',
    venues: '/venues',
    price_beat: '/price-beat-challenge',
    venue_detail: link.venue_slug ? `/venue/${link.venue_slug}` : '/venues',
  };
  const url = new URL(base + (paths[link.landing_page] ?? '/'));
  if (link.landing_page !== 'price_beat') url.searchParams.set('popup', link.popup);
  url.searchParams.set('utm_source', link.utm_source);
  url.searchParams.set('utm_medium', link.utm_medium);
  url.searchParams.set('utm_campaign', link.utm_campaign || 'campaign_name');
  if (cityName && link.landing_page !== 'price_beat' && link.landing_page !== 'venue_detail') {
    url.searchParams.set('city', cityName);
  }
  return url.toString();
}

function campaignLinkRow(app, id) {
  return app.db.get(
    `SELECT cl.*, ci.name AS city_name FROM campaign_links cl
     LEFT JOIN location_cities ci ON ci.id = cl.city_id WHERE cl.id = ?`,
    id,
  );
}

// ── contact offices ─────────────────────────────────────────────────────────
const OFFICE_TEXT_RULES = {
  officeTypeLabel: { min: 2, max: 60 },
  addressLine2: { min: 2, max: 180 },
  description: { min: 8, max: 240 },
  state: { min: 2, max: 120 },
  postalCode: { min: 3, max: 16 },
  mapUrl: { url: true, max: 500 },
};

function optionalOfficeText(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Validate an office payload. When `partial` is true only provided keys are validated. */
function validateOfficePayload(payload, { partial = false } = {}) {
  const v = new Validator();
  const out = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(payload ?? {}, key);
  const requireIfFull = (key) => !partial || has(key);

  if (requireIfFull('countryCode') || has('countryCode')) {
    const raw = optionalOfficeText(payload?.countryCode);
    if (raw === null) out.countryCode = null;
    else if (typeof raw !== 'string' || !/^[a-zA-Z]{2}$/.test(raw)) {
      v.add('countryCode', 'Country code must be a 2-letter ISO code.');
    } else out.countryCode = raw.toLowerCase();
  }

  const readString = (key, min, max) => {
    if (!has(key) && partial) return;
    const value = payload?.[key];
    if (typeof value !== 'string') {
      v.add(key, `${key} is required.`);
      return;
    }
    const text = value.trim();
    if (text.length < min) v.add(key, `${key} must be at least ${min} characters.`);
    else if (text.length > max) v.add(key, `${key} must be at most ${max} characters.`);
    else out[key] = text;
  };

  readString('title', 2, 120);
  readString('addressLine1', 4, 320);
  readString('city', 2, 120);
  readString('country', 2, 120);

  for (const [key, rule] of Object.entries(OFFICE_TEXT_RULES)) {
    if (!has(key) && partial) continue;
    const value = optionalOfficeText(payload?.[key]);
    if (value === null) {
      out[key] = null;
      continue;
    }
    if (typeof value !== 'string') {
      v.add(key, `${key} must be text.`);
      continue;
    }
    if (value.length < rule.min) v.add(key, `${key} must be at least ${rule.min} characters.`);
    else if (value.length > rule.max) v.add(key, `${key} must be at most ${rule.max} characters.`);
    else if (rule.url) {
      try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocol');
        out[key] = value;
      } catch {
        v.add(key, 'Enter a valid http(s) URL.');
      }
    } else out[key] = value;
  }

  if (!partial || has('phone')) {
    const phone = optionalOfficeText(payload?.phone);
    if (phone === null) out.phone = null;
    else if (typeof phone !== 'string' || !/^\+91[6-9]\d{9}$/.test(phone)) {
      v.add('phone', 'Phone must be a valid Indian mobile number in +91XXXXXXXXXX format.');
    } else out.phone = phone;
  }

  if (!partial || has('sortOrder')) {
    const raw = payload?.sortOrder === undefined || payload?.sortOrder === null ? 0 : Number(payload.sortOrder);
    if (!Number.isInteger(raw) || raw < 0 || raw > 50) {
      v.add('sortOrder', 'Sort order must be a whole number between 0 and 50.');
    } else out.sortOrder = raw;
  }
  if (!partial || has('isFeatured')) {
    const raw = payload?.isFeatured === undefined ? false : payload.isFeatured;
    if (typeof raw !== 'boolean') v.add('isFeatured', 'isFeatured must be true or false.');
    else out.isFeatured = raw;
  }
  if (!partial || has('isActive')) {
    const raw = payload?.isActive === undefined ? true : payload.isActive;
    if (typeof raw !== 'boolean') v.add('isActive', 'isActive must be true or false.');
    else out.isActive = raw;
  }
  v.check();
  return out;
}

function assertActiveOfficeCap(app, nextIsActive, excludeId = null) {
  if (!nextIsActive) return;
  const row = app.db.get(
    'SELECT COUNT(*) AS c FROM contact_offices WHERE is_active = 1 AND id <> ?',
    excludeId ?? '',
  );
  if (Number(row?.c ?? 0) >= 4) {
    throw problems.validation(
      { isActive: ['At most 4 contact offices can be active at once. Deactivate another office first.'] },
      'Please fix the highlighted fields.',
    );
  }
}

// ── SQL runner helpers ──────────────────────────────────────────────────────
const DDL_OR_TX_KEYWORDS = new Set([
  'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'ATTACH', 'DETACH', 'PRAGMA', 'VACUUM', 'REINDEX',
  'BEGIN', 'COMMIT', 'END', 'ROLLBACK', 'SAVEPOINT', 'RELEASE', 'ANALYZE', 'GRANT', 'REVOKE',
  'EXPLAIN', 'MERGE', 'CALL', 'EXEC', 'EXECUTE', 'PREPARE', 'DEALLOCATE', 'COPY',
  'LOCK', 'UNLOCK', 'SET', 'RESET', 'SHOW', 'USE', 'LOAD', 'IMPORT', 'EXPORT', 'TRIGGER',
]);
const READ_KEYWORDS = new Set(['SELECT', 'WITH', 'VALUES']);
const WRITE_KEYWORDS = new Set(['INSERT', 'UPDATE', 'DELETE']);
const BLOCKED_PATTERNS = [
  { regex: /\bload_extension\b/i, message: 'load_extension() is blocked.' },
  { regex: /\breadfile\s*\(/i, message: 'readfile() is blocked.' },
  { regex: /\bwritefile\s*\(/i, message: 'writefile() is blocked.' },
  { regex: /\bedit\s*\(/i, message: 'edit() is blocked.' },
  { regex: /\bfts3_tokenizer\b/i, message: 'fts3_tokenizer() is blocked.' },
  { regex: /\bsqlite_dbpage\b/i, message: 'sqlite_dbpage is blocked.' },
  { regex: /\bsqlite_dbdata\b/i, message: 'sqlite_dbdata is blocked.' },
  { regex: /\brandomblob\s*\(/i, message: 'randomblob() is blocked in the SQL runner.' },
  { regex: /\bzeroblob\s*\(/i, message: 'zeroblob() is blocked in the SQL runner.' },
  { regex: /\bsqlite_compileoption/i, message: 'sqlite_compileoption functions are blocked.' },
];

function stripSqlComments(sql) {
  // Remove -- line comments, /* */ block comments, and string literals when
  // scanning for keywords (literals are replaced with '' so keywords inside
  // strings do not trip the guard).
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === '-' && next === '-') {
      while (i < n && sql[i] !== '\n') i += 1;
      out += ' ';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i += 1;
      while (i < n) {
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      out += "''";
      continue;
    }
    if (ch === '[') {
      while (i < n && sql[i] !== ']') i += 1;
      i += 1;
      out += "''";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** Validate one SQL statement. Returns { clean, keyword, statementType, writeQuery, displaySql }. */
export function analyzeSql(rawSql) {
  const sql = String(rawSql ?? '').trim();
  if (!sql) throw problems.badRequest('Enter a SQL statement.');
  if (sql.length > 20000) throw problems.badRequest('Keep SQL under 20,000 characters.');

  // Detect multiple statements using a scanner that ignores comments + literals.
  const scanned = stripSqlComments(sql);
  const withoutTrailingSemicolon = scanned.trim().replace(/;+\s*$/, '');
  if (withoutTrailingSemicolon.includes(';')) {
    throw problems.badRequest('Only one SQL statement is allowed per request.');
  }

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(scanned)) throw problems.badRequest(rule.message);
  }

  const firstMatch = /^\s*\(*\s*([A-Za-z]+)/.exec(withoutTrailingSemicolon);
  const keyword = (firstMatch?.[1] ?? '').toUpperCase();
  if (!keyword) throw problems.badRequest('The SQL statement could not be parsed.');
  if (keyword === 'REPLACE' || DDL_OR_TX_KEYWORDS.has(keyword)) {
    throw problems.badRequest(
      `The ${keyword} statement is not allowed in the SQL runner. Only SELECT, INSERT, UPDATE and DELETE statements are supported.`,
    );
  }
  if (!READ_KEYWORDS.has(keyword) && !WRITE_KEYWORDS.has(keyword)) {
    throw problems.badRequest(
      `${keyword} statements are not allowed. Only SELECT, INSERT, UPDATE and DELETE statements are supported.`,
    );
  }

  // Scan every keyword token of the (comment/literal-free) statement for
  // blocked keywords used as secondary verbs (e.g. `WITH ... DELETE FROM`).
  const tokens = withoutTrailingSemicolon.match(/[A-Za-z_]+/g) ?? [];
  const upperTokens = tokens.map((t) => t.toUpperCase());
  for (const token of upperTokens) {
    if (DDL_OR_TX_KEYWORDS.has(token) && token !== 'SET' && token !== 'END') {
      // Allow column names like `created_at`? They are single identifiers, not
      // matching these keywords. Block only exact keyword tokens.
      throw problems.badRequest(`${token} is not allowed in the SQL runner.`);
    }
  }
  if (keyword === 'WITH') {
    const forbidden = upperTokens.find((t) => WRITE_KEYWORDS.has(t));
    if (forbidden) {
      throw problems.badRequest('Data-changing statements inside WITH are not allowed in the SQL runner.');
    }
  }

  let statementType = 'read';
  let writeQuery = false;
  if (WRITE_KEYWORDS.has(keyword)) {
    statementType = 'write';
    writeQuery = true;
    if (keyword === 'UPDATE' || keyword === 'DELETE') {
      // Require a WHERE clause for UPDATE/DELETE to avoid accidental full-table writes.
      if (!/\bwhere\b/i.test(withoutTrailingSemicolon)) {
        throw problems.badRequest(`${keyword} statements must include a WHERE clause in the SQL runner.`);
      }
      if (/\bwhere\b\s+(1\s*=\s*1|true)\b/i.test(withoutTrailingSemicolon)) {
        throw problems.badRequest('A WHERE clause that matches every row is blocked in the SQL runner.');
      }
    }
  }

  const clean = sql.replace(/;+\s*$/, '');
  return { clean, keyword, statementType, writeQuery };
}

function cellValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'string') return value;
  if (value instanceof Uint8Array) return `<blob ${value.byteLength} bytes>`;
  return String(value);
}

function sqlRunnerStatus(app) {
  return {
    enabled: Boolean(app.config.sqlRunnerEnabled),
    allowedStatements: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
    confirmationPhrase: app.config.sqlRunnerPhrase,
    maxPreviewRows: app.config.sqlRunnerMaxPreviewRows,
    statementTimeoutMs: 5000,
    lockTimeoutMs: 2000,
  };
}

export function registerSettingsRoutes(router) {
  // ── admin settings ──────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/settings',
    async (ctx) => {
      const { app, ser } = ctx;
      const rows = app.db.all('SELECT key, value FROM settings');
      const stored = new Map(rows.map((row) => [row.key, row.value]));
      return {
        items: SETTINGS_REGISTRY.map((entry) => {
          let value = entry.default;
          if (stored.has(entry.key)) value = decodeSettingValue(stored.get(entry.key), entry.default);
          return ser.settingEntry(entry, value);
        }),
      };
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/settings',
    async (ctx) => {
      const { app, body, user, req, ser } = ctx;
      const items = body?.items;
      if (!Array.isArray(items) || items.length === 0) {
        throw problems.validation({ items: ['Provide at least one setting to update.'] });
      }
      const errors = {};
      const updates = [];
      items.forEach((item, index) => {
        const key = item?.key;
        const entry = SETTINGS_BY_KEY.get(key);
        if (!entry) {
          (errors[`items.${index}.key`] ||= []).push('Unknown setting key.');
          return;
        }
        const result = validateSettingValue(key, item?.value);
        if (!result.ok) {
          (errors[key] ||= []).push(result.message);
          return;
        }
        updates.push({ key, value: result.value });
      });
      if (Object.keys(errors).length > 0) throw problems.validation(errors);

      const ts = nowIso();
      const { transaction } = ctx.helpers;
      transaction(() => {
        for (const update of updates) {
          app.db.run(
            `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            update.key,
            jsonValue(update.value),
            ts,
          );
        }
      });
      makeSessionAudit(app, {
        action: 'settings.update',
        actor: user,
        req,
        entityType: 'settings',
        entityId: null,
        statusCode: 200,
      });
      const rows = app.db.all('SELECT key, value FROM settings');
      const stored = new Map(rows.map((row) => [row.key, row.value]));
      return {
        items: SETTINGS_REGISTRY.map((entry) => {
          let value = entry.default;
          if (stored.has(entry.key)) value = decodeSettingValue(stored.get(entry.key), entry.default);
          return ser.settingEntry(entry, value);
        }),
      };
    },
    { auth: true },
  );

  router.get(
    '/api/v1/admin/settings/env-status',
    async (ctx) => {
      const { app } = ctx;
      const cfg = app.config;
      const integrations = cfg.integrations;
      const mailDriver = ['auto', 'console', 'zeptomail'].includes(integrations.mailDriver)
        ? integrations.mailDriver
        : 'auto';
      const nodeEnv = ['development', 'test', 'production'].includes(cfg.nodeEnv)
        ? cfg.nodeEnv
        : 'production';
      return {
        storage: {
          configured: true,
          provider: 'local',
          publicBaseUrlConfigured: Boolean(cfg.publicApiUrl),
        },
        messaging: {
          mailDriver,
          zeptomailConfigured: Boolean(integrations.zeptomailToken),
          fromConfigured: Boolean(integrations.mailFrom),
          replyToConfigured: Boolean(integrations.mailReplyTo),
          adminAlertsConfigured: Boolean(integrations.adminAlertEmail),
          msg91Configured: Boolean(integrations.msg91AuthKey),
          senderIdConfigured: Boolean(integrations.msg91SenderId),
          otpTemplateConfigured: Boolean(integrations.msg91OtpTemplateId),
        },
        auth: {
          accessSecretConfigured: Boolean(process.env.JWT_ACCESS_SECRET),
          refreshSecretConfigured: Boolean(process.env.SESSION_SECRET || process.env.JWT_REFRESH_SECRET),
        },
        tracking: {
          ipSaltConfigured: Boolean(integrations.ipHashSalt),
        },
        nodeEnv,
      };
    },
    { auth: true },
  );

  // ── SQL runner ──────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/settings/sql-runner/status',
    async (ctx) => sqlRunnerStatus(ctx.app),
    { auth: true, superAdmin: true },
  );

  router.post(
    '/api/v1/admin/settings/sql-runner',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      if (!app.config.sqlRunnerEnabled) {
        throw problems.forbidden(
          'The SQL runner is disabled. Set ENABLE_DB_QUERY_RUNNER=true in the API environment to use it.',
        );
      }
      const v = new Validator();
      const sqlText = v.string('sql', body?.sql, { min: 1, max: 20000, label: 'SQL' });
      const mode = v.enumValue('mode', body?.mode ?? 'preview', ['preview', 'execute'], { label: 'Mode' });
      let phrase = body?.confirmationPhrase;
      if (phrase !== undefined && phrase !== null && typeof phrase !== 'string') {
        v.add('confirmationPhrase', 'Confirmation phrase must be text.');
      }
      v.check();

      let analyzed;
      try {
        analyzed = analyzeSql(sqlText);
      } catch (error) {
        makeSessionAudit(app, {
          action: 'settings.sql_runner.run',
          actor: user,
          req,
          entityType: 'sql_runner',
          entityId: null,
          statusCode: 400,
        });
        throw error;
      }

      const executeWrite = analyzed.writeQuery && mode === 'execute';
      if (executeWrite) {
        const supplied = typeof phrase === 'string' ? phrase.trim() : '';
        if (supplied !== app.config.sqlRunnerPhrase) {
          makeSessionAudit(app, {
            action: 'settings.sql_runner.run',
            actor: user,
            req,
            entityType: 'sql_runner',
            entityId: null,
            statusCode: 400,
          });
          throw problems.validation(
            { confirmationPhrase: [`Type "${app.config.sqlRunnerPhrase}" exactly to confirm a write query.`] },
            'Confirmation phrase does not match.',
          );
        }
      }

      const started = Date.now();
      const maxRows = app.config.sqlRunnerMaxPreviewRows;
      const notices = [];
      let columns = [];
      let rows = [];
      let truncated = false;
      let rowCount = null;
      let committed = false;

      try {
        if (analyzed.statementType === 'read') {
          const stmt = app.db.raw.prepare(analyzed.clean);
          const collected = [];
          let cols = [];
          if (typeof stmt.iterate === 'function') {
            for (const row of stmt.iterate()) {
              if (collected.length === 0) cols = Object.keys(row);
              if (collected.length >= maxRows) {
                truncated = true;
                break;
              }
              collected.push(row);
            }
          } else {
            const all = stmt.all();
            if (all.length > 0) cols = Object.keys(all[0]);
            if (all.length > maxRows) truncated = true;
            collected.push(...all.slice(0, maxRows));
          }
          columns = cols;
          rows = collected.map((row) => {
            const out = {};
            for (const col of cols) out[col] = cellValue(row[col]);
            return out;
          });
          rowCount = rows.length;
          if (truncated) notices.push(`Result truncated to the first ${maxRows} rows.`);
        } else {
          const hasReturning = /\breturning\b/i.test(analyzed.clean);
          const { transaction } = ctx.helpers;
          const runWrite = () => {
            const stmt = app.db.raw.prepare(analyzed.clean);
            if (hasReturning) {
              const all = stmt.all();
              const cols = all.length > 0 ? Object.keys(all[0]) : [];
              columns = cols;
              rows = all.slice(0, maxRows).map((row) => {
                const out = {};
                for (const col of cols) out[col] = cellValue(row[col]);
                return out;
              });
              if (all.length > maxRows) truncated = true;
              return all.length;
            }
            const result = stmt.run();
            return Number(result.changes ?? 0);
          };
          if (executeWrite) {
            rowCount = transaction(runWrite);
            committed = true;
          } else {
            let previewCount = 0;
            try {
              app.db.exec('BEGIN IMMEDIATE');
              previewCount = runWrite();
            } finally {
              try {
                app.db.exec('ROLLBACK');
              } catch {
                /* ignore */
              }
            }
            rowCount = previewCount;
            committed = false;
            notices.push('Preview only — the transaction was rolled back and no changes were committed.');
          }
        }
      } catch (error) {
        makeSessionAudit(app, {
          action: 'settings.sql_runner.run',
          actor: user,
          req,
          entityType: 'sql_runner',
          entityId: null,
          statusCode: 400,
        });
        const message = String(error?.message ?? 'The SQL statement failed.').slice(0, 500);
        throw problems.badRequest(`SQL error: ${message}`);
      }

      const durationMs = Date.now() - started;
      makeSessionAudit(app, {
        action: 'settings.sql_runner.run',
        actor: user,
        req,
        entityType: 'sql_runner',
        entityId: null,
        statusCode: 200,
      });

      let summary;
      if (analyzed.writeQuery) {
        if (committed) summary = `${analyzed.keyword} committed — ${rowCount ?? 0} row(s) affected.`;
        else summary = `${analyzed.keyword} preview — ${rowCount ?? 0} row(s) would be affected. Nothing was committed.`;
      } else {
        summary = `Returned ${rowCount ?? 0} row(s) in ${durationMs} ms.`;
      }

      return {
        mode,
        statementType: analyzed.statementType,
        statementKeyword: analyzed.keyword,
        writeQuery: analyzed.writeQuery,
        committed,
        rowCount,
        columns,
        rows,
        truncated,
        durationMs,
        summary,
        notices,
      };
    },
    { auth: true, superAdmin: true },
  );

  // ── campaign links ──────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/settings/campaign-links',
    async (ctx) => {
      const rows = ctx.app.db.all(
        `SELECT cl.*, ci.name AS city_name FROM campaign_links cl
         LEFT JOIN location_cities ci ON ci.id = cl.city_id
         ORDER BY cl.created_at DESC`,
      );
      return {
        items: rows.map((row) => ({
          ...ctx.ser.campaignLink(row),
          url: buildCampaignUrl(ctx.app.config.publicWebUrl, row, row.city_name),
        })),
      };
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/settings/campaign-links',
    async (ctx) => {
      const { app, body } = ctx;
      const v = new Validator();
      const popup = v.enumValue('popup', body?.popup, ['lead', 'shortlist', 'contact'], { label: 'Popup' });
      const utmSource = v.enumValue(
        'utmSource',
        body?.utmSource,
        ['instagram', 'facebook', 'google_ads', 'youtube', 'linkedin'],
        { label: 'UTM source' },
      );
      const utmMedium = v.enumValue(
        'utmMedium',
        body?.utmMedium,
        ['paid_social', 'paid_search', 'video_ads', 'display_ads'],
        { label: 'UTM medium' },
      );
      const utmCampaign = v.string('utmCampaign', body?.utmCampaign, { min: 1, max: 160, label: 'UTM campaign' });
      const landingPage = v.enumValue(
        'landingPage',
        body?.landingPage ?? 'home',
        ['home', 'venues', 'price_beat', 'venue_detail'],
        { label: 'Landing page' },
      );
      let cityId = null;
      if (body?.cityId !== undefined && body?.cityId !== null && body?.cityId !== '') {
        if (!isUuid(body.cityId) || !app.db.get('SELECT id FROM location_cities WHERE id = ?', body.cityId)) {
          v.add('cityId', 'Select a valid city.');
        } else cityId = body.cityId;
      }
      let venueSlug = null;
      if (landingPage === 'venue_detail') {
        const slug = typeof body?.venueSlug === 'string' ? body.venueSlug.trim() : '';
        if (!slug) v.add('venueSlug', 'Venue slug is required for venue detail landing pages.');
        else {
          const venue = app.db.get('SELECT id FROM venues WHERE slug = ?', slug);
          if (!venue) v.add('venueSlug', 'No venue exists with that slug.');
          else venueSlug = slug;
        }
      }
      v.check();

      const linkId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO campaign_links (id, popup, utm_source, utm_medium, utm_campaign, city_id, landing_page, venue_slug, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        linkId,
        popup,
        utmSource,
        utmMedium,
        utmCampaign,
        cityId,
        landingPage,
        venueSlug,
        ts,
        ts,
      );
      const row = campaignLinkRow(app, linkId);
      return {
        ...ctx.ser.campaignLink(row),
        url: buildCampaignUrl(app.config.publicWebUrl, row, row.city_name),
      };
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/settings/campaign-links/:id/activation',
    async (ctx) => {
      const { app, params, body } = ctx;
      const row = campaignLinkRow(app, params.id);
      if (!row) throw problems.notFound('Campaign link not found.');
      const v = new Validator();
      const isActive = v.bool('isActive', body?.isActive);
      v.check();
      app.db.run('UPDATE campaign_links SET is_active = ?, updated_at = ? WHERE id = ?', isActive ? 1 : 0, nowIso(), params.id);
      const updated = campaignLinkRow(app, params.id);
      return {
        ...ctx.ser.campaignLink(updated),
        url: buildCampaignUrl(app.config.publicWebUrl, updated, updated.city_name),
      };
    },
    { auth: true },
  );

  // ── footer popular cities ───────────────────────────────────────────────
  router.get(
    '/api/v1/admin/settings/footer-popular-cities',
    async (ctx) => ({ items: listPopularCities(ctx.app, ctx.ser) }),
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/settings/footer-popular-cities',
    async (ctx) => {
      const { app, body } = ctx;
      const cityIds = body?.cityIds;
      if (!Array.isArray(cityIds)) {
        throw problems.validation({ cityIds: ['cityIds must be an array of city ids.'] });
      }
      if (cityIds.length > 10) {
        throw problems.validation({ cityIds: ['Select at most 10 popular cities.'] });
      }
      const unique = [];
      const errors = {};
      cityIds.forEach((cityId, index) => {
        if (!isUuid(cityId) || !app.db.get('SELECT id FROM location_cities WHERE id = ?', cityId)) {
          (errors[`cityIds.${index}`] ||= []).push('Unknown city.');
          return;
        }
        if (!unique.includes(cityId)) unique.push(cityId);
      });
      if (Object.keys(errors).length > 0) throw problems.validation(errors);
      const { transaction } = ctx.helpers;
      transaction(() => {
        app.db.run('DELETE FROM footer_popular_cities');
        unique.forEach((cityId, index) => {
          app.db.run(
            'INSERT INTO footer_popular_cities (id, city_id, sort_order) VALUES (?, ?, ?)',
            newId(),
            cityId,
            index * 2 > 20 ? 20 : index * 2,
          );
        });
      });
      return { items: listPopularCities(app, ctx.ser) };
    },
    { auth: true },
  );

  // ── contact offices ─────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/settings/contact-offices',
    async (ctx) => {
      const rows = ctx.app.db.all('SELECT * FROM contact_offices ORDER BY sort_order ASC, created_at ASC');
      return { items: rows.map((row) => ctx.ser.office(row)) };
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/settings/contact-offices',
    async (ctx) => {
      const { app, body } = ctx;
      const data = validateOfficePayload(body ?? {}, { partial: false });
      assertActiveOfficeCap(app, data.isActive, null);
      const officeId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO contact_offices (id, country_code, title, office_type_label, description, address_line1, address_line2,
           city, state, postal_code, country, phone, map_url, sort_order, is_featured, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        officeId,
        data.countryCode ?? null,
        data.title,
        data.officeTypeLabel ?? null,
        data.description ?? null,
        data.addressLine1,
        data.addressLine2 ?? null,
        data.city,
        data.state ?? null,
        data.postalCode ?? null,
        data.country,
        data.phone ?? null,
        data.mapUrl ?? null,
        data.sortOrder ?? 0,
        data.isFeatured ? 1 : 0,
        data.isActive ? 1 : 0,
        ts,
        ts,
      );
      return ctx.ser.office(app.db.get('SELECT * FROM contact_offices WHERE id = ?', officeId));
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/settings/contact-offices/:id',
    async (ctx) => {
      const { app, params, body } = ctx;
      const existing = app.db.get('SELECT * FROM contact_offices WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Contact office not found.');
      const data = validateOfficePayload(body ?? {}, { partial: true });
      const nextActive = data.isActive === undefined ? Boolean(existing.is_active) : data.isActive;
      assertActiveOfficeCap(app, nextActive && !existing.is_active, existing.id);

      const columns = {
        countryCode: 'country_code',
        title: 'title',
        officeTypeLabel: 'office_type_label',
        description: 'description',
        addressLine1: 'address_line1',
        addressLine2: 'address_line2',
        city: 'city',
        state: 'state',
        postalCode: 'postal_code',
        country: 'country',
        phone: 'phone',
        mapUrl: 'map_url',
        sortOrder: 'sort_order',
        isFeatured: 'is_featured',
        isActive: 'is_active',
      };
      const sets = [];
      const values = [];
      for (const [key, column] of Object.entries(columns)) {
        if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
        const value = data[key];
        sets.push(`${column} = ?`);
        values.push(typeof value === 'boolean' ? (value ? 1 : 0) : value);
      }
      sets.push('updated_at = ?');
      values.push(nowIso(), params.id);
      app.db.run(`UPDATE contact_offices SET ${sets.join(', ')} WHERE id = ?`, ...values);
      return ctx.ser.office(app.db.get('SELECT * FROM contact_offices WHERE id = ?', params.id));
    },
    { auth: true },
  );

  router.delete(
    '/api/v1/admin/settings/contact-offices/:id',
    async (ctx) => {
      const existing = ctx.app.db.get('SELECT id FROM contact_offices WHERE id = ?', ctx.params.id);
      if (!existing) throw problems.notFound('Contact office not found.');
      ctx.app.db.run('DELETE FROM contact_offices WHERE id = ?', ctx.params.id);
      return undefined;
    },
    { auth: true },
  );

  // ── public web config (used by website runtime API-source switching) ─────
  router.get('/api/v1/public/web-config', async (ctx) => {
    const settings = readSettingsMap(ctx.app.db);
    const raw = settings['website.apiBaseUrl'];
    const configured = typeof raw === 'string' && raw.trim() ? raw.trim().replace(/\/+$/, '') : null;
    const fallback = String(ctx.app.config.publicApiUrl || '').trim().replace(/\/+$/, '') || 'https://dev.api.venueonmyplate.com';
    return { apiBaseUrl: configured || fallback };
  });

  // ── public settings ─────────────────────────────────────────────────────
  router.get('/api/v1/public/settings', async (ctx) => {
    const { app, query, ser } = ctx;
    const countries = app.db.all("SELECT * FROM location_countries WHERE status = 'ACTIVE' ORDER BY name ASC");
    const requested = queryString(query, 'countryCode');
    const lowerCode = requested ? requested.toLowerCase() : null;
    if (lowerCode && !/^[a-z]{2}$/.test(lowerCode)) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const defaultCountry = countries.find((c) => c.code.toUpperCase() === 'IN') ?? countries[0] ?? null;
    const selected =
      (lowerCode && countries.find((c) => c.code.toLowerCase() === lowerCode)) || defaultCountry;
    const countryCode = selected ? selected.code.toLowerCase() : 'in';
    const settings = readSettingsMap(app.db);

    const bool = (key, fallback = false) => {
      const value = settings[key];
      return typeof value === 'boolean' ? value : fallback;
    };
    const text = (key) => {
      const value = settings[key];
      return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
    };

    const popularCities = listPopularCities(app, ser);
    const offices = app.db
      .all('SELECT * FROM contact_offices WHERE is_active = 1 ORDER BY is_featured DESC, sort_order ASC, created_at ASC')
      .map((row) => ser.office(row));

    return {
      countryCode,
      homeOwnerSectionVisible: bool('home.ownerSectionVisible', true),
      reels: {
        sectionVisible: bool('reels.sectionVisible', true),
        sectionTitle: text('reels.sectionTitle'),
        sectionSubtitle: text('reels.sectionSubtitle'),
      },
      supportPhone: text('support.phone'),
      supportEmail: text('support.email'),
      supportAddress: text('support.address'),
      supportWhatsAppMessage: text('support.whatsappMessage'),
      enabledCountries: countries.map((country) => {
        const code = country.code.toLowerCase();
        return {
          countryCode: code,
          name: country.name,
          routePrefix: code === 'in' ? '' : `/${code}`,
          isDefault: Boolean(defaultCountry && country.id === defaultCountry.id),
          flagIconUrl: ser.mediaStorageUrl(country.flag_media_id),
        };
      }),
      tracking: {
        gtmEnabled: bool('tracking.gtm.enabled', true),
        gtmContainerId: text('tracking.gtm.containerId'),
        ga4Enabled: bool('tracking.ga4.enabled', true),
        ga4MeasurementId: text('tracking.ga4.measurementId'),
        metaPixelEnabled: bool('tracking.metaPixel.enabled', true),
        metaPixelId: text('tracking.metaPixel.pixelId'),
        events: {
          pageView: bool('tracking.events.pageView', true),
          lead: bool('tracking.events.lead', true),
          subscribe: bool('tracking.events.subscribe', true),
          venueView: bool('tracking.events.venueView', true),
          search: bool('tracking.events.search', true),
        },
      },
      seo: {
        googleSiteVerification: text('seo.googleSiteVerification'),
      },
      leadCaptureEnabled: bool('operational.leadCaptureEnabled', true),
      popularCities,
      offices,
    };
  });
}

export function listPopularCities(app, ser) {
  return app.db
    .all(
      `SELECT fp.id, fp.city_id, fp.sort_order, ci.name AS city_name, co.code AS country_code
       FROM footer_popular_cities fp
       JOIN location_cities ci ON ci.id = fp.city_id
       JOIN location_countries co ON co.id = ci.country_id
       ORDER BY fp.sort_order ASC, ci.name ASC`,
    )
    .map((row) => ser.popularCity(row));
}
