// Venue filter options (admin CRUD + public) and filter display controls.

import { problems, queryString, queryBool, queryList } from '../http.mjs';
import { Validator, nowIso, newId, parsePagination, paginated, firstValue } from '../validate.mjs';

export const VENUE_FILTER_GROUPS = [
  'QUICK_FILTER',
  'VENUE_TYPE',
  'GUEST_COUNT',
  'FOOD_PREFERENCE',
  'VENUE_AREA',
  'FACILITY',
  'ROOM_COUNT',
  'RATING',
  'REVIEW_LABEL',
  'PARKING',
  'BADGE',
  'AMENITY',
];

const VALUE_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const _CONTROL_KINDS = ['CITY', 'SIDEBAR_GROUP', 'QUICK_FILTER'];

function keyFor(group, value) {
  return `${group.toLowerCase().replace(/_/g, '-')}.${value}`;
}

function validateFilterPayload(app, payload, { partial = false, existing = null } = {}) {
  const v = new Validator();
  const has = (key) => Object.prototype.hasOwnProperty.call(payload ?? {}, key);
  const out = {};

  if (!partial || has('group')) {
    const group = payload?.group;
    if (!VENUE_FILTER_GROUPS.includes(group)) {
      v.add('group', `Group must be one of: ${VENUE_FILTER_GROUPS.join(', ')}.`);
    } else out.group = group;
  }
  if (!partial || has('label')) {
    const label = typeof payload?.label === 'string' ? payload.label.trim() : '';
    if (label.length < 1) v.add('label', 'Label is required.');
    else if (label.length > 120) v.add('label', 'Label must be at most 120 characters.');
    else out.label = label;
  }
  if (!partial || has('value')) {
    const value = typeof payload?.value === 'string' ? payload.value.trim() : '';
    if (!value) v.add('value', 'Value is required.');
    else if (value.length > 120) v.add('value', 'Value must be at most 120 characters.');
    else if (!VALUE_PATTERN.test(value)) {
      v.add('value', 'Use lowercase letters, numbers, hyphens, or underscores.');
    } else out.value = value;
  }
  if (!partial || has('icon')) {
    const raw = payload?.icon;
    if (raw === undefined || raw === null || raw === '') out.icon = null;
    else if (typeof raw !== 'string' || raw.trim().length === 0 || raw.trim().length > 80) {
      v.add('icon', 'Icon must be at most 80 characters.');
    } else out.icon = raw.trim();
  }
  if (!partial || has('parentLabel')) {
    const raw = payload?.parentLabel;
    if (raw === undefined || raw === null || raw === '') out.parentLabel = null;
    else if (typeof raw !== 'string' || raw.trim().length === 0 || raw.trim().length > 120) {
      v.add('parentLabel', 'Parent label must be at most 120 characters.');
    } else out.parentLabel = raw.trim();
  }
  if (!partial || has('sortOrder')) {
    const raw = payload?.sortOrder === undefined || payload?.sortOrder === null ? 0 : Number(payload.sortOrder);
    if (!Number.isInteger(raw) || raw < 0 || raw > 1000) {
      v.add('sortOrder', 'Sort order must be a whole number between 0 and 1000.');
    } else out.sortOrder = raw;
  }
  if (!partial || has('isActive')) {
    const raw = payload?.isActive === undefined ? true : payload.isActive;
    if (typeof raw !== 'boolean') v.add('isActive', 'isActive must be true or false.');
    else out.isActive = raw;
  }
  if (Object.keys(v.errors).length > 0) throw problems.validation(v.errors);

  const group = out.group ?? existing?.group_name;
  const value = out.value ?? existing?.value;
  const key = keyFor(group, value);
  const clash = app.db.get('SELECT id FROM venue_filters WHERE key = ? AND id <> ?', key, existing?.id ?? '');
  if (clash) {
    throw problems.conflict('A filter option with this group and value already exists.', {
      value: ['An option with this value already exists in this group.'],
    });
  }
  out.key = key;
  return out;
}

export function registerFilterRoutes(router) {
  // ── admin list/create/update/delete ─────────────────────────────────────
  router.get(
    '/api/v1/admin/venue-filters',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = parsePagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      const group = queryString(query, 'group');
      const includeInactive = queryBool(query, 'includeInactive', true);
      const sort = queryString(query, 'sort', 'sort_order');
      if (group !== undefined) {
        if (!VENUE_FILTER_GROUPS.includes(group)) {
          throw problems.validation({ group: [`Group must be one of: ${VENUE_FILTER_GROUPS.join(', ')}.`] });
        }
        where.push('group_name = ?');
        params.push(group);
      }
      if (!includeInactive) where.push('is_active = 1');
      if (q) {
        where.push('(key LIKE ? OR label LIKE ? OR value LIKE ?)');
        const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
        params.push(like, like, like);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const orderSql =
        sort === 'label_asc'
          ? 'ORDER BY label COLLATE NOCASE ASC, sort_order ASC'
          : sort === 'recent'
            ? 'ORDER BY created_at DESC, sort_order ASC'
            : 'ORDER BY sort_order ASC, label COLLATE NOCASE ASC';
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM venue_filters ${whereSql}`, ...params)?.c ?? 0,
      );
      const rows = app.db.all(
        `SELECT * FROM venue_filters ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.venueFilterOption(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/venue-filters',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const data = validateFilterPayload(app, body ?? {}, { partial: false });
      const filterId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO venue_filters (id, group_name, key, label, value, icon, parent_label, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        filterId,
        data.group,
        data.key,
        data.label,
        data.value,
        data.icon,
        data.parentLabel,
        data.sortOrder,
        data.isActive ? 1 : 0,
        ts,
        ts,
      );
      return ser.venueFilterOption(app.db.get('SELECT * FROM venue_filters WHERE id = ?', filterId));
    },
    { auth: true },
  );

  async function updateFilterConfig(ctx) {
    const { app, body } = ctx;
    const items = body?.items;
    if (!Array.isArray(items)) {
      throw problems.validation({ items: ['items must be an array of control updates.'] });
    }
    const errors = {};
    const updates = [];
    items.forEach((item, index) => {
      const key = item?.key;
      if (typeof key !== 'string' || key.trim().length === 0 || key.length > 120) {
        (errors[`items.${index}.key`] ||= []).push('key is required.');
        return;
      }
      const existing = app.db.get('SELECT * FROM venue_filter_controls WHERE key = ?', key);
      if (!existing) {
        (errors[`items.${index}.key`] ||= []).push('Unknown control key.');
        return;
      }
      const sortOrder = Number(item.sortOrder);
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100) {
        (errors[`items.${index}.sortOrder`] ||= []).push('sortOrder must be between 0 and 100.');
      }
      if (typeof item.isVisible !== 'boolean') {
        (errors[`items.${index}.isVisible`] ||= []).push('isVisible must be true or false.');
      }
      if (typeof item.isActive !== 'boolean') {
        (errors[`items.${index}.isActive`] ||= []).push('isActive must be true or false.');
      }
      updates.push({ key, sortOrder, isVisible: item.isVisible, isActive: item.isActive });
    });
    if (Object.keys(errors).length > 0) throw problems.validation(errors);
    ctx.helpers.transaction(() => {
      for (const update of updates) {
        app.db.run(
          'UPDATE venue_filter_controls SET sort_order = ?, is_visible = ?, is_active = ? WHERE key = ?',
          update.sortOrder,
          update.isVisible ? 1 : 0,
          update.isActive ? 1 : 0,
          update.key,
        );
      }
    });
    const rows = app.db.all('SELECT * FROM venue_filter_controls ORDER BY sort_order ASC, key ASC');
    return { items: rows.map((row) => ctx.ser.filterControl(row)) };
  }

  router.patch(
    '/api/v1/admin/venue-filters/:id',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      if (params.id === 'config') return updateFilterConfig(ctx);
      const existing = app.db.get('SELECT * FROM venue_filters WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Filter option not found.');
      const data = validateFilterPayload(app, body ?? {}, { partial: true, existing });
      const sets = [];
      const values = [];
      const columns = {
        key: data.key,
        label: data.label,
        value: data.value,
        icon: data.icon,
        parentLabel: data.parentLabel,
        sortOrder: data.sortOrder,
        isActive: data.isActive === undefined ? undefined : data.isActive ? 1 : 0,
      };
      for (const [field, column] of Object.entries({
        label: 'label',
        value: 'value',
        icon: 'icon',
        parentLabel: 'parent_label',
        sortOrder: 'sort_order',
        isActive: 'is_active',
        key: 'key',
      })) {
        if (columns[field] === undefined) continue;
        sets.push(`${column} = ?`);
        values.push(columns[field]);
      }
      sets.push('updated_at = ?');
      values.push(nowIso(), existing.id);
      app.db.run(`UPDATE venue_filters SET ${sets.join(', ')} WHERE id = ?`, ...values);
      return ser.venueFilterOption(app.db.get('SELECT * FROM venue_filters WHERE id = ?', existing.id));
    },
    { auth: true },
  );

  router.delete(
    '/api/v1/admin/venue-filters/:id',
    async (ctx) => {
      const existing = ctx.app.db.get('SELECT id FROM venue_filters WHERE id = ?', ctx.params.id);
      if (!existing) throw problems.notFound('Filter option not found.');
      ctx.app.db.run('DELETE FROM venue_filters WHERE id = ?', ctx.params.id);
      return undefined;
    },
    { auth: true },
  );

  // ── admin: filter display controls ──────────────────────────────────────
  router.get(
    '/api/v1/admin/venue-filters/config',
    async (ctx) => {
      const rows = ctx.app.db.all('SELECT * FROM venue_filter_controls ORDER BY sort_order ASC, key ASC');
      return { items: rows.map((row) => ctx.ser.filterControl(row)) };
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/venue-filters/config',
    async (ctx) => updateFilterConfig(ctx),
    { auth: true },
  );

  // ── public filter payload ───────────────────────────────────────────────
  router.get('/api/v1/venues/filters', async (ctx) => {
    const { app, query } = ctx;
    const rows = app.db.all('SELECT * FROM venue_filters WHERE is_active = 1 ORDER BY sort_order ASC, label COLLATE NOCASE ASC');
    const items = rows.map((row) => ({
      id: row.id,
      group: row.group_name,
      label: row.label,
      value: row.value,
      icon: row.icon ?? null,
      parentLabel: row.parent_label ?? null,
      sortOrder: row.sort_order,
    }));
    const controlRows = app.db.all(
      'SELECT * FROM venue_filter_controls WHERE is_active = 1 ORDER BY sort_order ASC, key ASC',
    );
    const controls = controlRows.map((row) => ({
      key: row.key,
      label: row.label,
      kind: row.kind,
      sourceGroup: row.source_group ?? null,
      sourceValue: row.source_value ?? null,
      sortOrder: row.sort_order,
      isVisible: Boolean(row.is_visible),
      isActive: Boolean(row.is_active),
    }));

    const city = queryString(query, 'city');
    const countryCode = (queryString(query, 'countryCode') || '').toLowerCase();
    let localities;
    if (city) {
      const localityRows = app.db.all(
        `SELECT DISTINCT l.name FROM location_localities l
         JOIN location_cities ci ON ci.id = l.city_id
         JOIN location_countries co ON co.id = l.country_id
         WHERE l.status = 'ACTIVE'
           AND (lower(ci.slug) = lower(?) OR lower(ci.name) = lower(?))
           ${countryCode ? 'AND lower(co.code) = ?' : ''}
         ORDER BY l.name ASC`,
        ...(countryCode ? [city, city, countryCode] : [city, city]),
      );
      localities = localityRows.map((row) => row.name);
    } else {
      localities = app.db
        .all("SELECT name FROM location_localities WHERE status = 'ACTIVE' GROUP BY name ORDER BY name ASC LIMIT 100")
        .map((row) => row.name);
    }
    return { items, localities, controls };
  });
}

void queryList;
void firstValue;
