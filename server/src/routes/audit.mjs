// Audit log listing + admin dashboard aggregates.

import { HttpError, queryString } from '../http.mjs';
import { Validator, parsePagination, paginated, patterns } from '../validate.mjs';

function validateDateTime(v, field, raw) {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string' || !patterns.isoDateTime.test(raw)) {
    v.add(field, 'Invalid datetime');
    return undefined;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    v.add(field, 'Invalid datetime');
    return undefined;
  }
  return date.toISOString();
}

function mapAuditEntry(row) {
  return {
    id: row.id,
    action: row.action,
    actorId: row.actor_id ?? null,
    actorName: row.user_name ?? null,
    entityType: row.entity_type ?? null,
    entityId: row.entity_id ?? null,
    ipAddress: row.ip_address ?? null,
    statusCode: Number(row.status_code ?? 200),
    createdAt: row.created_at,
  };
}

function queryAuditRows(app, { action, actorId, entityType, fromIso, toIso, limit, offset }) {
  const clauses = [];
  const params = [];
  if (action) {
    clauses.push('a.action = ?');
    params.push(action);
  }
  if (actorId) {
    clauses.push('a.actor_id = ?');
    params.push(actorId);
  }
  if (entityType) {
    clauses.push('a.entity_type = ?');
    params.push(entityType);
  }
  if (fromIso) {
    clauses.push('a.created_at >= ?');
    params.push(fromIso);
  }
  if (toIso) {
    clauses.push('a.created_at <= ?');
    params.push(toIso);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = app.db.all(
    `SELECT a.*, u.name AS user_name
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const total = Number(
    app.db.get(`SELECT COUNT(*) AS c FROM audit_log a ${where}`, ...params)?.c ?? 0,
  );
  return { rows, total };
}

export function registerAuditRoutes(router) {
  router.get(
    '/api/v1/admin/audit-log',
    async (ctx) => {
      const { app, query } = ctx;
      const v = new Validator();

      const action = queryString(query, 'action');
      if (action !== undefined) v.string('action', action, { min: 1 });
      const actorIdRaw = queryString(query, 'actorId');
      if (actorIdRaw !== undefined && !patterns.uuid.test(actorIdRaw)) {
        v.add('actorId', 'Invalid uuid');
      }
      const entityType = queryString(query, 'entityType');
      if (entityType !== undefined) v.string('entityType', entityType, { min: 1 });
      const fromIso = validateDateTime(v, 'from', queryString(query, 'from'));
      const toIso = validateDateTime(v, 'to', queryString(query, 'to'));
      v.check();

      const { page, pageSize, offset } = parsePagination(query);
      const { rows, total } = queryAuditRows(app, {
        action,
        actorId: actorIdRaw,
        entityType,
        fromIso,
        toIso,
        limit: pageSize,
        offset,
      });
      return paginated(rows.map(mapAuditEntry), total, page, pageSize);
    },
    { auth: true },
  );

  router.get(
    '/api/v1/admin/dashboard',
    async (ctx) => {
      const { app } = ctx;
      const totalVenues = Number(
        app.db.get('SELECT COUNT(*) AS c FROM venues')?.c ?? 0,
      );
      const publishedVenues = Number(
        app.db.get("SELECT COUNT(*) AS c FROM venues WHERE status = 'PUBLISHED'")?.c ?? 0,
      );
      const newEnquiries = Number(
        app.db.get("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'NEW'")?.c ?? 0,
      );
      const qualifiedLeads = Number(
        app.db.get("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'QUALIFIED'")?.c ?? 0,
      );
      const { rows } = queryAuditRows(app, {
        limit: 10,
        offset: 0,
      });
      return {
        totalVenues,
        publishedVenues,
        newEnquiries,
        qualifiedLeads,
        recentActivity: rows.map((row) => ({
          id: row.id,
          action: row.action,
          createdAt: row.created_at,
          actorName: row.user_name ?? null,
        })),
      };
    },
    { auth: true },
  );
}

void HttpError;
