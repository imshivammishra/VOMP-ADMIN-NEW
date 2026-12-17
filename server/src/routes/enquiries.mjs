// Enquiries: public lead submission + price-beat challenge flow, and admin
// inbox, transitions, suggestions and attachment downloads.

import fs from 'node:fs';
import path from 'node:path';
import { HttpError, queryString } from '../http.mjs';
import {
  Validator,
  patterns,
  isPlainObject,
  isValidIsoDate,
  nowIso,
  newId,
  parsePagination,
  paginated,
  likePattern,
} from '../validate.mjs';
import { makeSessionAudit } from '../auth.mjs';
import { parseJson } from '../db.mjs';
import { VENUE_SELECT } from '../serializers.mjs';
import { maskName, QUOTATION_CONTENT_TYPES, MAX_QUOTATION_BYTES } from '../media-utils.mjs';
import { safeUploadPath, presignQuotation } from './media.mjs';
import { captureEnquirySubscriber } from './subscribers.mjs';

const ENQUIRY_SOURCES = [
  'QUICK_QUOTE',
  'VENUE_DETAIL_QUOTE',
  'PRICE_BEAT_CHALLENGE',
  'VENUE_PARTNER',
  'CONTACT',
];
const ENQUIRY_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'CLOSED', 'SPAM'];
const TRANSITION_STATUSES = ['CONTACTED', 'QUALIFIED', 'CLOSED', 'SPAM'];
const PREFERRED_TIME_WINDOWS = ['MORNING', 'AFTERNOON', 'EVENING', 'FULL_DAY', 'FLEXIBLE'];

// ── validation helpers ─────────────────────────────────────────────────────

function reqString(v, field, value, min, max) {
  if (value === undefined || value === null) {
    v.add(field, 'Required');
    return undefined;
  }
  if (typeof value !== 'string') {
    v.add(field, 'Expected string');
    return undefined;
  }
  if (value.length < min) {
    v.add(field, `String must contain at least ${min} character(s)`);
    return undefined;
  }
  if (value.length > max) {
    v.add(field, `String must contain at most ${max} character(s)`);
    return undefined;
  }
  return value;
}

function optString(v, field, value, { min = 1, max = Infinity } = {}) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    v.add(field, 'Expected string');
    return undefined;
  }
  if (value.length < min) {
    v.add(field, `String must contain at least ${min} character(s)`);
    return undefined;
  }
  if (value.length > max) {
    v.add(field, `String must contain at most ${max} character(s)`);
    return undefined;
  }
  return value;
}

function coerceInt(v, field, value, min, max) {
  if (value === undefined || value === null) return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    v.add(field, 'Expected integer');
    return undefined;
  }
  if (n < min) {
    v.add(field, `Number must be greater than or equal to ${min}`);
    return undefined;
  }
  if (n > max) {
    v.add(field, `Number must be less than or equal to ${max}`);
    return undefined;
  }
  return n;
}

function parseOptionalEmail(v, value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    v.add('email', 'Invalid email');
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (trimmed.length > 254 || !patterns.email.test(trimmed)) {
    v.add('email', 'Invalid email');
    return undefined;
  }
  return trimmed;
}

function parseMobile(v, value) {
  if (typeof value !== 'string' || !patterns.mobile.test(value)) {
    v.add('mobile', 'Mobile must be a valid Indian number in +91XXXXXXXXXX format');
    return undefined;
  }
  return value;
}

function parseIsoDateField(v, field, value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !isValidIsoDate(value)) {
    v.add(field, 'Date must be YYYY-MM-DD');
    return undefined;
  }
  return value;
}

function parseBoolean(v, field, value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') {
    v.add(field, 'Expected boolean');
    return undefined;
  }
  return value;
}

function parseContext(v, value) {
  if (value === undefined || value === null) return {};
  if (!isPlainObject(value)) {
    v.add('context', 'Expected object');
    return {};
  }
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean'
    ) {
      out[key] = item;
    } else {
      v.add('context', 'Invalid context value');
    }
  }
  return out;
}

function parseCommonEnquiryFields(v, src) {
  return {
    name: reqString(v, 'name', src.name, 2, 120),
    mobile: parseMobile(v, src.mobile),
    email: parseOptionalEmail(v, src.email),
    marketingConsent: parseBoolean(v, 'marketingConsent', src.marketingConsent),
    city: optString(v, 'city', src.city, { min: 2, max: 80 }),
    venueName: optString(v, 'venueName', src.venueName, { min: 2, max: 200 }),
    eventDate: parseIsoDateField(v, 'eventDate', src.eventDate),
    guestCount: coerceInt(v, 'guestCount', src.guestCount, 1, 100000),
    message: optString(v, 'message', src.message, { min: 0, max: 4000 }),
    pagePath: optString(v, 'pagePath', src.pagePath, { min: 1, max: 300 }),
    context: parseContext(v, src.context),
  };
}

function parseCreateEnquiry(body) {
  const v = new Validator();
  const src = isPlainObject(body) ? body : {};
  if (!isPlainObject(body)) v.add('body', 'Expected object');
  const source = v.enumValue('source', src.source, ENQUIRY_SOURCES);
  const base = parseCommonEnquiryFields(v, src);
  let venueId;
  if (src.venueId !== undefined && src.venueId !== null) {
    if (typeof src.venueId !== 'string' || !patterns.uuid.test(src.venueId)) {
      v.add('venueId', 'Invalid id');
    } else venueId = src.venueId;
  }
  const eventType = optString(v, 'eventType', src.eventType, { min: 2, max: 60 });
  let eventDateEnd = parseIsoDateField(v, 'eventDateEnd', src.eventDateEnd);
  const preferredTimeWindow =
    src.preferredTimeWindow === undefined || src.preferredTimeWindow === null
      ? undefined
      : v.enumValue('preferredTimeWindow', src.preferredTimeWindow, PREFERRED_TIME_WINDOWS);
  const localityPreference = optString(v, 'localityPreference', src.localityPreference, {
    min: 1,
    max: 120,
  });
  const venueTypePreference = optString(v, 'venueTypePreference', src.venueTypePreference, {
    min: 1,
    max: 120,
  });
  const roomsRequired = coerceInt(v, 'roomsRequired', src.roomsRequired, 0, 1000);
  const foodPreference = optString(v, 'foodPreference', src.foodPreference, { min: 1, max: 120 });
  const budgetRangeLabel = optString(v, 'budgetRangeLabel', src.budgetRangeLabel, {
    min: 1,
    max: 120,
  });
  v.check();
  return {
    source,
    ...base,
    venueId,
    eventType,
    eventDateEnd,
    preferredTimeWindow,
    localityPreference,
    venueTypePreference,
    roomsRequired,
    foodPreference,
    budgetRangeLabel,
  };
}

function parseCreatePriceBeat(body) {
  const v = new Validator();
  const src = isPlainObject(body) ? body : {};
  if (!isPlainObject(body)) v.add('body', 'Expected object');
  const base = parseCommonEnquiryFields(v, src);
  const q = isPlainObject(src.quotation) ? src.quotation : {};
  if (!isPlainObject(src.quotation)) v.add('quotation', 'Required');
  let uploadId;
  if (typeof q.uploadId !== 'string' || !patterns.uuid.test(q.uploadId)) {
    v.add('quotation.uploadId', 'Invalid id');
  } else uploadId = q.uploadId;
  const key = reqString(v, 'quotation.key', q.key, 1, 512);
  let fileName;
  if (q.fileName !== undefined && q.fileName !== null) {
    fileName = reqString(v, 'quotation.fileName', q.fileName, 1, 255);
  }
  const contentType =
    typeof q.contentType === 'string' && QUOTATION_CONTENT_TYPES.includes(q.contentType)
      ? q.contentType
      : (v.add('quotation.contentType', 'Invalid enum value'), undefined);
  const sizeBytes = coerceInt(v, 'quotation.sizeBytes', q.sizeBytes, 1, MAX_QUOTATION_BYTES);
  v.check();
  return {
    ...base,
    quotation: { uploadId, key, fileName, contentType, sizeBytes },
  };
}

// ── domain helpers ──────────────────────────────────────────────────────────

function withMarketingConsentContext(context, marketingConsent) {
  return {
    ...context,
    marketingConsent: Boolean(marketingConsent),
    marketingConsentCapturedAt: marketingConsent ? new Date().toISOString() : null,
  };
}

function extractCampaignAttribution(context) {
  const read = (key) => {
    const value = context[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return null;
  };
  const campaignLinkId = read('campaign_link_id');
  const campaignSource = read('utm_source') ?? read('inferredPlatform');
  const campaignMedium = read('utm_medium');
  const campaignName = read('utm_campaign');
  const campaignCity = read('selectedCity') ?? read('city');
  return {
    isCampaignLead: Boolean(campaignLinkId || campaignSource || campaignName || read('popupTrigger')),
    campaignLinkId,
    campaignSource,
    campaignMedium,
    campaignName,
    campaignCity,
  };
}

function toSubscriberEnquirySource(source) {
  return `enquiry_${String(source).toLowerCase()}`;
}

const ENQUIRY_INSERT_COLUMNS = [
  'id',
  'source',
  'name',
  'mobile',
  'email',
  'marketing_consent',
  'city',
  'venue_id',
  'venue_name',
  'event_type',
  'event_date',
  'event_date_end',
  'preferred_time_window',
  'locality_preference',
  'venue_type_preference',
  'rooms_required',
  'food_preference',
  'budget_range_label',
  'guest_count',
  'message',
  'page_path',
  'context',
  'status',
  'is_campaign_lead',
  'campaign_link_id',
  'campaign_source',
  'campaign_medium',
  'campaign_name',
  'campaign_city',
  'admin_notes',
  'last_action_by',
  'created_at',
  'updated_at',
];

function insertEnquiry(app, input, { source, context, attachments = [] }) {
  const ts = nowIso();
  const id = newId();
  const attribution = extractCampaignAttribution(context);
  const values = [
    id,
    source,
    input.name,
    input.mobile,
    input.email ?? null,
    input.marketingConsent === undefined ? null : input.marketingConsent ? 1 : 0,
    input.city ?? null,
    input.venueId ?? null,
    input.venueName ?? null,
    input.eventType ?? null,
    input.eventDate ?? null,
    input.eventDateEnd ?? null,
    input.preferredTimeWindow ?? null,
    input.localityPreference ?? null,
    input.venueTypePreference ?? null,
    input.roomsRequired ?? null,
    input.foodPreference ?? null,
    input.budgetRangeLabel ?? null,
    input.guestCount ?? null,
    input.message ?? null,
    input.pagePath ?? null,
    JSON.stringify(context),
    'NEW',
    attribution.isCampaignLead ? 1 : 0,
    attribution.campaignLinkId,
    attribution.campaignSource,
    attribution.campaignMedium,
    attribution.campaignName,
    attribution.campaignCity,
    null,
    null,
    ts,
    ts,
  ];
  const placeholders = ENQUIRY_INSERT_COLUMNS.map(() => '?').join(', ');
  app.helpers.transaction(() => {
    app.db.run(
      `INSERT INTO enquiries (${ENQUIRY_INSERT_COLUMNS.join(', ')}) VALUES (${placeholders})`,
      ...values,
    );
    for (const attachment of attachments) {
      app.db.run(
        `INSERT INTO enquiry_attachments (id, enquiry_id, kind, file_name, content_type, size_bytes, storage_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        id,
        attachment.kind,
        attachment.fileName ?? null,
        attachment.contentType,
        attachment.sizeBytes,
        attachment.s3Key,
        ts,
      );
    }
  });
  return app.db.get('SELECT * FROM enquiries WHERE id = ?', id);
}

function captureSubscriberFromEnquiry(app, input) {
  if (!input.marketingConsent || !input.email) return;
  try {
    captureEnquirySubscriber(app, {
      email: input.email,
      name: input.name,
      city: input.city,
      phone: input.mobile,
      source: toSubscriberEnquirySource(input.source),
    });
  } catch (error) {
    console.error('[enquiries] subscriber capture failed:', error?.message ?? error);
  }
}

function maskEnquiryName(raw) {
  return maskName(raw);
}

const SUGGESTION_SELECT = `
  SELECT s.*,
         v.name AS venue_name,
         v.slug AS venue_slug,
         v.venue_type AS venue_type,
         v.capacity_min AS capacity_min,
         v.capacity_max AS capacity_max,
         ci.name AS city_name,
         l.name AS locality_name
  FROM enquiry_suggestions s
  JOIN venues v ON v.id = s.venue_id
  LEFT JOIN location_cities ci ON ci.id = v.location_city_id
  LEFT JOIN location_localities l ON l.id = v.location_locality_id
`;

function findSuggestions(app, enquiryId) {
  return app.db.all(
    `${SUGGESTION_SELECT} WHERE s.enquiry_id = ? ORDER BY s.sort_order ASC, s.score DESC`,
    enquiryId,
  );
}

function sameText(a, b) {
  return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
}

function scoreVenueForEnquiry(enquiry, venue) {
  let score = 0;
  const reasons = [];
  const eventTypes = parseJson(venue.event_types, []);
  const gallery = parseJson(venue.gallery_image_urls, []);

  if (enquiry.city && venue.city_name && sameText(enquiry.city, venue.city_name)) {
    score += 35;
    reasons.push('City match');
  }
  if (
    enquiry.locality_preference &&
    venue.locality_name &&
    sameText(enquiry.locality_preference, venue.locality_name)
  ) {
    score += 15;
    reasons.push('Locality preference match');
  }
  if (
    enquiry.guest_count &&
    Number(venue.capacity_min) <= Number(enquiry.guest_count) &&
    Number(venue.capacity_max) >= Number(enquiry.guest_count)
  ) {
    score += 25;
    reasons.push(`Fits ${Number(enquiry.guest_count).toLocaleString('en-IN')} guests`);
  }
  if (
    enquiry.event_type &&
    Array.isArray(eventTypes) &&
    eventTypes.includes(enquiry.event_type)
  ) {
    score += 20;
    reasons.push(`Supports ${String(enquiry.event_type).toLowerCase()} events`);
  }
  if (
    enquiry.venue_type_preference &&
    venue.venue_type &&
    sameText(enquiry.venue_type_preference, venue.venue_type)
  ) {
    score += 10;
    reasons.push('Venue type preference match');
  }
  if (venue.is_partner) {
    score += 8;
    reasons.push('Partner venue');
  }
  if (venue.cover_image_url && Array.isArray(gallery) && gallery.length >= 2) {
    score += 5;
    reasons.push('Strong media coverage');
  }
  return { score, reasons };
}

function parseDateTimeQuery(v, field, raw) {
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

function firstValue(query, key) {
  const value = query[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

// ── routes ──────────────────────────────────────────────────────────────────

export function registerEnquiryRoutes(router) {
  const requireAdmin = { auth: true };

  // ── public: submit enquiry ──────────────────────────────────────────────
  router.post(
    '/api/v1/enquiries',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const input = parseCreateEnquiry(body);
      if (input.venueId) {
        const venue = app.db.get('SELECT id FROM venues WHERE id = ?', input.venueId);
        if (!venue) {
          throw new HttpError(
            400,
            'Invalid venue reference',
            'The selected venue could not be found. Please refresh and try again.',
          );
        }
      }
      const context = withMarketingConsentContext(input.context, input.marketingConsent);
      const row = insertEnquiry(app, input, { source: input.source, context });
      captureSubscriberFromEnquiry(app, {
        source: input.source,
        name: input.name,
        mobile: input.mobile,
        email: input.email,
        city: input.city,
        marketingConsent: input.marketingConsent,
      });
      return ser.enquiry(row);
    },
    { status: 201 },
  );

  // ── public: price-beat quotation presign ────────────────────────────────
  router.post('/api/v1/enquiries/price-beat/quotation/presign', async (ctx) => {
    const contentType = String(ctx.body?.contentType ?? '');
    if (!QUOTATION_CONTENT_TYPES.includes(contentType)) {
      throw new HttpError(
        400,
        'Unsupported quotation file',
        'Upload a PDF, JPG, PNG, or WEBP quotation file.',
      );
    }
    const sizeBytes = Number(ctx.body?.sizeBytes);
    if (!Number.isFinite(sizeBytes) || !Number.isInteger(sizeBytes) || sizeBytes <= 0) {
      throw new HttpError(
        400,
        'Unsupported quotation file',
        'Upload a PDF, JPG, PNG, or WEBP quotation file.',
      );
    }
    if (sizeBytes > MAX_QUOTATION_BYTES) {
      throw new HttpError(
        400,
        'Quotation file too large',
        'Quotation uploads must be 15 MB or smaller.',
      );
    }
    return presignQuotation(ctx.app, ctx.baseUrl, ctx.body);
  });

  // ── public: recent price-beat challenges ────────────────────────────────
  router.get('/api/v1/enquiries/price-beat/recent', async (ctx) => {
    const { app, query } = ctx;
    const raw = queryString(query, 'limit');
    let limit = 10;
    if (raw !== undefined) {
      const n = Number(raw);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > 20) {
        const v = new Validator();
        v.add('limit', 'Number must be between 1 and 20');
        v.check();
      }
      limit = n;
    }
    const rows = app.db.all(
      `SELECT name, city, venue_name, created_at FROM enquiries
       WHERE source = 'PRICE_BEAT_CHALLENGE'
       ORDER BY created_at DESC LIMIT ?`,
      limit,
    );
    return {
      items: rows.map((row) => ({
        maskedName: maskEnquiryName(row.name),
        city: row.city ?? null,
        venueName: row.venue_name ?? null,
        createdAt: row.created_at,
      })),
    };
  });

  // ── public: submit price-beat challenge ─────────────────────────────────
  router.post(
    '/api/v1/enquiries/price-beat',
    async (ctx) => {
      const { app, body, ser } = ctx;
      const input = parseCreatePriceBeat(body);
      const { quotation } = input;
      if (quotation.sizeBytes > MAX_QUOTATION_BYTES) {
        throw new HttpError(
          400,
          'Quotation file too large',
          'Quotation uploads must be 15 MB or smaller.',
        );
      }
      const row = app.db.get('SELECT * FROM quotation_uploads WHERE id = ?', quotation.uploadId);
      if (!row || row.key !== quotation.key) {
        throw new HttpError(
          400,
          'Invalid quotation upload',
          'Please re-upload the quotation and submit again.',
        );
      }
      if (row.state !== 'READY') {
        throw new HttpError(
          400,
          'Quotation upload incomplete',
          'Please upload your quotation file before submitting the challenge.',
        );
      }
      const contentType = String(row.content_type);
      if (!QUOTATION_CONTENT_TYPES.includes(contentType)) {
        throw new HttpError(
          400,
          'Unsupported quotation file',
          'Upload a PDF, JPG, PNG, or WEBP quotation file.',
        );
      }
      if (Number(row.size_bytes) > MAX_QUOTATION_BYTES) {
        throw new HttpError(
          400,
          'Quotation file too large',
          'Quotation uploads must be 15 MB or smaller.',
        );
      }
      if (contentType !== quotation.contentType) {
        throw new HttpError(
          400,
          'Quotation file changed',
          'Please re-upload the quotation and submit again.',
        );
      }
      const context = {
        ...withMarketingConsentContext(input.context, input.marketingConsent),
        quotationUploadId: quotation.uploadId,
        quotationFileName: quotation.fileName ?? null,
        quotationContentType: quotation.contentType,
      };
      const created = insertEnquiry(
        app,
        { ...input, venueId: undefined, venueName: input.venueName },
        {
          source: 'PRICE_BEAT_CHALLENGE',
          context,
          attachments: [
            {
              kind: 'PRICE_BEAT_QUOTATION',
              s3Key: row.key,
              fileName: quotation.fileName ?? null,
              contentType: quotation.contentType,
              sizeBytes: Number(row.size_bytes),
            },
          ],
        },
      );
      captureSubscriberFromEnquiry(app, {
        source: 'PRICE_BEAT_CHALLENGE',
        name: input.name,
        mobile: input.mobile,
        email: input.email,
        city: input.city,
        marketingConsent: input.marketingConsent,
      });
      return ser.enquiry(created);
    },
    { status: 201 },
  );

  // ── admin: contacts for messaging ───────────────────────────────────────
  router.get(
    '/api/v1/admin/enquiries/contacts',
    async (ctx) => {
      const { app, query } = ctx;
      const raw = queryString(query, 'limit');
      let limit = 500;
      if (raw !== undefined) {
        const n = Number(raw);
        if (Number.isFinite(n) && Number.isInteger(n)) {
          limit = Math.min(500, Math.max(1, n));
        }
      }
      const rows = app.db.all(
        'SELECT mobile, name, email FROM enquiries ORDER BY created_at DESC LIMIT ?',
        limit * 3,
      );
      const seen = new Set();
      const out = [];
      for (const row of rows) {
        if (seen.has(row.mobile)) continue;
        seen.add(row.mobile);
        const item = { mobile: row.mobile };
        if (row.name !== null && row.name !== undefined) item.name = row.name;
        if (row.email !== null && row.email !== undefined) item.email = row.email;
        out.push(item);
        if (out.length >= limit) break;
      }
      return out;
    },
    requireAdmin,
  );

  // ── admin: list enquiries ───────────────────────────────────────────────
  router.get(
    '/api/v1/admin/enquiries',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const v = new Validator();
      let status;
      if (query.status !== undefined && query.status !== '') {
        status = v.enumValue('status', firstValue(query, 'status'), ENQUIRY_STATUSES);
      }
      let source;
      if (query.source !== undefined && query.source !== '') {
        source = v.enumValue('source', firstValue(query, 'source'), ENQUIRY_SOURCES);
      }
      let campaignOnly;
      if (query.campaignOnly !== undefined && query.campaignOnly !== '') {
        // Mirrors z.coerce.boolean(): any non-empty query string is truthy.
        campaignOnly = Boolean(firstValue(query, 'campaignOnly'));
      }
      let from;
      const fromRaw = queryString(query, 'from');
      if (fromRaw !== undefined) {
        if (!isValidIsoDate(fromRaw)) v.add('from', 'Date must be YYYY-MM-DD');
        else from = fromRaw;
      }
      let to;
      const toRaw = queryString(query, 'to');
      if (toRaw !== undefined) {
        if (!isValidIsoDate(toRaw)) v.add('to', 'Date must be YYYY-MM-DD');
        else to = toRaw;
      }
      let q;
      const qRaw = queryString(query, 'q');
      if (qRaw !== undefined) q = v.string('q', qRaw, { min: 1 });
      v.check();

      const { page, pageSize, offset } = parsePagination(query);
      const clauses = [];
      const params = [];
      if (status) {
        clauses.push('status = ?');
        params.push(status);
      }
      if (source) {
        clauses.push('source = ?');
        params.push(source);
      }
      if (campaignOnly) clauses.push('is_campaign_lead = 1');
      if (from) {
        clauses.push('created_at >= ?');
        params.push(`${from}T00:00:00.000Z`);
      }
      if (to) {
        clauses.push('created_at <= ?');
        params.push(`${to}T23:59:59.999Z`);
      }
      if (q) {
        const pattern = likePattern(q);
        clauses.push(
          `(lower(name) LIKE lower(?) ESCAPE '\\'
            OR lower(mobile) LIKE lower(?) ESCAPE '\\'
            OR lower(coalesce(email, '')) LIKE lower(?) ESCAPE '\\'
            OR lower(coalesce(venue_name, '')) LIKE lower(?) ESCAPE '\\'
            OR lower(coalesce(city, '')) LIKE lower(?) ESCAPE '\\'
            OR lower(coalesce(message, '')) LIKE lower(?) ESCAPE '\\')`,
        );
        params.push(pattern, pattern, pattern, pattern, pattern, pattern);
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = app.db.all(
        `SELECT * FROM enquiries ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      const total = Number(
        app.db.get(`SELECT COUNT(*) AS c FROM enquiries ${where}`, ...params)?.c ?? 0,
      );
      return paginated(rows.map(ser.enquiry), total, page, pageSize);
    },
    requireAdmin,
  );

  // ── admin: bulk transition ──────────────────────────────────────────────
  router.post(
    '/api/v1/admin/enquiries/bulk-transition',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      const v = new Validator();
      let ids = [];
      if (body?.ids === undefined || body?.ids === null) {
        v.add('ids', 'Required');
      } else if (!Array.isArray(body.ids)) {
        v.add('ids', 'Expected array');
      } else if (body.ids.length < 1) {
        v.add('ids', 'Array must contain at least 1 element(s)');
      } else if (body.ids.length > 100) {
        v.add('ids', 'Array must contain at most 100 element(s)');
      } else {
        body.ids.forEach((id, index) => {
          if (typeof id !== 'string' || !patterns.uuid.test(id)) {
            v.add(`ids.${index}`, 'Invalid id');
          } else {
            ids.push(id);
          }
        });
      }
      const to = v.enumValue('to', body?.to, TRANSITION_STATUSES);
      let adminNotes;
      if (body?.adminNotes !== undefined && body?.adminNotes !== null) {
        adminNotes = v.string('adminNotes', body.adminNotes, {
          required: false,
          trim: false,
          min: 0,
          max: 4000,
        });
      }
      v.check();

      const uniqueIds = [...new Set(ids)];
      const updatedIds = [];
      const skipped = [];
      const ts = nowIso();
      for (const id of uniqueIds) {
        const existing = app.db.get('SELECT id, status FROM enquiries WHERE id = ?', id);
        if (!existing) {
          skipped.push({ id, reason: 'Enquiry not found' });
          continue;
        }
        if (existing.status === to) {
          skipped.push({ id, reason: `Already ${to}` });
          continue;
        }
        if (adminNotes !== undefined) {
          app.db.run(
            'UPDATE enquiries SET status = ?, admin_notes = ?, last_action_by = ?, updated_at = ? WHERE id = ?',
            to,
            adminNotes,
            user.id,
            ts,
            id,
          );
        } else {
          app.db.run(
            'UPDATE enquiries SET status = ?, last_action_by = ?, updated_at = ? WHERE id = ?',
            to,
            user.id,
            ts,
            id,
          );
        }
        updatedIds.push(id);
      }
      makeSessionAudit(app, {
        action: 'enquiry.bulkTransition',
        actor: user,
        req,
        entityType: 'Enquiry',
        entityId: null,
        statusCode: 200,
      });
      return { updatedIds, skipped };
    },
    requireAdmin,
  );

  // ── admin: delete ───────────────────────────────────────────────────────
  router.delete(
    '/api/v1/admin/enquiries/:id',
    async (ctx) => {
      const { app, params, user, req } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const existing = app.db.get('SELECT id FROM enquiries WHERE id = ?', params.id);
      if (!existing) throw new HttpError(404, 'Enquiry not found', 'Enquiry not found');
      const attachments = app.db.all(
        'SELECT storage_key FROM enquiry_attachments WHERE enquiry_id = ?',
        params.id,
      );
      app.helpers.transaction(() => {
        app.db.run('DELETE FROM enquiry_suggestions WHERE enquiry_id = ?', params.id);
        app.db.run('DELETE FROM enquiry_attachments WHERE enquiry_id = ?', params.id);
        app.db.run('DELETE FROM enquiries WHERE id = ?', params.id);
      });
      for (const attachment of attachments) {
        if (!attachment.storage_key) continue;
        try {
          const target = safeUploadPath(app.config.uploadsDir, attachment.storage_key);
          if (fs.existsSync(target)) fs.unlinkSync(target);
        } catch {
          /* best effort */
        }
      }
      makeSessionAudit(app, {
        action: 'enquiry.delete',
        actor: user,
        req,
        entityType: 'Enquiry',
        entityId: params.id,
        statusCode: 204,
      });
      return undefined;
    },
    requireAdmin,
  );

  // ── admin: get one ──────────────────────────────────────────────────────
  router.get(
    '/api/v1/admin/enquiries/:id',
    async (ctx) => {
      const { app, params, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const row = app.db.get('SELECT * FROM enquiries WHERE id = ?', params.id);
      if (!row) throw new HttpError(404, 'Enquiry not found', 'Enquiry not found');
      return ser.enquiry(row);
    },
    requireAdmin,
  );

  // ── admin: attachment download ──────────────────────────────────────────
  router.get(
    '/api/v1/admin/enquiries/:id/attachments/:attachmentId/download',
    async (ctx) => {
      const { app, params } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.uuid('attachmentId', params.attachmentId);
      v.check();
      const attachment = app.db.get(
        'SELECT * FROM enquiry_attachments WHERE id = ? AND enquiry_id = ?',
        params.attachmentId,
        params.id,
      );
      if (!attachment) {
        throw new HttpError(404, 'Enquiry attachment not found', 'Enquiry attachment not found');
      }
      let target;
      try {
        target = safeUploadPath(app.config.uploadsDir, attachment.storage_key);
      } catch {
        throw new HttpError(404, 'Enquiry attachment not found', 'Enquiry attachment not found');
      }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        throw new HttpError(404, 'Enquiry attachment not found', 'Enquiry attachment not found');
      }
      return {
        __download: {
          body: fs.readFileSync(target),
          contentType: attachment.content_type || 'application/octet-stream',
          fileName: attachment.file_name || 'quotation',
        },
      };
    },
    requireAdmin,
  );

  // ── admin: transition ───────────────────────────────────────────────────
  router.post(
    '/api/v1/admin/enquiries/:id/transition',
    async (ctx) => {
      const { app, params, body, user, req, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      const to = v.enumValue('to', body?.to, TRANSITION_STATUSES);
      let adminNotes;
      if (body?.adminNotes !== undefined && body?.adminNotes !== null) {
        adminNotes = v.string('adminNotes', body.adminNotes, {
          required: false,
          trim: false,
          min: 0,
          max: 4000,
        });
      }
      v.check();
      const existing = app.db.get('SELECT * FROM enquiries WHERE id = ?', params.id);
      if (!existing) throw new HttpError(404, 'Enquiry not found', 'Enquiry not found');
      if (existing.status === to) {
        throw new HttpError(
          400,
          'Invalid enquiry transition',
          `Enquiry already has status ${to}.`,
        );
      }
      const ts = nowIso();
      if (adminNotes !== undefined) {
        app.db.run(
          'UPDATE enquiries SET status = ?, admin_notes = ?, last_action_by = ?, updated_at = ? WHERE id = ?',
          to,
          adminNotes,
          user.id,
          ts,
          params.id,
        );
      } else {
        app.db.run(
          'UPDATE enquiries SET status = ?, last_action_by = ?, updated_at = ? WHERE id = ?',
          to,
          user.id,
          ts,
          params.id,
        );
      }
      makeSessionAudit(app, {
        action: 'enquiry.transition',
        actor: user,
        req,
        entityType: 'Enquiry',
        entityId: params.id,
        statusCode: 200,
      });
      return ser.enquiry(app.db.get('SELECT * FROM enquiries WHERE id = ?', params.id));
    },
    requireAdmin,
  );

  // ── admin: suggestions list ─────────────────────────────────────────────
  router.get(
    '/api/v1/admin/enquiries/:id/suggestions',
    async (ctx) => {
      const { app, params, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const existing = app.db.get('SELECT id FROM enquiries WHERE id = ?', params.id);
      if (!existing) throw new HttpError(404, 'Enquiry not found', 'Enquiry not found');
      const rows = findSuggestions(app, params.id);
      return { items: rows.map(ser.enquirySuggestion) };
    },
    requireAdmin,
  );

  // ── admin: generate suggestions ─────────────────────────────────────────
  router.post(
    '/api/v1/admin/enquiries/:id/suggestions/generate',
    async (ctx) => {
      const { app, params, user, req, ser } = ctx;
      const v = new Validator();
      v.uuid('id', params.id);
      v.check();
      const enquiry = app.db.get('SELECT * FROM enquiries WHERE id = ?', params.id);
      if (!enquiry) throw new HttpError(404, 'Enquiry not found', 'Enquiry not found');

      const clauses = ["v.status = 'PUBLISHED'", "c.status = 'ACTIVE'", "lower(c.code) = 'in'"];
      const params2 = [];
      if (enquiry.city) {
        clauses.push("lower(coalesce(ci.name, '')) = lower(?)");
        params2.push(enquiry.city);
      }
      if (enquiry.event_type) {
        clauses.push(
          'EXISTS (SELECT 1 FROM json_each(v.event_types) je WHERE je.value = ?)',
        );
        params2.push(enquiry.event_type);
      }
      if (enquiry.guest_count !== null && enquiry.guest_count !== undefined) {
        clauses.push('v.capacity_min <= ? AND v.capacity_max >= ?');
        params2.push(enquiry.guest_count, enquiry.guest_count);
      }
      const candidates = app.db.all(
        `SELECT v.*, c.code AS country_code, ci.name AS city_name, l.name AS locality_name
         FROM venues v
         JOIN location_countries c ON c.id = v.location_country_id
         LEFT JOIN location_cities ci ON ci.id = v.location_city_id
         LEFT JOIN location_localities l ON l.id = v.location_locality_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY v.is_partner DESC,
                  CASE WHEN v.home_sort_order IS NULL THEN 1 ELSE 0 END ASC,
                  v.home_sort_order ASC,
                  coalesce(v.rating, -1) DESC
         LIMIT 36`,
        ...params2,
      );

      const ranked = candidates
        .map((venue) => ({ venue, ...scoreVenueForEnquiry(enquiry, venue) }))
        .filter((candidate) => candidate.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map((candidate, index) => ({
          venueId: candidate.venue.id,
          score: candidate.score,
          reasons: candidate.reasons,
          sortOrder: index,
        }));

      const ts = nowIso();
      app.helpers.transaction(() => {
        app.db.run('DELETE FROM enquiry_suggestions WHERE enquiry_id = ?', params.id);
        for (const item of ranked) {
          app.db.run(
            `INSERT INTO enquiry_suggestions (id, enquiry_id, venue_id, score, reasons, sort_order, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'SUGGESTED', ?, ?)`,
            newId(),
            params.id,
            item.venueId,
            item.score,
            JSON.stringify(item.reasons),
            item.sortOrder,
            ts,
            ts,
          );
        }
      });
      makeSessionAudit(app, {
        action: 'enquiry.suggestions.generate',
        actor: user,
        req,
        entityType: 'Enquiry',
        entityId: params.id,
        statusCode: 200,
      });
      const rows = findSuggestions(app, params.id);
      return { items: rows.map(ser.enquirySuggestion) };
    },
    requireAdmin,
  );
}

void parseDateTimeQuery;
void VENUE_SELECT;
void path;
