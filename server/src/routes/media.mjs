// Media uploads: presign → browser PUT → finalize, venue media library
// operations, price-beat quotation uploads, and static /uploads serving.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { problems, queryString } from '../http.mjs';
import { Validator, isUuid, newId, nowIso, randomToken } from '../validate.mjs';
import {
  IMAGE_CONTENT_TYPES,
  VIDEO_CONTENT_TYPES,
  QUOTATION_CONTENT_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_QUOTATION_BYTES,
  normalizeContentType,
  extFromContentType,
  contentTypeForKey,
  imageSize,
} from '../media-utils.mjs';
import { makeSessionAudit } from '../auth.mjs';

const PURPOSES = ['VENUE', 'EMAIL_TEMPLATE', 'COUNTRY_FLAG'];

export function safeUploadPath(uploadsDir, key) {
  const root = path.resolve(uploadsDir);
  const target = path.resolve(root, String(key || ''));
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw problems.badRequest('Invalid storage key.');
  }
  return target;
}

function deleteStoredFile(app, key) {
  if (!key || String(key).startsWith('seed/')) return;
  try {
    const target = safeUploadPath(app.config.uploadsDir, key);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    /* best effort */
  }
}

function mediaItemForRow(ser, db, row) {
  if (row.kind === 'VIDEO' && row.thumbnail_media_id) {
    const rows = db.all('SELECT * FROM venue_media WHERE venue_id = ?', row.venue_id ?? '');
    const byId = new Map(rows.map((item) => [item.id, item]));
    return ser.adminMediaItemWithThumb(row, byId);
  }
  return ser.adminMediaItem(row, null);
}

function validatePresign(body, { allowVideo }) {
  const v = new Validator();
  const kind = body?.kind === undefined ? 'IMAGE' : body.kind;
  if (!['IMAGE', 'VIDEO'].includes(kind) || (!allowVideo && kind === 'VIDEO')) {
    v.add('kind', 'Kind must be IMAGE.');
  }
  const purpose = body?.purpose === undefined ? 'VENUE' : body.purpose;
  if (!PURPOSES.includes(purpose)) v.add('purpose', `Purpose must be one of: ${PURPOSES.join(', ')}.`);
  const contentType = normalizeContentType(body?.contentType);
  const rawSize = Number(body?.sizeBytes);
  const sizeBytes = Number.isFinite(rawSize) ? Math.trunc(rawSize) : NaN;

  if (kind === 'IMAGE') {
    const allowed = purpose === 'VENUE' ? IMAGE_CONTENT_TYPES : IMAGE_CONTENT_TYPES.filter((t) => t !== 'image/svg+xml');
    if (!contentType || !allowed.includes(contentType)) {
      v.add('contentType', `Content type must be one of: ${allowed.join(', ')}.`);
    }
  } else if (kind === 'VIDEO') {
    const allowed = VIDEO_CONTENT_TYPES;
    if (!contentType || !allowed.includes(contentType)) {
      v.add('contentType', `Video content type must be one of: ${allowed.join(', ')}.`);
    }
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    v.add('sizeBytes', 'sizeBytes must be a positive whole number.');
  } else {
    const max = kind === 'VIDEO' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (sizeBytes > max) {
      v.add('sizeBytes', `sizeBytes exceeds the ${kind === 'VIDEO' ? 'video' : 'image'} upload limit of ${max} bytes.`);
    }
  }

  let fileName = null;
  if (body?.fileName !== undefined && body?.fileName !== null) {
    if (typeof body.fileName !== 'string' || body.fileName.trim().length === 0 || body.fileName.length > 255) {
      v.add('fileName', 'fileName must be between 1 and 255 characters.');
    } else fileName = body.fileName.trim();
  }
  v.check();
  return { kind, purpose, contentType, sizeBytes, fileName };
}

export function registerMediaRoutes(router, app) {
  // ── admin: presign ──────────────────────────────────────────────────────
  router.post(
    '/api/v1/admin/media/presign',
    async (ctx) => {
      const { app: appCtx, body, user, req } = ctx;
      const data = validatePresign(body, { allowVideo: true });
      const mediaId = newId();
      const ext = extFromContentType(data.contentType);
      const key = `media/${data.purpose.toLowerCase()}/${mediaId}.${ext}`;
      const token = randomToken(24);
      const ts = nowIso();
      appCtx.db.run(
        `INSERT INTO venue_media (id, venue_id, kind, state, purpose, file_name, content_type, size_bytes, width, height,
           storage_key, upload_token, thumbnail_media_id, sort_order, created_at, updated_at)
         VALUES (?, NULL, ?, 'PENDING', ?, ?, ?, ?, NULL, NULL, ?, ?, NULL, NULL, ?, ?)`,
        mediaId,
        data.kind,
        data.purpose,
        data.fileName,
        data.contentType,
        data.sizeBytes,
        key,
        token,
        ts,
        ts,
      );
      void user;
      void req;
      return {
        mediaId,
        key,
        url: `${ctx.baseUrl}/api/v1/media/upload/${mediaId}`,
        requiredHeaders: {
          'Content-Type': data.contentType,
          'x-upload-token': token,
        },
      };
    },
    { auth: true },
  );

  // ── browser PUT target for presigned uploads ────────────────────────────
  router.put('/api/v1/media/upload/:mediaId', async (ctx) => {
    const { app: appCtx, req, res, params } = ctx;
    if (!isUuid(params.mediaId)) throw problems.badRequest('Invalid media id.');
    const row = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', params.mediaId);
    if (!row) throw problems.notFound('Media upload not found.');
    if (row.state !== 'PENDING') {
      throw problems.conflict('This media upload has already been completed.');
    }
    const token = req.headers['x-upload-token'];
    if (!token || token !== row.upload_token) {
      throw problems.forbidden('The upload token is missing or invalid.');
    }
    const contentType = normalizeContentType(req.headers['content-type']);
    if (contentType && contentType !== row.content_type) {
      throw problems.badRequest(`Content-Type must be ${row.content_type}.`);
    }
    const bytes = await ctx.readRaw(MAX_VIDEO_BYTES + 1024);
    if (!bytes || bytes.length === 0) throw problems.badRequest('The uploaded file is empty.');
    const limit = row.kind === 'VIDEO' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (bytes.length > limit) throw problems.payloadTooLarge('The uploaded file exceeds the size limit.');

    const target = safeUploadPath(appCtx.config.uploadsDir, row.storage_key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    appCtx.db.run('UPDATE venue_media SET size_bytes = ?, updated_at = ? WHERE id = ?', bytes.length, nowIso(), row.id);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true }));
  });

  // ── admin: finalize venue/country media ─────────────────────────────────
  router.post(
    '/api/v1/admin/media/finalize',
    async (ctx) => {
      const { app: appCtx, body, ser } = ctx;
      const v = new Validator();
      const mediaId = v.uuid('mediaId', body?.mediaId);
      if (mediaId === undefined) v.add('mediaId', 'mediaId must be a valid UUID.');
      v.check();
      const row = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', mediaId);
      if (!row) throw problems.notFound('Media upload not found.');
      if (row.state === 'FAILED') throw problems.badRequest('This media upload has failed and cannot be finalized.');
      if (row.state === 'READY') return mediaItemForRow(ser, appCtx.db, row);

      const target = safeUploadPath(appCtx.config.uploadsDir, row.storage_key);
      if (!fs.existsSync(target)) {
        throw problems.badRequest('No uploaded file was found for this media. Upload the file to the presigned URL first.');
      }
      const stat = fs.statSync(target);
      let width = null;
      let height = null;
      if (row.kind === 'IMAGE') {
        const dims = imageSize(fs.readFileSync(target));
        if (dims) {
          width = dims.width;
          height = dims.height;
        }
      }
      appCtx.db.run(
        `UPDATE venue_media SET state = 'READY', size_bytes = ?, width = ?, height = ?, updated_at = ? WHERE id = ?`,
        stat.size,
        width,
        height,
        nowIso(),
        mediaId,
      );
      const updated = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', mediaId);
      return mediaItemForRow(ser, appCtx.db, updated);
    },
    { auth: true },
  );

  // ── admin: finalize rich-text email image ───────────────────────────────
  router.post(
    '/api/v1/admin/media/email-image/finalize',
    async (ctx) => {
      const { app: appCtx, body, ser } = ctx;
      const v = new Validator();
      if (!isUuid(body?.mediaId)) v.add('mediaId', 'mediaId must be a valid UUID.');
      v.check();
      const row = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', body.mediaId);
      if (!row) throw problems.notFound('Media upload not found.');
      if (row.kind !== 'IMAGE') throw problems.badRequest('Only image uploads can be finalized as email images.');
      if (row.purpose !== 'EMAIL_TEMPLATE') {
        throw problems.badRequest('This upload was not created with purpose EMAIL_TEMPLATE.');
      }
      let current = row;
      if (row.state === 'PENDING') {
        const target = safeUploadPath(appCtx.config.uploadsDir, row.storage_key);
        if (!fs.existsSync(target)) {
          throw problems.badRequest('Upload the image to the presigned URL before finalizing.');
        }
        const stat = fs.statSync(target);
        const dims = imageSize(fs.readFileSync(target));
        appCtx.db.run(
          `UPDATE venue_media SET state = 'READY', size_bytes = ?, width = ?, height = ?, updated_at = ? WHERE id = ?`,
          stat.size,
          dims?.width ?? null,
          dims?.height ?? null,
          nowIso(),
          row.id,
        );
        current = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', row.id);
      }
      if (current.state !== 'READY') throw problems.badRequest('The email image could not be finalized.');
      return {
        mediaId: current.id,
        url: ser.urlFor(current.storage_key),
        width: current.width ?? null,
        height: current.height ?? null,
      };
    },
    { auth: true },
  );

  // ── admin: venue media library ──────────────────────────────────────────
  function requireVenue(db, venueId) {
    if (!isUuid(venueId)) throw problems.badRequest('Invalid venue id.');
    const venue = db.get('SELECT * FROM venues WHERE id = ?', venueId);
    if (!venue) throw problems.notFound('Venue not found.');
    return venue;
  }

  router.get(
    '/api/v1/admin/venues/:venueId/media',
    async (ctx) => {
      const venue = requireVenue(ctx.app.db, ctx.params.venueId);
      return ctx.ser.venueMediaList(venue);
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/venues/:venueId/media',
    async (ctx) => {
      const { app: appCtx, params, body, ser, user, req } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      const v = new Validator();
      if (!isUuid(body?.mediaId)) v.add('mediaId', 'mediaId must be a valid UUID.');
      v.check();
      const row = appCtx.db.get('SELECT * FROM venue_media WHERE id = ?', body.mediaId);
      if (!row) throw problems.notFound('Media upload not found.');
      if (row.state !== 'READY') {
        throw problems.badRequest('Finalize the media upload before attaching it to a venue.');
      }
      if (row.venue_id && row.venue_id !== venue.id) {
        throw problems.conflict('This media item is already attached to another venue.');
      }
      if (row.purpose !== 'VENUE') throw problems.badRequest('Only VENUE uploads can be attached to a venue.');
      if (!row.venue_id) {
        const maxRow = appCtx.db.get(
          'SELECT MAX(COALESCE(sort_order, 0)) AS m FROM venue_media WHERE venue_id = ?',
          venue.id,
        );
        const nextOrder = Number(maxRow?.m ?? 0) + 1;
        appCtx.db.run(
          'UPDATE venue_media SET venue_id = ?, sort_order = ?, updated_at = ? WHERE id = ?',
          venue.id,
          nextOrder,
          nowIso(),
          row.id,
        );
        if (row.kind === 'IMAGE' && !venue.cover_media_id) {
          appCtx.db.run('UPDATE venues SET cover_media_id = ?, updated_at = ? WHERE id = ?', row.id, nowIso(), venue.id);
        }
      }
      makeSessionAudit(appCtx, {
        action: 'venue.media.attach',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venue.id,
        statusCode: 200,
      });
      const fresh = appCtx.db.get('SELECT * FROM venues WHERE id = ?', venue.id);
      void ser;
      return ctx.ser.venueMediaList(fresh);
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/venues/:venueId/media/order',
    async (ctx) => {
      const { app: appCtx, params, body, user, req } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      const mediaIds = body?.mediaIds;
      if (!Array.isArray(mediaIds) || mediaIds.length === 0 || mediaIds.some((id) => !isUuid(id))) {
        throw problems.validation({ mediaIds: ['Provide at least one valid media id.'] });
      }
      const current = appCtx.db.all(
        'SELECT id FROM venue_media WHERE venue_id = ? ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC',
        venue.id,
      );
      const currentIds = current.map((row) => row.id);
      for (const mediaId of mediaIds) {
        if (!currentIds.includes(mediaId)) {
          throw problems.validation({ mediaIds: ['One or more media items do not belong to this venue.'] });
        }
      }
      const ordered = [...new Set(mediaIds)];
      const remaining = currentIds.filter((id) => !ordered.includes(id));
      const finalOrder = [...ordered, ...remaining];
      const ts = nowIso();
      ctx.helpers.transaction(() => {
        finalOrder.forEach((mediaId, index) => {
          appCtx.db.run('UPDATE venue_media SET sort_order = ?, updated_at = ? WHERE id = ?', index + 1, ts, mediaId);
        });
      });
      makeSessionAudit(appCtx, {
        action: 'venue.media.reorder',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venue.id,
        statusCode: 200,
      });
      return ctx.ser.venueMediaList(venue);
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/venues/:venueId/media/cover',
    async (ctx) => {
      const { app: appCtx, params, body, user, req } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      if (!isUuid(body?.mediaId)) {
        throw problems.validation({ mediaId: ['mediaId must be a valid UUID.'] });
      }
      const row = appCtx.db.get(
        'SELECT * FROM venue_media WHERE id = ? AND venue_id = ?',
        body.mediaId,
        venue.id,
      );
      if (!row) throw problems.notFound('Media item not found on this venue.');
      if (row.kind !== 'IMAGE' || row.state !== 'READY') {
        throw problems.badRequest('Only ready images can be used as the venue cover.');
      }
      appCtx.db.run('UPDATE venues SET cover_media_id = ?, updated_at = ? WHERE id = ?', row.id, nowIso(), venue.id);
      makeSessionAudit(appCtx, {
        action: 'venue.media.cover',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venue.id,
        statusCode: 200,
      });
      return ctx.ser.venueMediaList(appCtx.db.get('SELECT * FROM venues WHERE id = ?', venue.id));
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/venues/:venueId/media/:mediaId/video-thumbnail',
    async (ctx) => {
      const { app: appCtx, params, body } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      const media = appCtx.db.get(
        'SELECT * FROM venue_media WHERE id = ? AND venue_id = ?',
        params.mediaId,
        venue.id,
      );
      if (!media) throw problems.notFound('Media item not found on this venue.');
      if (media.kind !== 'VIDEO') {
        throw problems.validation({ thumbnailMediaId: ['Thumbnails can only be set on video media.'] });
      }
      const thumbId = body?.thumbnailMediaId ?? null;
      if (thumbId !== null) {
        if (!isUuid(thumbId)) {
          throw problems.validation({ thumbnailMediaId: ['thumbnailMediaId must be a valid UUID or null.'] });
        }
        const thumb = appCtx.db.get(
          'SELECT * FROM venue_media WHERE id = ? AND venue_id = ?',
          thumbId,
          venue.id,
        );
        if (!thumb || thumb.kind !== 'IMAGE' || thumb.state !== 'READY') {
          throw problems.validation({ thumbnailMediaId: ['Choose a ready image from this venue as the video thumbnail.'] });
        }
        if (thumb.id === media.id) {
          throw problems.validation({ thumbnailMediaId: ['A video cannot use itself as its thumbnail.'] });
        }
      }
      appCtx.db.run(
        'UPDATE venue_media SET thumbnail_media_id = ?, updated_at = ? WHERE id = ?',
        thumbId,
        nowIso(),
        media.id,
      );
      return ctx.ser.venueMediaList(venue);
    },
    { auth: true },
  );

  function detachMedia(appCtx, venue, row) {
    appCtx.db.run('DELETE FROM venue_media WHERE id = ?', row.id);
    appCtx.db.run('UPDATE venue_media SET thumbnail_media_id = NULL WHERE thumbnail_media_id = ?', row.id);
    if (venue.cover_media_id === row.id) {
      const nextCover = appCtx.db.get(
        `SELECT id FROM venue_media WHERE venue_id = ? AND kind = 'IMAGE' AND state = 'READY'
         ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC LIMIT 1`,
        venue.id,
      );
      appCtx.db.run(
        'UPDATE venues SET cover_media_id = ?, updated_at = ? WHERE id = ?',
        nextCover?.id ?? null,
        nowIso(),
        venue.id,
      );
    }
    deleteStoredFile(appCtx, row.storage_key);
  }

  router.delete(
    '/api/v1/admin/venues/:venueId/media/images',
    async (ctx) => {
      const { app: appCtx, params, user, req } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      const images = appCtx.db.all(
        "SELECT * FROM venue_media WHERE venue_id = ? AND kind = 'IMAGE'",
        venue.id,
      );
      ctx.helpers.transaction(() => {
        appCtx.db.run("DELETE FROM venue_media WHERE venue_id = ? AND kind = 'IMAGE'", venue.id);
        appCtx.db.run(
          "UPDATE venue_media SET thumbnail_media_id = NULL WHERE venue_id = ? AND thumbnail_media_id IS NOT NULL",
          venue.id,
        );
        appCtx.db.run('UPDATE venues SET cover_media_id = NULL, updated_at = ? WHERE id = ?', nowIso(), venue.id);
      });
      for (const image of images) deleteStoredFile(appCtx, image.storage_key);
      makeSessionAudit(appCtx, {
        action: 'venue.media.delete',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venue.id,
        statusCode: 200,
      });
      return ctx.ser.venueMediaList(appCtx.db.get('SELECT * FROM venues WHERE id = ?', venue.id));
    },
    { auth: true },
  );

  router.delete(
    '/api/v1/admin/venues/:venueId/media/:mediaId',
    async (ctx) => {
      const { app: appCtx, params, user, req } = ctx;
      const venue = requireVenue(appCtx.db, params.venueId);
      const row = appCtx.db.get(
        'SELECT * FROM venue_media WHERE id = ? AND venue_id = ?',
        params.mediaId,
        venue.id,
      );
      if (!row) throw problems.notFound('Media item not found on this venue.');
      detachMedia(appCtx, venue, row);
      makeSessionAudit(appCtx, {
        action: 'venue.media.delete',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venue.id,
        statusCode: 200,
      });
      return ctx.ser.venueMediaList(appCtx.db.get('SELECT * FROM venues WHERE id = ?', venue.id));
    },
    { auth: true },
  );

  // ── static uploads ──────────────────────────────────────────────────────
  router.get('/uploads/*', async (ctx) => {
    serveUpload(app, ctx.req, ctx.res, ctx.params);
  });
  router.get('/uploads', async (ctx) => {
    serveUpload(app, ctx.req, ctx.res, ctx.params);
  });

  // ── public: quota upload for price-beat quotations ──────────────────────
  router.put('/api/v1/media/quotation/upload/:uploadId', async (ctx) => {
    const { app: appCtx, req, res, params } = ctx;
    if (!isUuid(params.uploadId)) throw problems.badRequest('Invalid upload id.');
    const row = appCtx.db.get('SELECT * FROM quotation_uploads WHERE id = ?', params.uploadId);
    if (!row) throw problems.notFound('Quotation upload not found.');
    if (row.state !== 'PENDING') throw problems.conflict('This quotation upload has already been completed.');
    const token = req.headers['x-upload-token'];
    if (!token || token !== row.upload_token) throw problems.forbidden('The upload token is missing or invalid.');
    const contentType = normalizeContentType(req.headers['content-type']);
    if (contentType && contentType !== row.content_type) {
      throw problems.badRequest(`Content-Type must be ${row.content_type}.`);
    }
    const bytes = await ctx.readRaw(MAX_QUOTATION_BYTES + 1024);
    if (!bytes || bytes.length === 0) throw problems.badRequest('The uploaded file is empty.');
    if (bytes.length > MAX_QUOTATION_BYTES) throw problems.payloadTooLarge('Quotation upload must be 15 MB or smaller.');
    const target = safeUploadPath(appCtx.config.uploadsDir, row.key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    appCtx.db.run(
      "UPDATE quotation_uploads SET state = 'READY', size_bytes = ?, updated_at = ? WHERE id = ?",
      bytes.length,
      nowIso(),
      row.id,
    );
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: true }));
  });
}

export function serveUpload(app, req, res, params) {
  const wildcard = Array.isArray(params?.['*']) ? params['*'].join('/') : String(params?.['*'] ?? '');
  const decoded = wildcard
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .join('/');
  if (!decoded) throw problems.notFound('File not found.');
  let target;
  try {
    target = safeUploadPath(app.config.uploadsDir, decoded);
  } catch {
    throw problems.notFound('File not found.');
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw problems.notFound('File not found.');
  const stat = fs.statSync(target);
  res.statusCode = 200;
  res.setHeader('Content-Type', contentTypeForKey(decoded));
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(fs.readFileSync(target));
}

export function presignQuotation(app, baseUrl, body) {
  const v = new Validator();
  const contentType = normalizeContentType(body?.contentType);
  if (!QUOTATION_CONTENT_TYPES.includes(contentType)) {
    v.add('contentType', `contentType must be one of: ${QUOTATION_CONTENT_TYPES.join(', ')}.`);
  }
  const sizeBytes = Number(body?.sizeBytes);
  if (!Number.isFinite(sizeBytes) || !Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    v.add('sizeBytes', 'sizeBytes must be a positive whole number.');
  } else if (sizeBytes > MAX_QUOTATION_BYTES) {
    v.add('sizeBytes', 'Quotation upload must be 15 MB or smaller.');
  }
  let fileName = null;
  if (body?.fileName !== undefined && body?.fileName !== null) {
    if (typeof body.fileName !== 'string' || body.fileName.trim().length === 0 || body.fileName.length > 255) {
      v.add('fileName', 'fileName must be between 1 and 255 characters.');
    } else fileName = body.fileName.trim();
  }
  v.check();
  const uploadId = newId();
  const key = `quotations/${uploadId}.${extFromContentType(contentType)}`;
  const token = randomToken(24);
  const ts = nowIso();
  app.db.run(
    `INSERT INTO quotation_uploads (id, key, file_name, content_type, size_bytes, state, upload_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
    uploadId,
    key,
    fileName,
    contentType,
    sizeBytes,
    token,
    ts,
    ts,
  );
  return {
    uploadId,
    key,
    url: `${baseUrl}/api/v1/media/quotation/upload/${uploadId}`,
    requiredHeaders: {
      'Content-Type': contentType,
      'x-upload-token': token,
    },
  };
}

void crypto;
void queryString;
