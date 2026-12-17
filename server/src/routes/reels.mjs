// Reels: public active reel rail + admin CRUD, bulk import and display-order
// management backed by the SQLite `reels` table.

import { problems } from '../http.mjs';
import { Validator, isUuid, newId, nowIso } from '../validate.mjs';
import { makeSessionAudit } from '../auth.mjs';

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MAX_REEL_BULK_LINES = 100;
const MAX_TITLE_LENGTH = 240;
const DEFAULT_SORT_STEP = 10;
const YOUTUBE_OEMBED_TIMEOUT_MS = 2500;

function parseYouTubeVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  const value = input.trim();
  if (!value) return null;
  if (YOUTUBE_VIDEO_ID_PATTERN.test(value)) return value;

  let url;
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^m\./, '');
  const segments = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    const candidate = segments[0];
    return candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    const prefix = segments[0];
    if (['shorts', 'embed', 'live', 'v'].includes(prefix)) {
      const candidate = segments[1];
      if (candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) return candidate;
    }
    const queryId = url.searchParams.get('v');
    if (queryId && YOUTUBE_VIDEO_ID_PATTERN.test(queryId)) return queryId;
  }

  return null;
}

function shortUrl(videoId) {
  return `https://www.youtube.com/shorts/${videoId}`;
}

function thumbnailUrl(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/hq2.jpg`;
}

function normalizeNullableText(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function truncateTitle(value) {
  const trimmed = String(value ?? '').trim();
  if (trimmed.length <= MAX_TITLE_LENGTH) return trimmed;
  return trimmed.slice(0, MAX_TITLE_LENGTH).trimEnd();
}

function parseReelBulkLine(line) {
  const trimmed = line.trim();
  const parts = trimmed.split(/\s*\|\s*|\t+/).map((part) => part.trim());
  const [url = '', title, venueName, location] = parts;
  return {
    url,
    ...(title ? { title } : {}),
    ...(venueName ? { venueName } : {}),
    ...(location ? { location } : {}),
  };
}

async function fetchYouTubeTitle(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(shortUrl(videoId))}&format=json`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(YOUTUBE_OEMBED_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (typeof payload?.title !== 'string') return null;
    const title = truncateTitle(payload.title);
    return title || null;
  } catch {
    return null;
  }
}

function listRows(db, { activeOnly = false } = {}) {
  const where = activeOnly ? 'WHERE is_active = 1' : '';
  return db.all(`SELECT * FROM reels ${where} ORDER BY sort_order ASC, created_at ASC`);
}

function maxSortOrder(db) {
  const row = db.get('SELECT COALESCE(MAX(sort_order), 0) AS m FROM reels');
  return Number(row?.m ?? 0);
}

function validateThumbnailUrl(v, value, field = 'thumbnailUrl') {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    v.add(field, 'Use a full image URL.');
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    v.add(field, 'Thumbnail URL must be at most 500 characters.');
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
  } catch {
    v.add(field, 'Use a full image URL.');
    return undefined;
  }
  return trimmed;
}

function validateCreatePayload(body) {
  const v = new Validator();
  const src = body ?? {};
  const rawUrl = v.string('url', src.url, {
    min: 1,
    max: 500,
    label: 'YouTube link or video ID',
  });
  const title = v.optionalString('title', src.title, { max: MAX_TITLE_LENGTH, label: 'Title' });
  const venueName = v.nullableString('venueName', src.venueName, { max: 160, label: 'Venue name' });
  const location = v.nullableString('location', src.location, { max: 160, label: 'Location' });
  const thumbnailUrl = validateThumbnailUrl(v, src.thumbnailUrl);
  let sortOrder;
  if (src.sortOrder !== undefined && src.sortOrder !== null) {
    sortOrder = v.int('sortOrder', src.sortOrder, { min: 0, max: 9999, label: 'Sort order' });
  }
  let isActive = true;
  if (src.isActive !== undefined && src.isActive !== null) {
    isActive = v.bool('isActive', src.isActive, { label: 'Active flag' });
  }
  v.check();

  const videoId = parseYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw problems.validation(
      {
        url: [
          'Paste a YouTube Shorts, watch, youtu.be, or embed link (or an 11-character video ID).',
        ],
      },
      'Invalid YouTube link.',
    );
  }
  return {
    videoId,
    title: title ? truncateTitle(title) : undefined,
    venueName,
    location,
    thumbnailUrl: thumbnailUrl ?? undefined,
    sortOrder,
    isActive,
  };
}

export function registerReelRoutes(router) {
  // ── public: active reels in display order ───────────────────────────────
  router.get('/api/v1/public/reels', async (ctx) => {
    const rows = listRows(ctx.app.db, { activeOnly: true });
    return { items: rows.map((row) => ctx.ser.reel(row)) };
  });

  // ── admin: list all reels ────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/reels',
    async (ctx) => {
      const rows = listRows(ctx.app.db);
      return { items: rows.map((row) => ctx.ser.reel(row)) };
    },
    { auth: true },
  );

  // ── admin: create one reel ───────────────────────────────────────────────
  router.post(
    '/api/v1/admin/reels',
    async (ctx) => {
      const { app, body, ser, user, req } = ctx;
      const data = validateCreatePayload(body);
      const existing = app.db.get('SELECT id FROM reels WHERE video_id = ?', data.videoId);
      if (existing) {
        throw problems.conflict(
          `The YouTube video ${data.videoId} is already in the reel library.`,
          { url: ['This video is already in the reel library.'] },
        );
      }
      const title =
        data.title || (await fetchYouTubeTitle(data.videoId)) || `YouTube Short ${data.videoId}`;
      const sortOrder =
        data.sortOrder !== undefined ? data.sortOrder : maxSortOrder(app.db) + DEFAULT_SORT_STEP;
      const id = newId();
      const ts = nowIso();
      app.db.run(
        `INSERT INTO reels (id, video_id, title, video_url, thumbnail_url, venue_name, location, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        data.videoId,
        title,
        shortUrl(data.videoId),
        data.thumbnailUrl ?? thumbnailUrl(data.videoId),
        data.venueName ?? null,
        data.location ?? null,
        sortOrder,
        data.isActive ? 1 : 0,
        ts,
        ts,
      );
      makeSessionAudit(app, {
        action: 'reel.create',
        actor: user,
        req,
        entityType: 'Reel',
        entityId: id,
        statusCode: 201,
      });
      return ser.reel(app.db.get('SELECT * FROM reels WHERE id = ?', id));
    },
    { auth: true },
  );

  // ── admin: bulk create from pasted links ─────────────────────────────────
  router.post(
    '/api/v1/admin/reels/bulk',
    async (ctx) => {
      const { app, body, ser, user, req } = ctx;
      const v = new Validator();
      const input = v.string('input', body?.input, {
        min: 1,
        max: 50_000,
        label: 'Bulk reel links',
        trim: false,
      });
      v.check();

      const lines = input
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line, index) => ({ lineNumber: index + 1, raw: line.trim() }))
        .filter((line) => line.raw.length > 0);

      if (lines.length === 0) {
        throw problems.validation(
          { input: ['Paste at least one YouTube Shorts link, one per line.'] },
          'No links found.',
        );
      }
      if (lines.length > MAX_REEL_BULK_LINES) {
        throw problems.validation(
          { input: [`Add up to ${MAX_REEL_BULK_LINES} links at a time.`] },
          'Too many links in one batch.',
        );
      }

      const skipped = [];
      const candidates = [];
      for (const line of lines) {
        const parsed = parseReelBulkLine(line.raw);
        const videoId = parseYouTubeVideoId(parsed.url);
        if (!videoId) {
          skipped.push({
            lineNumber: line.lineNumber,
            value: line.raw.slice(0, 200),
            reason: 'invalid',
            message: 'Not a valid YouTube link or video ID.',
          });
          continue;
        }
        candidates.push({
          lineNumber: line.lineNumber,
          videoId,
          title: parsed.title,
          venueName: parsed.venueName,
          location: parsed.location,
          raw: line.raw,
        });
      }

      const existingIds = new Set(
        app.db.all('SELECT video_id FROM reels').map((row) => row.video_id),
      );
      const fresh = [];
      for (const candidate of candidates) {
        if (existingIds.has(candidate.videoId)) {
          skipped.push({
            lineNumber: candidate.lineNumber,
            value: candidate.raw.slice(0, 200),
            reason: 'duplicate',
            message: `The YouTube video ${candidate.videoId} is already in the reel library.`,
          });
          continue;
        }
        existingIds.add(candidate.videoId);
        fresh.push(candidate);
      }

      const fetchedTitles = await Promise.all(
        fresh.map((candidate) =>
          candidate.title ? Promise.resolve(candidate.title) : fetchYouTubeTitle(candidate.videoId),
        ),
      );

      let nextSortOrder = maxSortOrder(app.db) + DEFAULT_SORT_STEP;
      const createdIds = [];
      const ts = nowIso();
      app.helpers.transaction(() => {
        fresh.forEach((candidate, index) => {
          const id = newId();
          const title =
            truncateTitle(fetchedTitles[index] ?? '') || `YouTube Short ${candidate.videoId}`;
          app.db.run(
            `INSERT INTO reels (id, video_id, title, video_url, thumbnail_url, venue_name, location, sort_order, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            id,
            candidate.videoId,
            title,
            shortUrl(candidate.videoId),
            thumbnailUrl(candidate.videoId),
            normalizeNullableText(candidate.venueName),
            normalizeNullableText(candidate.location),
            nextSortOrder,
            ts,
            ts,
          );
          createdIds.push(id);
          nextSortOrder += DEFAULT_SORT_STEP;
        });
      });

      skipped.sort((a, b) => a.lineNumber - b.lineNumber);
      const created = createdIds
        .map((id) => app.db.get('SELECT * FROM reels WHERE id = ?', id))
        .filter(Boolean)
        .map((row) => ser.reel(row));
      makeSessionAudit(app, {
        action: 'reel.bulk_create',
        actor: user,
        req,
        entityType: 'Reel',
        entityId: null,
        statusCode: 201,
      });
      return { created, skipped, totalLines: lines.length };
    },
    { auth: true },
  );

  // ── admin: reorder reels ─────────────────────────────────────────────────
  router.patch(
    '/api/v1/admin/reels/reorder',
    async (ctx) => {
      const { app, body, ser, user, req } = ctx;
      const v = new Validator();
      const ids = v.array('ids', body?.ids, { required: true, min: 1, max: 500 });
      if (Array.isArray(ids)) {
        ids.forEach((id, index) => {
          if (typeof id !== 'string' || !isUuid(id)) v.add(`ids.${index}`, 'Invalid reel id.');
        });
      }
      v.check();
      const uniqueIds = Array.from(new Set(ids));
      if (uniqueIds.length !== ids.length) {
        throw problems.validation(
          { ids: ['Each reel can only appear once in the display order.'] },
          'Duplicate reel order.',
        );
      }
      const existing = listRows(app.db);
      const existingIds = new Set(existing.map((row) => row.id));
      const unknown = uniqueIds.filter((id) => !existingIds.has(id));
      if (unknown.length > 0) {
        throw problems.validation(
          { ids: ['One or more reels in the requested order no longer exist.'] },
          'Unknown reel.',
        );
      }
      const ordered = [
        ...uniqueIds,
        ...existing.filter((row) => !uniqueIds.includes(row.id)).map((row) => row.id),
      ];
      const ts = nowIso();
      app.helpers.transaction(() => {
        ordered.forEach((id, index) => {
          app.db.run(
            'UPDATE reels SET sort_order = ?, updated_at = ? WHERE id = ?',
            (index + 1) * DEFAULT_SORT_STEP,
            ts,
            id,
          );
        });
      });
      makeSessionAudit(app, {
        action: 'reel.reorder',
        actor: user,
        req,
        entityType: 'Reel',
        entityId: null,
        statusCode: 200,
      });
      return { items: listRows(app.db).map((row) => ser.reel(row)) };
    },
    { auth: true },
  );

  // ── admin: update a reel ─────────────────────────────────────────────────
  router.patch(
    '/api/v1/admin/reels/:id',
    async (ctx) => {
      const { app, params, body, ser, user, req } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const existing = app.db.get('SELECT * FROM reels WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Reel not found.');

      const src = body ?? {};
      const has = (key) => Object.prototype.hasOwnProperty.call(src, key);
      const sets = [];
      const values = [];
      let nextVideoId = existing.video_id;
      let urlChanged = false;

      if (has('url')) {
        const rawUrl = v.string('url', src.url, {
          min: 1,
          max: 500,
          label: 'YouTube link or video ID',
        });
        const videoId = rawUrl ? parseYouTubeVideoId(rawUrl) : null;
        if (!videoId) {
          v.add(
            'url',
            'Paste a YouTube Shorts, watch, youtu.be, or embed link (or an 11-character video ID).',
          );
        } else if (videoId !== existing.video_id) {
          const duplicate = app.db.get(
            'SELECT id FROM reels WHERE video_id = ? AND id <> ?',
            videoId,
            existing.id,
          );
          if (duplicate) {
            throw problems.conflict(
              `The YouTube video ${videoId} is already in the reel library.`,
              { url: ['This video is already in the reel library.'] },
            );
          }
          nextVideoId = videoId;
          urlChanged = true;
          sets.push('video_id = ?', 'video_url = ?');
          values.push(videoId, shortUrl(videoId));
        }
      }
      if (has('title')) {
        const title = v.string('title', src.title, {
          min: 1,
          max: MAX_TITLE_LENGTH,
          label: 'Title',
        });
        if (title !== undefined) {
          sets.push('title = ?');
          values.push(truncateTitle(title));
        }
      }
      if (has('venueName')) {
        const venueName = v.nullableString('venueName', src.venueName, {
          max: 160,
          label: 'Venue name',
        });
        sets.push('venue_name = ?');
        values.push(venueName);
      }
      if (has('location')) {
        const location = v.nullableString('location', src.location, {
          max: 160,
          label: 'Location',
        });
        sets.push('location = ?');
        values.push(location);
      }
      if (has('thumbnailUrl')) {
        const thumb = validateThumbnailUrl(v, src.thumbnailUrl);
        if (thumb !== undefined) {
          sets.push('thumbnail_url = ?');
          values.push(thumb ?? thumbnailUrl(nextVideoId));
        }
      } else if (urlChanged) {
        sets.push('thumbnail_url = ?');
        values.push(thumbnailUrl(nextVideoId));
      }
      if (has('sortOrder')) {
        const sortOrder = v.int('sortOrder', src.sortOrder, {
          min: 0,
          max: 9999,
          label: 'Sort order',
        });
        if (sortOrder !== undefined) {
          sets.push('sort_order = ?');
          values.push(sortOrder);
        }
      }
      if (has('isActive')) {
        const isActive = v.bool('isActive', src.isActive, { label: 'Active flag' });
        if (isActive !== undefined) {
          sets.push('is_active = ?');
          values.push(isActive ? 1 : 0);
        }
      }
      v.check();

      if (sets.length > 0) {
        sets.push('updated_at = ?');
        values.push(nowIso(), existing.id);
        app.db.run(`UPDATE reels SET ${sets.join(', ')} WHERE id = ?`, ...values);
      }
      makeSessionAudit(app, {
        action: 'reel.update',
        actor: user,
        req,
        entityType: 'Reel',
        entityId: existing.id,
        statusCode: 200,
      });
      return ser.reel(app.db.get('SELECT * FROM reels WHERE id = ?', existing.id));
    },
    { auth: true },
  );

  // ── admin: delete a reel ─────────────────────────────────────────────────
  router.delete(
    '/api/v1/admin/reels/:id',
    async (ctx) => {
      const { app, params, user, req } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid reel id.');
      const existing = app.db.get('SELECT id, video_id FROM reels WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Reel not found.');
      app.db.run('DELETE FROM reels WHERE id = ?', existing.id);
      makeSessionAudit(app, {
        action: 'reel.delete',
        actor: user,
        req,
        entityType: 'Reel',
        entityId: existing.id,
        statusCode: 204,
      });
      return undefined;
    },
    { auth: true },
  );
}
