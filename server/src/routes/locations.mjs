// Location hierarchy (countries → states → cities → localities), frontend modal
// city picks, public visitor location sessions, and admin dropdown options.

import { problems, queryString, queryBool, queryInt } from '../http.mjs';
import { Validator, nowIso, newId, slugify, isUuid, parsePagination, paginated } from '../validate.mjs';

const LOCATION_STATUSES = ['ACTIVE', 'ARCHIVED'];
const LOCATION_SOURCES = ['MANUAL', 'BROWSER_GEOLOCATION', 'SESSION_RESTORE'];
const COUNTRY_CODE = /^[a-z]{2}$/;

function uniqueSlug(db, table, slug, excludeId = null) {
  let candidate = slug;
  let counter = 1;
  for (;;) {
    const row = db.get(`SELECT id FROM ${table} WHERE slug = ?`, candidate);
    if (!row || row.id === excludeId) return candidate;
    counter += 1;
    candidate = `${slug}-${counter}`;
  }
}

function applyPagination(query) {
  return parsePagination(query);
}

function textSearch(q) {
  return `%${String(q).replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

function statusWhere(query, where, params) {
  const status = queryString(query, 'status');
  if (status !== undefined) {
    if (!LOCATION_STATUSES.includes(status)) {
      throw problems.validation({ status: [`status must be one of: ${LOCATION_STATUSES.join(', ')}.`] });
    }
    where.push('status = ?');
    params.push(status);
  }
}

export function registerLocationRoutes(router) {
  // ── countries ───────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/countries',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = applyPagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      statusWhere(query, where, params);
      if (q) {
        where.push('(name LIKE ? OR code LIKE ?)');
        const like = textSearch(q);
        params.push(like, like);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const total = Number(app.db.get(`SELECT COUNT(*) AS c FROM location_countries ${whereSql}`, ...params)?.c ?? 0);
      const rows = app.db.all(
        `SELECT * FROM location_countries ${whereSql} ORDER BY name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.locationCountry(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/locations/countries',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const v = new Validator();
      const code = v.string('code', body?.code, { min: 2, max: 12, label: 'Country code' });
      const name = v.string('name', body?.name, { min: 2, max: 120, label: 'Country name' });
      const status = v.enumValue('status', body?.status ?? 'ACTIVE', LOCATION_STATUSES, { label: 'Status' });
      let flagMediaId = null;
      if (body?.flagMediaId !== undefined && body?.flagMediaId !== null) {
        if (!isUuid(body.flagMediaId)) v.add('flagMediaId', 'flagMediaId must be a valid UUID.');
        else {
          const media = app.db.get('SELECT id FROM venue_media WHERE id = ?', body.flagMediaId);
          if (!media) v.add('flagMediaId', 'Unknown media upload.');
          else flagMediaId = body.flagMediaId;
        }
      }
      v.check();
      const upperCode = code.toUpperCase();
      if (!/^[A-Z]{2,12}$/.test(upperCode)) {
        throw problems.validation({ code: ['Country code must be 2–12 letters.'] });
      }
      const clash = app.db.get('SELECT id FROM location_countries WHERE lower(code) = lower(?)', upperCode);
      if (clash) throw problems.conflict('A country with that code already exists.', { code: ['This code is already in use.'] });
      const countryId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO location_countries (id, code, name, slug, flag_media_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        countryId,
        upperCode,
        name,
        uniqueSlug(app.db, 'location_countries', slugify(name)),
        flagMediaId,
        status,
        ts,
        ts,
      );
      return ser.locationCountry(app.db.get('SELECT * FROM location_countries WHERE id = ?', countryId));
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/locations/countries/:id',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      const existing = app.db.get('SELECT * FROM location_countries WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Country not found.');
      const v = new Validator();
      const sets = [];
      const values = [];
      if (body?.code !== undefined) {
        const code = v.string('code', body.code, { min: 2, max: 12, label: 'Country code' });
        if (code !== undefined) {
          const upper = code.toUpperCase();
          const clash = app.db.get('SELECT id FROM location_countries WHERE lower(code) = lower(?) AND id <> ?', upper, existing.id);
          if (clash) v.add('code', 'This code is already in use.');
          else {
            sets.push('code = ?');
            values.push(upper);
          }
        }
      }
      if (body?.name !== undefined) {
        const name = v.string('name', body.name, { min: 2, max: 120, label: 'Country name' });
        if (name !== undefined) {
          sets.push('name = ?', 'slug = ?');
          values.push(name, uniqueSlug(app.db, 'location_countries', slugify(name), existing.id));
        }
      }
      if (body?.status !== undefined) {
        const status = v.enumValue('status', body.status, LOCATION_STATUSES, { label: 'Status' });
        if (status !== undefined) {
          sets.push('status = ?');
          values.push(status);
        }
      }
      if (Object.prototype.hasOwnProperty.call(body ?? {}, 'flagMediaId')) {
        const raw = body.flagMediaId;
        if (raw === null || raw === '') {
          sets.push('flag_media_id = ?');
          values.push(null);
        } else if (!isUuid(raw) || !app.db.get('SELECT id FROM venue_media WHERE id = ?', raw)) {
          v.add('flagMediaId', 'Select a valid uploaded image.');
        } else {
          sets.push('flag_media_id = ?');
          values.push(raw);
        }
      }
      v.check();
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        values.push(nowIso(), existing.id);
        app.db.run(`UPDATE location_countries SET ${sets.join(', ')} WHERE id = ?`, ...values);
      }
      return ser.locationCountry(app.db.get('SELECT * FROM location_countries WHERE id = ?', existing.id));
    },
    { auth: true },
  );

  // ── states ──────────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/states',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = applyPagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      const countryId = queryString(query, 'countryId');
      statusWhere(query, where, params);
      if (countryId) {
        if (!isUuid(countryId)) throw problems.validation({ countryId: ['countryId must be a valid UUID.'] });
        where.push('s.country_id = ?');
        params.push(countryId);
      }
      if (q) {
        where.push('(s.name LIKE ? OR s.code LIKE ?)');
        const like = textSearch(q);
        params.push(like, like);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM location_states s ${whereSql}`, ...params)?.c ?? 0,
      );
      const rows = app.db.all(
        `SELECT s.*, c.name AS country_name FROM location_states s
         JOIN location_countries c ON c.id = s.country_id
         ${whereSql} ORDER BY s.name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.locationState(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/locations/states',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const v = new Validator();
      const countryId = v.uuid('countryId', body?.countryId);
      const name = v.string('name', body?.name, { min: 2, max: 120, label: 'State name' });
      const status = v.enumValue('status', body?.status ?? 'ACTIVE', LOCATION_STATUSES, { label: 'Status' });
      const code = v.optionalString('code', body?.code, { min: 2, max: 12, label: 'State code' });
      v.check();
      if (!app.db.get('SELECT id FROM location_countries WHERE id = ?', countryId)) {
        throw problems.validation({ countryId: ['Select a valid country.'] });
      }
      const stateId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO location_states (id, country_id, code, name, slug, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        stateId,
        countryId,
        code ?? null,
        name,
        uniqueSlug(app.db, 'location_states', slugify(name)),
        status,
        ts,
        ts,
      );
      return ser.locationState(
        app.db.get(
          `SELECT s.*, c.name AS country_name FROM location_states s
           JOIN location_countries c ON c.id = s.country_id WHERE s.id = ?`,
          stateId,
        ),
      );
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/locations/states/:id',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      const existing = app.db.get('SELECT * FROM location_states WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('State not found.');
      const v = new Validator();
      const sets = [];
      const values = [];
      if (body?.countryId !== undefined) {
        const countryId = v.uuid('countryId', body.countryId);
        if (countryId && !app.db.get('SELECT id FROM location_countries WHERE id = ?', countryId)) {
          v.add('countryId', 'Select a valid country.');
        } else if (countryId) {
          sets.push('country_id = ?');
          values.push(countryId);
        }
      }
      if (body?.name !== undefined) {
        const name = v.string('name', body.name, { min: 2, max: 120, label: 'State name' });
        if (name !== undefined) {
          sets.push('name = ?', 'slug = ?');
          values.push(name, uniqueSlug(app.db, 'location_states', slugify(name), existing.id));
        }
      }
      if (body?.code !== undefined) {
        if (body.code === null || body.code === '') {
          sets.push('code = ?');
          values.push(null);
        } else {
          const code = v.string('code', body.code, { min: 2, max: 12, label: 'State code' });
          if (code !== undefined) {
            sets.push('code = ?');
            values.push(code);
          }
        }
      }
      if (body?.status !== undefined) {
        const status = v.enumValue('status', body.status, LOCATION_STATUSES, { label: 'Status' });
        if (status !== undefined) {
          sets.push('status = ?');
          values.push(status);
        }
      }
      v.check();
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        values.push(nowIso(), existing.id);
        app.db.run(`UPDATE location_states SET ${sets.join(', ')} WHERE id = ?`, ...values);
      }
      return ser.locationState(
        app.db.get(
          `SELECT s.*, c.name AS country_name FROM location_states s
           JOIN location_countries c ON c.id = s.country_id WHERE s.id = ?`,
          existing.id,
        ),
      );
    },
    { auth: true },
  );

  // ── cities ──────────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/cities',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = applyPagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      const countryId = queryString(query, 'countryId');
      const stateId = queryString(query, 'stateId');
      statusWhere(query, where, params);
      if (countryId) {
        if (!isUuid(countryId)) throw problems.validation({ countryId: ['countryId must be a valid UUID.'] });
        where.push('ci.country_id = ?');
        params.push(countryId);
      }
      if (stateId) {
        if (!isUuid(stateId)) throw problems.validation({ stateId: ['stateId must be a valid UUID.'] });
        where.push('ci.state_id = ?');
        params.push(stateId);
      }
      if (q) {
        where.push('ci.name LIKE ?');
        params.push(textSearch(q));
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM location_cities ci ${whereSql}`, ...params)?.c ?? 0,
      );
      const rows = app.db.all(
        `SELECT ci.*, c.name AS country_name, s.name AS state_name
         FROM location_cities ci
         JOIN location_countries c ON c.id = ci.country_id
         JOIN location_states s ON s.id = ci.state_id
         ${whereSql} ORDER BY ci.name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.locationCity(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/locations/cities',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const v = new Validator();
      const stateId = v.uuid('stateId', body?.stateId);
      const name = v.string('name', body?.name, { min: 2, max: 120, label: 'City name' });
      const status = v.enumValue('status', body?.status ?? 'ACTIVE', LOCATION_STATUSES, { label: 'Status' });
      v.check();
      const state = app.db.get('SELECT * FROM location_states WHERE id = ?', stateId);
      if (!state) throw problems.validation({ stateId: ['Select a valid state.'] });
      const cityId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO location_cities (id, state_id, country_id, name, slug, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        cityId,
        state.id,
        state.country_id,
        name,
        uniqueSlug(app.db, 'location_cities', slugify(name)),
        status,
        ts,
        ts,
      );
      return ser.locationCity(
        app.db.get(
          `SELECT ci.*, c.name AS country_name, s.name AS state_name FROM location_cities ci
           JOIN location_countries c ON c.id = ci.country_id
           JOIN location_states s ON s.id = ci.state_id WHERE ci.id = ?`,
          cityId,
        ),
      );
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/locations/cities/:id',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      const existing = app.db.get('SELECT * FROM location_cities WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('City not found.');
      const v = new Validator();
      const sets = [];
      const values = [];
      if (body?.stateId !== undefined) {
        const stateId = v.uuid('stateId', body.stateId);
        const state = stateId ? app.db.get('SELECT * FROM location_states WHERE id = ?', stateId) : null;
        if (stateId && !state) v.add('stateId', 'Select a valid state.');
        else if (state) {
          sets.push('state_id = ?', 'country_id = ?');
          values.push(state.id, state.country_id);
        }
      }
      if (body?.name !== undefined) {
        const name = v.string('name', body.name, { min: 2, max: 120, label: 'City name' });
        if (name !== undefined) {
          sets.push('name = ?', 'slug = ?');
          values.push(name, uniqueSlug(app.db, 'location_cities', slugify(name), existing.id));
        }
      }
      if (body?.status !== undefined) {
        const status = v.enumValue('status', body.status, LOCATION_STATUSES, { label: 'Status' });
        if (status !== undefined) {
          sets.push('status = ?');
          values.push(status);
        }
      }
      v.check();
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        values.push(nowIso(), existing.id);
        app.db.run(`UPDATE location_cities SET ${sets.join(', ')} WHERE id = ?`, ...values);
      }
      return ser.locationCity(
        app.db.get(
          `SELECT ci.*, c.name AS country_name, s.name AS state_name FROM location_cities ci
           JOIN location_countries c ON c.id = ci.country_id
           JOIN location_states s ON s.id = ci.state_id WHERE ci.id = ?`,
          existing.id,
        ),
      );
    },
    { auth: true },
  );

  // ── localities ──────────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/localities',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = applyPagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      const countryId = queryString(query, 'countryId');
      const stateId = queryString(query, 'stateId');
      const cityId = queryString(query, 'cityId');
      statusWhere(query, where, params);
      for (const [key, column] of [
        ['countryId', 'l.country_id'],
        ['stateId', 'l.state_id'],
        ['cityId', 'l.city_id'],
      ]) {
        const value = { countryId, stateId, cityId }[key];
        if (!value) continue;
        if (!isUuid(value)) throw problems.validation({ [key]: [`${key} must be a valid UUID.`] });
        where.push(`${column} = ?`);
        params.push(value);
      }
      if (q) {
        where.push('(l.name LIKE ? OR l.postal_code LIKE ?)');
        const like = textSearch(q);
        params.push(like, like);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM location_localities l ${whereSql}`, ...params)?.c ?? 0,
      );
      const rows = app.db.all(
        `SELECT l.*, c.name AS country_name, s.name AS state_name, ci.name AS city_name
         FROM location_localities l
         JOIN location_countries c ON c.id = l.country_id
         JOIN location_states s ON s.id = l.state_id
         JOIN location_cities ci ON ci.id = l.city_id
         ${whereSql} ORDER BY l.name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.locationLocality(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/locations/localities',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const v = new Validator();
      const cityId = v.uuid('cityId', body?.cityId);
      const name = v.string('name', body?.name, { min: 2, max: 160, label: 'Locality name' });
      const status = v.enumValue('status', body?.status ?? 'ACTIVE', LOCATION_STATUSES, { label: 'Status' });
      let postalCode = null;
      if (body?.postalCode !== undefined && body?.postalCode !== null && body?.postalCode !== '') {
        postalCode = v.string('postalCode', body.postalCode, { min: 3, max: 16, label: 'Postal code' }) ?? null;
      }
      v.check();
      const city = app.db.get('SELECT * FROM location_cities WHERE id = ?', cityId);
      if (!city) throw problems.validation({ cityId: ['Select a valid city.'] });
      if (status === 'ACTIVE' && !postalCode) {
        throw problems.validation({ postalCode: ['Postal code is required for active localities.'] });
      }
      const localityId = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO location_localities (id, country_id, state_id, city_id, name, slug, postal_code, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        localityId,
        city.country_id,
        city.state_id,
        city.id,
        name,
        uniqueSlug(app.db, 'location_localities', slugify(name)),
        postalCode,
        status,
        ts,
        ts,
      );
      return ser.locationLocality(
        app.db.get(
          `SELECT l.*, c.name AS country_name, s.name AS state_name, ci.name AS city_name
           FROM location_localities l
           JOIN location_countries c ON c.id = l.country_id
           JOIN location_states s ON s.id = l.state_id
           JOIN location_cities ci ON ci.id = l.city_id WHERE l.id = ?`,
          localityId,
        ),
      );
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/locations/localities/:id',
    async (ctx) => {
      const { app, params, body, ser } = ctx;
      const existing = app.db.get('SELECT * FROM location_localities WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Locality not found.');
      const v = new Validator();
      const sets = [];
      const values = [];
      if (body?.cityId !== undefined) {
        const cityId = v.uuid('cityId', body.cityId);
        const city = cityId ? app.db.get('SELECT * FROM location_cities WHERE id = ?', cityId) : null;
        if (cityId && !city) v.add('cityId', 'Select a valid city.');
        else if (city) {
          sets.push('city_id = ?', 'state_id = ?', 'country_id = ?');
          values.push(city.id, city.state_id, city.country_id);
        }
      }
      if (body?.name !== undefined) {
        const name = v.string('name', body.name, { min: 2, max: 160, label: 'Locality name' });
        if (name !== undefined) {
          sets.push('name = ?', 'slug = ?');
          values.push(name, uniqueSlug(app.db, 'location_localities', slugify(name), existing.id));
        }
      }
      if (body?.status !== undefined) {
        const status = v.enumValue('status', body.status, LOCATION_STATUSES, { label: 'Status' });
        if (status !== undefined) {
          sets.push('status = ?');
          values.push(status);
        }
      }
      if (Object.prototype.hasOwnProperty.call(body ?? {}, 'postalCode')) {
        if (body.postalCode === null || body.postalCode === '') {
          sets.push('postal_code = ?');
          values.push(null);
        } else {
          const postalCode = v.string('postalCode', body.postalCode, { min: 3, max: 16, label: 'Postal code' });
          if (postalCode !== undefined) {
            sets.push('postal_code = ?');
            values.push(postalCode);
          }
        }
      }
      v.check();
      const nextStatus = body?.status ?? existing.status;
      const nextPostal = Object.prototype.hasOwnProperty.call(body ?? {}, 'postalCode')
        ? (body.postalCode || null)
        : existing.postal_code;
      if (nextStatus === 'ACTIVE' && !nextPostal) {
        throw problems.validation({ postalCode: ['Postal code is required for active localities.'] });
      }
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        values.push(nowIso(), existing.id);
        app.db.run(`UPDATE location_localities SET ${sets.join(', ')} WHERE id = ?`, ...values);
      }
      return ser.locationLocality(
        app.db.get(
          `SELECT l.*, c.name AS country_name, s.name AS state_name, ci.name AS city_name
           FROM location_localities l
           JOIN location_countries c ON c.id = l.country_id
           JOIN location_states s ON s.id = l.state_id
           JOIN location_cities ci ON ci.id = l.city_id WHERE l.id = ?`,
          existing.id,
        ),
      );
    },
    { auth: true },
  );

  // ── options for cascading selects ───────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/options',
    async (ctx) => {
      const { app, query } = ctx;
      const includeArchived = queryBool(query, 'includeArchived', false);
      const countryId = queryString(query, 'countryId');
      const stateId = queryString(query, 'stateId');
      const cityId = queryString(query, 'cityId');
      const postalCode = queryString(query, 'postalCode');
      for (const [key, value] of Object.entries({ countryId, stateId, cityId })) {
        if (value && !isUuid(value)) throw problems.validation({ [key]: [`${key} must be a valid UUID.`] });
      }

      const countries = app.db.all(
        `SELECT * FROM location_countries ${includeArchived ? '' : "WHERE status = 'ACTIVE'"} ORDER BY name COLLATE NOCASE ASC`,
      );
      const defaultCountry =
        countries.find((row) => row.code.toUpperCase() === 'IN') ?? countries[0] ?? null;

      const stateParams = [];
      const stateWhere = [];
      if (!includeArchived) stateWhere.push("status = 'ACTIVE'");
      if (countryId) {
        stateWhere.push('country_id = ?');
        stateParams.push(countryId);
      }
      const states = app.db.all(
        `SELECT * FROM location_states ${stateWhere.length ? `WHERE ${stateWhere.join(' AND ')}` : ''}
         ORDER BY name COLLATE NOCASE ASC`,
        ...stateParams,
      );

      const cityParams = [];
      const cityWhere = [];
      if (!includeArchived) cityWhere.push("status = 'ACTIVE'");
      if (stateId) {
        cityWhere.push('state_id = ?');
        cityParams.push(stateId);
      } else if (countryId) {
        cityWhere.push('country_id = ?');
        cityParams.push(countryId);
      }
      const cities = app.db.all(
        `SELECT * FROM location_cities ${cityWhere.length ? `WHERE ${cityWhere.join(' AND ')}` : ''}
         ORDER BY name COLLATE NOCASE ASC`,
        ...cityParams,
      );

      const localityParams = [];
      const localityWhere = [];
      if (!includeArchived) localityWhere.push("status = 'ACTIVE'");
      if (cityId) {
        localityWhere.push('city_id = ?');
        localityParams.push(cityId);
      } else if (stateId) {
        localityWhere.push('state_id = ?');
        localityParams.push(stateId);
      } else if (countryId) {
        localityWhere.push('country_id = ?');
        localityParams.push(countryId);
      }
      if (postalCode) {
        localityWhere.push('postal_code = ?');
        localityParams.push(postalCode);
      }
      const localities = app.db.all(
        `SELECT * FROM location_localities ${localityWhere.length ? `WHERE ${localityWhere.join(' AND ')}` : ''}
         ORDER BY name COLLATE NOCASE ASC`,
        ...localityParams,
      );

      const mapOption = (row, extra = {}) => ({
        id: row.id,
        name: row.name,
        ...(extra.code ? { code: extra.code } : {}),
        ...(extra.postalCode !== undefined ? { postalCode: extra.postalCode } : {}),
      });

      return {
        defaultCountryId: defaultCountry?.id ?? null,
        countries: countries.map((row) => ({ id: row.id, name: row.name, code: row.code })),
        states: states.map((row) => ({ id: row.id, name: row.name, ...(row.code ? { code: row.code } : {}) })),
        cities: cities.map((row) => mapOption(row)),
        localities: localities.map((row) => ({
          id: row.id,
          name: row.name,
          postalCode: row.postal_code ?? null,
        })),
      };
    },
    { auth: true },
  );

  // ── frontend modal cities ───────────────────────────────────────────────
  router.get(
    '/api/v1/admin/locations/frontend-modal-cities',
    async (ctx) => ctx.ser.frontendModalCities(),
    { auth: true },
  );

  router.post(
    '/api/v1/admin/locations/frontend-modal-cities',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const v = new Validator();
      const countryId = v.uuid('countryId', body?.countryId);
      const items = v.array('items', body?.items, { required: true, min: 0, max: 10 });
      v.check();
      if (!app.db.get('SELECT id FROM location_countries WHERE id = ?', countryId)) {
        throw problems.validation({ countryId: ['Select a valid country.'] });
      }
      const prepared = [];
      (items ?? []).forEach((item, index) => {
        const cityId = item?.cityId;
        if (!isUuid(cityId)) {
          throw problems.validation({ [`items.${index}.cityId`]: ['Select a valid city.'] });
        }
        const city = app.db.get('SELECT * FROM location_cities WHERE id = ?', cityId);
        if (!city) throw problems.validation({ [`items.${index}.cityId`]: ['Select a valid city.'] });
        if (city.country_id !== countryId) {
          throw problems.validation({ [`items.${index}.cityId`]: ['City does not belong to the selected country.'] });
        }
        let iconMediaId = null;
        if (item?.iconMediaId !== undefined && item?.iconMediaId !== null && item?.iconMediaId !== '') {
          if (!isUuid(item.iconMediaId) || !app.db.get('SELECT id FROM venue_media WHERE id = ?', item.iconMediaId)) {
            throw problems.validation({ [`items.${index}.iconMediaId`]: ['Select a valid uploaded icon.'] });
          }
          iconMediaId = item.iconMediaId;
        }
        prepared.push({ cityId, iconMediaId });
      });
      const uniqueCities = new Set(prepared.map((item) => item.cityId));
      if (uniqueCities.size !== prepared.length) {
        throw problems.validation({ items: ['Each city can only be selected once.'] });
      }
      ctx.helpers.transaction(() => {
        app.db.run('DELETE FROM frontend_modal_cities WHERE country_id = ?', countryId);
        prepared.forEach((item, index) => {
          app.db.run(
            `INSERT INTO frontend_modal_cities (id, country_id, city_id, icon_media_id, sort_order)
             VALUES (?, ?, ?, ?, ?)`,
            newId(),
            countryId,
            item.cityId,
            item.iconMediaId,
            index,
          );
        });
      });
      void ser;
      return ctx.ser.frontendModalCities();
    },
    { auth: true },
  );

  // ── public: modal cities for a country ──────────────────────────────────
  router.get('/api/v1/public/location/cities', async (ctx) => {
    const { app, query, ser } = ctx;
    const countryCode = (queryString(query, 'countryCode') || 'in').toLowerCase();
    if (!COUNTRY_CODE.test(countryCode)) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const country = app.db.get('SELECT * FROM location_countries WHERE lower(code) = ?', countryCode);
    if (!country) return { items: [] };
    const rows = app.db.all(
      `SELECT f.*, ci.name AS city_name FROM frontend_modal_cities f
       JOIN location_cities ci ON ci.id = f.city_id
       WHERE f.country_id = ? ORDER BY f.sort_order ASC, ci.name ASC`,
      country.id,
    );
    return {
      items: rows.map((row) => ({
        cityId: row.city_id,
        cityName: row.city_name,
        countryCode,
        iconUrl: ser.mediaStorageUrl(row.icon_media_id),
        sortOrder: row.sort_order,
      })),
    };
  });

  router.get('/api/v1/public/location/city-search', async (ctx) => {
    const { app, query } = ctx;
    const q = (queryString(query, 'q') || '').trim();
    const countryCode = queryString(query, 'countryCode');
    if (!q) return { items: [] };
    if (countryCode && !COUNTRY_CODE.test(countryCode.toLowerCase())) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const params = [textSearch(q)];
    let sql = `SELECT DISTINCT ci.name FROM location_cities ci
               JOIN location_countries c ON c.id = ci.country_id
               WHERE ci.status = 'ACTIVE' AND ci.name LIKE ?`;
    if (countryCode) {
      sql += ' AND lower(c.code) = ?';
      params.push(countryCode.toLowerCase());
    }
    sql += ' ORDER BY ci.name COLLATE NOCASE ASC LIMIT 20';
    return { items: app.db.all(sql, ...params).map((row) => row.name) };
  });

  // ── public: visitor location sessions ───────────────────────────────────
  function sessionPayload(app, row) {
    const country = app.db.get('SELECT code FROM location_countries WHERE id = ?', row.country_id ?? '');
    void country;
    return {
      sessionId: row.session_id,
      countryCode: String(row.country_code || 'in').toLowerCase(),
      city: row.city,
      state: row.state ?? null,
      locality: row.locality ?? null,
      latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
      longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
      source: row.source,
      updatedAt: row.updated_at,
    };
  }

  router.get('/api/v1/public/location/sessions/:sessionId', async (ctx) => {
    const row = ctx.app.db.get(
      'SELECT * FROM visitor_location_sessions WHERE session_id = ?',
      ctx.params.sessionId,
    );
    if (!row) throw problems.notFound('Location session not found.');
    return sessionPayload(ctx.app, row);
  });

  router.put('/api/v1/public/location/sessions', async (ctx) => {
    const { app, body } = ctx;
    const v = new Validator();
    const sessionId = v.string('sessionId', body?.sessionId, { min: 8, max: 64, label: 'Session id' });
    const source = v.enumValue('source', body?.source ?? 'MANUAL', LOCATION_SOURCES, { label: 'Source' });
    let countryCode = 'in';
    if (body?.countryCode !== undefined && body?.countryCode !== null && body?.countryCode !== '') {
      const raw = String(body.countryCode).toLowerCase();
      if (!COUNTRY_CODE.test(raw)) v.add('countryCode', 'Country code must be a lowercase ISO alpha-2 value.');
      else countryCode = raw;
    }
    let city = null;
    if (body?.city !== undefined && body?.city !== null && body?.city !== '') {
      city = v.string('city', body.city, { min: 2, max: 120, label: 'City' });
    }
    let locality = null;
    if (body?.locality !== undefined && body?.locality !== null && body?.locality !== '') {
      locality = v.string('locality', body.locality, { min: 1, max: 160, label: 'Locality' });
    }
    const latitude = body?.latitude === undefined || body?.latitude === null || body?.latitude === ''
      ? null
      : Number(body.latitude);
    const longitude = body?.longitude === undefined || body?.longitude === null || body?.longitude === ''
      ? null
      : Number(body.longitude);
    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      v.add('latitude', 'Latitude must be between -90 and 90.');
    }
    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      v.add('longitude', 'Longitude must be between -180 and 180.');
    }
    if (source === 'BROWSER_GEOLOCATION') {
      if (latitude === null || longitude === null) v.add('latitude', 'Browser geolocation requires latitude and longitude.');
    } else if (!city) {
      v.add('city', 'City is required.');
    }
    v.check();

    const country = app.db.get('SELECT * FROM location_countries WHERE lower(code) = ?', countryCode);
    if (!country) throw problems.validation({ countryCode: ['Select a supported country.'] });
    let resolvedCity = city;
    let resolvedState = null;
    if (city) {
      const cityRow = app.db.get(
        `SELECT ci.name, s.name AS state_name FROM location_cities ci
         JOIN location_states s ON s.id = ci.state_id
         WHERE lower(ci.name) = lower(?) AND ci.country_id = ?`,
        city,
        country.id,
      );
      if (cityRow) {
        resolvedCity = cityRow.name;
        resolvedState = cityRow.state_name;
      }
    } else if (latitude !== null && longitude !== null) {
      // Nearest supported city by squared coordinate distance (small dataset).
      const candidates = app.db.all(
        `SELECT ci.name, s.name AS state_name, v.latitude, v.longitude
         FROM venues v
         JOIN location_cities ci ON ci.id = v.location_city_id
         JOIN location_states s ON s.id = ci.state_id
         WHERE v.latitude IS NOT NULL AND v.longitude IS NOT NULL AND ci.country_id = ?
         LIMIT 200`,
        country.id,
      );
      let best = null;
      for (const candidate of candidates) {
        const dLat = Number(candidate.latitude) - latitude;
        const dLng = Number(candidate.longitude) - longitude;
        const distance = dLat * dLat + dLng * dLng;
        if (!best || distance < best.distance) best = { ...candidate, distance };
      }
      if (best) {
        resolvedCity = best.name;
        resolvedState = best.state_name;
      } else {
        resolvedCity = 'Jaipur';
        resolvedState = 'Rajasthan';
      }
    }

    const ts = nowIso();
    app.db.run(
      `INSERT INTO visitor_location_sessions
         (session_id, country_code, city, state, locality, latitude, longitude, source, user_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         country_code = excluded.country_code,
         city = excluded.city,
         state = excluded.state,
         locality = excluded.locality,
         latitude = excluded.latitude,
         longitude = excluded.longitude,
         source = excluded.source,
         updated_at = excluded.updated_at`,
      sessionId,
      countryCode,
      resolvedCity,
      resolvedState,
      locality,
      latitude,
      longitude,
      source,
      ts,
    );
    const row = app.db.get('SELECT * FROM visitor_location_sessions WHERE session_id = ?', sessionId);
    return sessionPayload(app, row);
  });

  router.delete('/api/v1/public/location/sessions/:sessionId', async (ctx) => {
    ctx.app.db.run('DELETE FROM visitor_location_sessions WHERE session_id = ?', ctx.params.sessionId);
    return undefined;
  });

  // ── signed-in visitor: link a location session ──────────────────────────
  router.post(
    '/api/v1/users/me/location-session',
    async (ctx) => {
      const { app, body, user } = ctx;
      const v = new Validator();
      const sessionId = v.string('sessionId', body?.sessionId, { min: 8, max: 64, label: 'Session id' });
      v.check();
      const row = app.db.get('SELECT * FROM visitor_location_sessions WHERE session_id = ?', sessionId);
      if (!row) throw problems.notFound('Location session not found.');
      app.db.run(
        'UPDATE visitor_location_sessions SET user_id = ?, updated_at = ? WHERE session_id = ?',
        user.id,
        nowIso(),
        sessionId,
      );
      return sessionPayload(app, app.db.get('SELECT * FROM visitor_location_sessions WHERE session_id = ?', sessionId));
    },
    { auth: true },
  );
}

void queryInt;
