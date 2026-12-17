// Venues: public catalogue (list/detail/home/gallery/cities), admin CRUD,
// bulk actions and CSV bulk import.

import fs from 'node:fs';
import path from 'node:path';
import { problems, queryString, queryBool, queryList } from '../http.mjs';
import {
  Validator,
  nowIso,
  newId,
  isUuid,
  slugify,
  parsePagination,
  paginated,
  patterns,
} from '../validate.mjs';
import { VENUE_SELECT } from '../serializers.mjs';
import { parseCsvRecords } from '../csv.mjs';
import { makeSessionAudit } from '../auth.mjs';

const VENUE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const EVENT_TYPES = ['WEDDING', 'BIRTHDAY', 'CORPORATE', 'ENGAGEMENT', 'ANNIVERSARY', 'CONFERENCE', 'OTHER'];
const SPACE_KINDS = ['INDOOR', 'OUTDOOR', 'POOLSIDE', 'TERRACE', 'LAWN', 'OTHER'];
const PUBLIC_SORTS = ['recent', 'capacity_asc', 'capacity_desc', 'rating_desc', 'distance'];

const COUNTRY_CODE = /^[a-z]{2}$/;

const CITY_STATE_HINTS = {
  jaipur: 'Rajasthan',
  udaipur: 'Rajasthan',
  jodhpur: 'Rajasthan',
  mumbai: 'Maharashtra',
  pune: 'Maharashtra',
  'new delhi': 'Delhi',
  delhi: 'Delhi',
  gurugram: 'Delhi',
  bengaluru: 'Karnataka',
  bangalore: 'Karnataka',
  goa: 'Goa',
  ahmedabad: 'Gujarat',
  dubai: 'Dubai',
  'abu dhabi': 'Abu Dhabi',
  'new york': 'New York',
  'los angeles': 'California',
  london: 'England',
};

function venueRowById(db, id) {
  return db.get(`${VENUE_SELECT} WHERE v.id = ?`, id);
}

function venueRowBySlug(db, slug) {
  return db.get(`${VENUE_SELECT} WHERE v.slug = ?`, slug);
}

function parseRoomsNumber(rooms) {
  if (!rooms) return null;
  const match = /(\d+)/.exec(String(rooms));
  return match ? Number(match[1]) : null;
}

function roomCountMatches(rooms, options) {
  const count = parseRoomsNumber(rooms);
  if (count === null) return false;
  for (const option of options) {
    const value = String(option).toLowerCase();
    if (value.endsWith('-plus') || value.endsWith('+')) {
      const min = Number(value.replace(/[^0-9]/g, ''));
      if (Number.isFinite(min) && count >= min) return true;
      continue;
    }
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(value);
    if (range) {
      const min = Number(range[1]);
      const max = Number(range[2]);
      if (count >= min && count <= max) return true;
      continue;
    }
    const exact = Number(value.replace(/[^0-9]/g, ''));
    if (Number.isFinite(exact) && count === exact) return true;
  }
  return false;
}

const FOOD_KEYWORDS = {
  'pure-veg': ['pure veg'],
  'veg-non-veg': ['non-veg', 'non veg', 'veg & non'],
  jain: ['jain'],
  vegan: ['vegan'],
  halal: ['halal'],
};

const AREA_KEYWORDS = {
  banquet: ['banquet', 'ballroom', 'hall'],
  lawn: ['lawn', 'garden', 'outdoor'],
  poolside: ['pool'],
  terrace: ['terrace', 'rooftop', 'deck'],
  heritage: ['heritage', 'courtyard', 'haveli', 'palace'],
  cafe: ['cafe', 'restaurant'],
};

function normalizeFacilityValue(value) {
  return String(value).toLowerCase().replace(/[-_]/g, ' ').trim();
}

function hasFacility(facilities, wanted) {
  const target = normalizeFacilityValue(wanted);
  const aliases = [target];
  if (target === 'ac rooms') aliases.push('ac room', 'rooms');
  if (target === 'pool') aliases.push('swimming pool');
  if (target === 'wheelchair access') aliases.push('wheelchair');
  return facilities.some((facility) => {
    const text = String(facility).toLowerCase();
    return aliases.some((alias) => text.includes(alias));
  });
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined) return [];
  return [value];
}

function filterPublicVenues(rows, query) {
  const q = queryString(query, 'q');
  const city = queryString(query, 'city');
  const tag = queryString(query, 'tag');
  const eventType = queryString(query, 'eventType');
  const guestsMin = queryString(query, 'guestsMin');
  const guestsMax = queryString(query, 'guestsMax');
  const ratingMin = queryString(query, 'ratingMin');
  const localities = queryList(query, 'locality');
  const venueTypes = queryList(query, 'venueType');
  const roomCounts = queryList(query, 'roomCount');
  const parkings = queryList(query, 'parking');
  const foodPreferences = queryList(query, 'foodPreference');
  const venueAreas = queryList(query, 'venueArea');
  const facilities = queryList(query, 'facility');

  return rows.filter((row) => {
    const tags = asArray(row.tags);
    const eventTypes = asArray(row.event_types);
    const foodText = String(row.food_preference || '').toLowerCase();
    const parkingText = String(row.parking || '').toLowerCase();
    const areasText = asArray(row.venue_areas).join(' ').toLowerCase();
    const facilityList = asArray(row.facilities);
    if (city) {
      const lower = city.toLowerCase();
      if (String(row.city_name || '').toLowerCase() !== lower && String(row.city_slug || '').toLowerCase() !== lower) {
        return false;
      }
    }
    if (localities && !localities.some((item) => String(row.locality_name || '').toLowerCase() === item.toLowerCase())) {
      return false;
    }
    if (venueTypes && !venueTypes.some((item) => String(row.venue_type || '').toLowerCase() === item.toLowerCase())) {
      return false;
    }
    if (roomCounts && !roomCountMatches(row.rooms, roomCounts)) return false;
    if (tag) {
      const lower = tag.toLowerCase();
      if (!tags.some((item) => String(item).toLowerCase() === lower)) return false;
    }
    if (eventType && !eventTypes.map((item) => String(item).toUpperCase()).includes(eventType.toUpperCase())) return false;
    if (guestsMin !== undefined) {
      const min = Number(guestsMin);
      if (Number.isFinite(min) && Number(row.capacity_max) < min) return false;
    }
    if (guestsMax !== undefined) {
      const max = Number(guestsMax);
      if (Number.isFinite(max) && Number(row.capacity_min) > max) return false;
    }
    if (ratingMin !== undefined) {
      const min = Number(ratingMin);
      if (Number.isFinite(min) && (row.rating === null || Number(row.rating) < min)) return false;
    }
    if (parkings && parkings.length > 0) {
      const ok = parkings.some((option) => {
        const key = String(option).toLowerCase().split(/[-_\s]/)[0];
        return parkingText.includes(key) || parkingText.includes(String(option).toLowerCase());
      });
      if (!ok) return false;
    }
    if (foodPreferences && foodPreferences.length > 0) {
      const ok = foodPreferences.some((option) => {
        const keywords = FOOD_KEYWORDS[String(option).toLowerCase()] ?? [normalizeFacilityValue(option)];
        return keywords.some((keyword) => foodText.includes(keyword));
      });
      if (!ok) return false;
    }
    if (venueAreas && venueAreas.length > 0) {
      const ok = venueAreas.some((option) => {
        const keywords = AREA_KEYWORDS[String(option).toLowerCase()] ?? [String(option).toLowerCase()];
        return keywords.some((keyword) => areasText.includes(keyword));
      });
      if (!ok) return false;
    }
    if (facilities && facilities.length > 0) {
      const ok = facilities.some((option) => hasFacility(facilityList, option));
      if (!ok) return false;
    }
    if (q) {
      const needle = q.toLowerCase();
      const haystack = [
        row.name,
        row.city_name,
        row.locality_name,
        row.venue_type,
        row.summary,
        row.description,
        ...tags,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sortPublicVenues(rows, sort, nearLat, nearLng) {
  const sorted = [...rows];
  if (sort === 'capacity_asc') {
    sorted.sort((a, b) => Number(a.capacity_min) - Number(b.capacity_min));
  } else if (sort === 'capacity_desc') {
    sorted.sort((a, b) => Number(b.capacity_max) - Number(a.capacity_max));
  } else if (sort === 'rating_desc') {
    sorted.sort((a, b) => (Number(b.rating ?? -1) || -1) - (Number(a.rating ?? -1) || -1));
  } else if (sort === 'distance' && nearLat !== undefined && nearLng !== undefined) {
    const lat = Number(nearLat);
    const lng = Number(nearLng);
    sorted.sort((a, b) => {
      const da =
        a.latitude === null || a.latitude === undefined
          ? Infinity
          : distanceKm(lat, lng, Number(a.latitude), Number(a.longitude));
      const db =
        b.latitude === null || b.latitude === undefined
          ? Infinity
          : distanceKm(lat, lng, Number(b.latitude), Number(b.longitude));
      return da - db;
    });
  } else if (sort === 'distance') {
    sorted.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  } else {
    sorted.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }
  return sorted;
}

// ── venue payload validation (create + partial update) ──────────────────────
function validateVenuePayload(app, body, { partial = false, existing = null } = {}) {
  const v = new Validator();
  const src = body ?? {};
  const has = (key) => Object.prototype.hasOwnProperty.call(src, key);
  const required = !partial;
  const out = {};

  if (required || has('slug')) {
    const slug = v.string('slug', src.slug, {
      min: 3,
      max: 160,
      label: 'Slug',
      pattern: patterns.slug,
      patternMessage: 'Slug must be lowercase letters, digits, and hyphens.',
    });
    if (slug !== undefined) {
      const clash = app.db.get('SELECT id FROM venues WHERE slug = ? AND id <> ?', slug, existing?.id ?? '');
      if (clash) v.add('slug', 'A venue with this slug already exists.');
      else out.slug = slug;
    }
  }
  if (required || has('name')) {
    const name = v.string('name', src.name, { min: 2, max: 200, label: 'Venue name' });
    if (name !== undefined) out.name = name;
  }
  if (required || has('description')) {
    const description = v.string('description', src.description, { min: 10, max: 5000, label: 'Description' });
    if (description !== undefined) out.description = description;
  }
  if (has('summary')) {
    if (src.summary === null || src.summary === '') out.summary = null;
    else out.summary = v.optionalString('summary', src.summary, { max: 500, label: 'Summary' });
  }
  if (required || has('eventTypes')) {
    const eventTypes = v.array('eventTypes', src.eventTypes, { required: true, min: 1 });
    if (Array.isArray(eventTypes)) {
      const bad = eventTypes.find((item) => !EVENT_TYPES.includes(item));
      if (bad !== undefined) v.add('eventTypes', `Event types must be from: ${EVENT_TYPES.join(', ')}.`);
      else out.eventTypes = Array.from(new Set(eventTypes));
    }
  }
  for (const field of ['capacityMin', 'capacityMax']) {
    if (required || has(field)) {
      const value = v.int(field, src[field], { min: 1, max: 100000 });
      if (value !== undefined && value !== null) out[field] = value;
    }
  }
  const nextCapacityMin = out.capacityMin ?? existing?.capacity_min;
  const nextCapacityMax = out.capacityMax ?? existing?.capacity_max;
  if (
    nextCapacityMin !== undefined &&
    nextCapacityMax !== undefined &&
    nextCapacityMin !== null &&
    nextCapacityMax !== null &&
    !v.errors.capacityMin &&
    !v.errors.capacityMax &&
    Number(nextCapacityMax) < Number(nextCapacityMin)
  ) {
    v.add('capacityMax', 'Maximum capacity must be greater than or equal to minimum capacity.');
  }
  if (required || has('priceDisplay')) {
    const priceDisplay = v.string('priceDisplay', src.priceDisplay, { min: 1, max: 80, label: 'Price display' });
    if (priceDisplay !== undefined) out.priceDisplay = priceDisplay;
  }
  for (const field of ['locationCountryId', 'locationStateId', 'locationCityId']) {
    if (required || has(field)) {
      const id = v.uuid(field, src[field]);
      if (id !== undefined) {
        const table = {
          locationCountryId: 'location_countries',
          locationStateId: 'location_states',
          locationCityId: 'location_cities',
        }[field];
        if (id && !app.db.get(`SELECT id FROM ${table} WHERE id = ?`, id)) {
          v.add(field, `Select a valid ${field.replace('location', '').replace('Id', '').toLowerCase()}.`);
        } else if (id) out[field] = id;
      }
    }
  }
  if (has('locationLocalityId')) {
    if (src.locationLocalityId === null || src.locationLocalityId === '') out.locationLocalityId = null;
    else {
      const id = v.uuid('locationLocalityId', src.locationLocalityId);
      if (id) {
        const locality = app.db.get('SELECT * FROM location_localities WHERE id = ?', id);
        if (!locality) v.add('locationLocalityId', 'Select a valid locality.');
        else if (out.locationCityId && locality.city_id !== out.locationCityId) {
          v.add('locationLocalityId', 'Locality must belong to the selected city.');
        } else out.locationLocalityId = id;
      }
    }
  } else if (required) {
    out.locationLocalityId = null;
  }
  if (required || has('postalCode')) {
    const postalCode = v.string('postalCode', src.postalCode, { min: 3, max: 16, label: 'Postal code' });
    if (postalCode !== undefined) out.postalCode = postalCode;
  }
  for (const [field, max] of [
    ['venueType', 120],
    ['reviewLabel', 120],
    ['rooms', 120],
    ['parking', 160],
    ['foodPreference', 120],
  ]) {
    if (has(field)) {
      if (src[field] === null || src[field] === '') out[field] = null;
      else out[field] = v.optionalString(field, src[field], { max, label: field });
    } else if (required) {
      out[field] = null;
    }
  }
  if (has('rating')) {
    if (src.rating === null || src.rating === '') out.rating = null;
    else out.rating = v.number('rating', src.rating, { min: 0, max: 5, nullable: true });
  }
  const arrayFields = {
    venueAreas: 120,
    facilities: 120,
    tags: 80,
    badges: 80,
    galleryImageUrls: null,
    amenities: 80,
  };
  for (const [field, max] of Object.entries(arrayFields)) {
    if (has(field)) {
      const arr = v.array(field, src[field], { required: true });
      if (Array.isArray(arr)) {
        if (max && arr.some((item) => typeof item !== 'string' || item.length < 1 || item.length > max)) {
          v.add(field, `${field} items must be text up to ${max} characters.`);
        } else if (field === 'galleryImageUrls') {
          const bad = arr.find((item) => {
            try {
              const url = new URL(String(item));
              return !['http:', 'https:'].includes(url.protocol);
            } catch {
              return true;
            }
          });
          if (bad !== undefined) v.add(field, 'Gallery image URLs must be valid http(s) URLs.');
          else out.galleryImageUrls = arr;
        } else {
          out[field] = arr;
        }
      }
    } else if (required) {
      out[field] = [];
    }
  }
  if (has('coverImageUrl')) {
    if (src.coverImageUrl === null || src.coverImageUrl === '') out.coverImageUrl = null;
    else {
      const url = src.coverImageUrl;
      let ok = false;
      try {
        const parsed = new URL(String(url));
        ok = typeof url === 'string' && ['http:', 'https:'].includes(parsed.protocol);
      } catch {
        ok = false;
      }
      if (!ok) v.add('coverImageUrl', 'Cover image URL must be a valid http(s) URL.');
      else out.coverImageUrl = url;
    }
  }
  for (const field of ['isPartner', 'showOnHome']) {
    if (has(field) || required) {
      const raw = has(field) ? src[field] : false;
      const value = v.bool(field, raw, { required: true });
      if (typeof value === 'boolean') out[field] = value;
    }
  }
  if (has('homeSortOrder')) {
    if (src.homeSortOrder === null || src.homeSortOrder === '') out.homeSortOrder = null;
    else out.homeSortOrder = v.int('homeSortOrder', src.homeSortOrder, { min: 0, max: 1000, nullable: true });
  } else if (required) {
    out.homeSortOrder = null;
  }
  if (required || has('addressLine')) {
    const addressLine = v.string('addressLine', src.addressLine, { min: 5, max: 300, label: 'Address' });
    if (addressLine !== undefined) out.addressLine = addressLine;
  }
  if (has('latitude')) {
    if (src.latitude === null || src.latitude === '') out.latitude = null;
    else out.latitude = v.number('latitude', src.latitude, { min: -90, max: 90, nullable: true });
  } else if (required) {
    out.latitude = null;
  }
  if (has('longitude')) {
    if (src.longitude === null || src.longitude === '') out.longitude = null;
    else out.longitude = v.number('longitude', src.longitude, { min: -180, max: 180, nullable: true });
  } else if (required) {
    out.longitude = null;
  }
  if (has('policies')) {
    if (src.policies === null || src.policies === '') out.policies = null;
    else out.policies = v.optionalString('policies', src.policies, { max: 5000, label: 'Policies' });
  } else if (required) {
    out.policies = null;
  }
  if (has('status') || required) {
    const status = v.enumValue('status', has('status') ? src.status : 'DRAFT', VENUE_STATUSES, { label: 'Status' });
    if (status !== undefined) out.status = status;
  }

  let spaces;
  if (has('spaces')) {
    const list = v.array('spaces', src.spaces, { required: true });
    if (Array.isArray(list)) {
      spaces = [];
      list.forEach((space, index) => {
        if (!space || typeof space !== 'object') {
          v.add(`spaces.${index}`, 'Space must be an object.');
          return;
        }
        const name = typeof space.name === 'string' ? space.name.trim() : '';
        if (name.length < 1 || name.length > 160) v.add(`spaces.${index}.name`, 'Space name is required (max 160 chars).');
        if (!SPACE_KINDS.includes(space.kind)) v.add(`spaces.${index}.kind`, `Kind must be one of: ${SPACE_KINDS.join(', ')}.`);
        const readOptInt = (key, max = 100000) => {
          if (space[key] === undefined || space[key] === null || space[key] === '') return null;
          const n = Number(space[key]);
          if (!Number.isInteger(n) || n < 1 || n > max) {
            v.add(`spaces.${index}.${key}`, `${key} must be a positive whole number or null.`);
            return null;
          }
          return n;
        };
        const capacitySeating = readOptInt('capacitySeating');
        const capacityFloating = readOptInt('capacityFloating');
        const minCapacity = readOptInt('minCapacity');
        let description = null;
        if (space.description !== undefined && space.description !== null && space.description !== '') {
          if (typeof space.description !== 'string' || space.description.length > 500) {
            v.add(`spaces.${index}.description`, 'Description must be at most 500 characters.');
          } else description = space.description;
        }
        let sortOrder = index;
        if (space.sortOrder !== undefined && space.sortOrder !== null) {
          const n = Number(space.sortOrder);
          if (!Number.isInteger(n) || n < 0 || n > 1000) v.add(`spaces.${index}.sortOrder`, 'Sort order must be 0–1000.');
          else sortOrder = n;
        }
        if (space.isActive !== undefined && typeof space.isActive !== 'boolean') {
          v.add(`spaces.${index}.isActive`, 'isActive must be true or false.');
        }
        spaces.push({
          name,
          kind: space.kind,
          capacitySeating,
          capacityFloating,
          minCapacity,
          description,
          sortOrder,
          isActive: space.isActive === false ? false : true,
        });
      });
    }
  }
  v.check();
  return { data: out, spaces };
}

function replaceVenueSpaces(app, venueId, spaces) {
  app.db.run('DELETE FROM venue_spaces WHERE venue_id = ?', venueId);
  if (!Array.isArray(spaces)) return;
  spaces.forEach((space, index) => {
    app.db.run(
      `INSERT INTO venue_spaces (id, venue_id, name, kind, capacity_seating, capacity_floating, min_capacity, description, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      venueId,
      space.name,
      space.kind,
      space.capacitySeating ?? null,
      space.capacityFloating ?? null,
      space.minCapacity ?? null,
      space.description ?? null,
      space.sortOrder ?? index,
      space.isActive === false ? 0 : 1,
    );
  });
}

function insertVenue(app, data, spaces) {
  const venueId = newId();
  const ts = nowIso();
  app.db.run(
    `INSERT INTO venues (id, slug, name, description, summary, event_types, capacity_min, capacity_max, price_display,
       pricing_cta_label, location_country_id, location_state_id, location_city_id, location_locality_id, postal_code,
       venue_type, rating, review_label, rooms, parking, food_preference, venue_areas, facilities, tags, badges,
       is_partner, show_on_home, home_sort_order, cover_media_id, cover_image_url, gallery_image_urls, address_line,
       latitude, longitude, amenities, policies, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Get best price', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    venueId,
    data.slug,
    data.name,
    data.description,
    data.summary ?? null,
    JSON.stringify(data.eventTypes ?? []),
    data.capacityMin,
    data.capacityMax,
    data.priceDisplay,
    data.locationCountryId,
    data.locationStateId,
    data.locationCityId,
    data.locationLocalityId ?? null,
    data.postalCode,
    data.venueType ?? null,
    data.rating ?? null,
    data.reviewLabel ?? null,
    data.rooms ?? null,
    data.parking ?? null,
    data.foodPreference ?? null,
    JSON.stringify(data.venueAreas ?? []),
    JSON.stringify(data.facilities ?? []),
    JSON.stringify(data.tags ?? []),
    JSON.stringify(data.badges ?? []),
    data.isPartner ? 1 : 0,
    data.showOnHome ? 1 : 0,
    data.homeSortOrder ?? null,
    data.coverImageUrl ?? null,
    JSON.stringify(data.galleryImageUrls ?? []),
    data.addressLine,
    data.latitude ?? null,
    data.longitude ?? null,
    JSON.stringify(data.amenities ?? []),
    data.policies ?? null,
    data.status ?? 'DRAFT',
    ts,
    ts,
  );
  if (Array.isArray(spaces)) replaceVenueSpaces(app, venueId, spaces);
  return venueId;
}

// ── CSV import parsing ───────────────────────────────────────────────────────
function splitList(value) {
  const text = String(value ?? '').trim();
  if (!text) return [];
  const separator = text.includes('|') ? '|' : text.includes(';') ? ';' : ',';
  return Array.from(
    new Set(
      text
        .split(separator)
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => item.slice(0, 120)),
    ),
  );
}

function parseSeating(value) {
  const text = String(value ?? '');
  const numbers = (text.match(/\d[\d,]*/g) ?? [])
    .map((item) => Number(item.replace(/,/g, '')))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 100000);
  if (numbers.length === 0) return null;
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  return { min: Math.max(1, Math.min(min, 100000)), max: Math.max(1, Math.min(max, 100000)) };
}

function spaceKindForArea(area) {
  const lower = String(area).toLowerCase();
  if (lower.includes('pool')) return 'POOLSIDE';
  if (lower.includes('lawn') || lower.includes('garden') || lower.includes('outdoor')) return 'LAWN';
  if (lower.includes('terrace') || lower.includes('rooftop') || lower.includes('deck')) return 'TERRACE';
  if (lower.includes('indoor') || lower.includes('banquet') || lower.includes('hall') || lower.includes('ballroom')) return 'INDOOR';
  if (lower.includes('cafe') || lower.includes('restaurant')) return 'OTHER';
  return 'OTHER';
}

function parseImportCsv(csvContent) {
  const { headers, records } = parseCsvRecords(csvContent);
  const candidates = [];
  const skippedRows = [];
  const preparedSlugs = new Map();
  const skippedSlugs = new Map();
  const headerSet = new Set(headers);

  const cell = (data, ...names) => {
    for (const name of names) {
      if (headerSet.has(name) && data[name] !== undefined && data[name] !== '') return data[name];
    }
    return '';
  };

  for (const { rowNumber, data } of records) {
    const rawName = cell(data, 'venue_name', 'matched_name', 'input_hotel_name', 'name');
    const displayName = (rawName || `Row ${rowNumber}`).slice(0, 200);
    const scrapeStatus = cell(data, 'status').toLowerCase();
    const errorText = cell(data, 'error');
    const matchType = cell(data, 'match_type').toLowerCase();
    const matchedUrl = cell(data, 'matched_url', 'input_reference_url').toLowerCase();

    const skip = (reason, detail, duplicateOfRowNumber) => {
      const slugMaybe = rawName ? slugify(rawName, `row-${rowNumber}`) : null;
      if (slugMaybe) skippedSlugs.set(slugMaybe, rowNumber);
      const entry = { rowNumber, venueName: displayName, reason };
      if (detail) entry.detail = String(detail).slice(0, 500);
      if (duplicateOfRowNumber !== undefined) entry.duplicateOfRowNumber = duplicateOfRowNumber;
      skippedRows.push(entry);
    };

    if (
      ['failed', 'error', 'scrape_failed', 'scrape-failed', 'timeout'].includes(scrapeStatus) ||
      (errorText && !cell(data, 'venue_name', 'matched_name'))
    ) {
      skip('scrape-failed', errorText || `Scrape status: ${scrapeStatus || 'failed'}`);
      continue;
    }

    if (
      matchType === 'listing' ||
      matchType === 'listing-page' ||
      matchType === 'listing_page' ||
      (cell(data, 'venue_name') === '' &&
        cell(data, 'matched_name') !== '' &&
        (matchedUrl.endsWith('/') || matchedUrl.includes('/venues?') || matchedUrl.includes('/city/')))
    ) {
      skip('listing-page-row', 'The URL matched a listing page rather than a venue detail page.');
      continue;
    }

    const name = cell(data, 'venue_name', 'matched_name', 'input_hotel_name').trim();
    const city = cell(data, 'input_city', 'city').trim();
    const seating = parseSeating(cell(data, 'seating', 'capacity'));
    const missing = [];
    if (name.length < 2) missing.push('venue name');
    if (city.length < 2) missing.push('city');
    if (!seating) missing.push('seating capacity');
    if (missing.length > 0) {
      skip('missing-required-fields', `Missing required field(s): ${missing.join(', ')}.`);
      continue;
    }

    const slug = slugify(name, `venue-${rowNumber}`).slice(0, 160);
    if (preparedSlugs.has(slug)) {
      skip('duplicate-of-prepared-row', `Same venue slug as row ${preparedSlugs.get(slug)}.`, preparedSlugs.get(slug));
      continue;
    }
    if (skippedSlugs.has(slug)) {
      skip('duplicate-of-skipped-row', `Same venue slug as skipped row ${skippedSlugs.get(slug)}.`, skippedSlugs.get(slug));
      continue;
    }

    const address = cell(data, 'address').trim() || `${name}, ${city}`;
    const stateRaw = cell(data, 'state', 'input_state').trim();
    const state = stateRaw || CITY_STATE_HINTS[city.toLowerCase()] || 'India';
    const localityRaw = cell(data, 'locality', 'input_locality').trim();
    const locality = localityRaw ? localityRaw.slice(0, 160) : null;
    const venueType = cell(data, 'venue_type', 'type').trim() || null;
    const ratingRaw = Number(cell(data, 'rating'));
    const rating = cell(data, 'rating') !== '' && Number.isFinite(ratingRaw) && ratingRaw >= 0 && ratingRaw <= 5 ? ratingRaw : null;
    const reviewCount = cell(data, 'review_count');
    const reviewLabel =
      cell(data, 'review_label').trim() ||
      (reviewCount && Number(reviewCount) >= 50 ? 'Very good' : null);
    const rooms = cell(data, 'rooms').trim() || null;
    const parking = cell(data, 'parking').trim() || null;
    const amenities = splitList(cell(data, 'amenities')).slice(0, 40);
    const facilities = splitList(cell(data, 'facilities')).slice(0, 40);
    const venueAreas = splitList(cell(data, 'available_areas', 'venue_areas')).filter((item) => item.length <= 120);
    // price display is derived by the public API layer; CSV import does not persist it.
    const policiesRaw = cell(data, 'policies').trim();
    const policies = policiesRaw ? policiesRaw.slice(0, 5000) : null;
    const descriptionRaw = cell(data, 'description').trim();
    const description = (
      descriptionRaw ||
      `${name} is a ${venueType ? `${venueType.toLowerCase()} ` : ''}venue in ${city}${locality ? `, ${locality}` : ''}. Capacity ranges from ${seating.min} to ${seating.max} guests.${venueAreas.length ? ` Available areas include ${venueAreas.join(', ')}.` : ''}${facilities.length ? ` Facilities include ${facilities.join(', ')}.` : ''}`
    ).slice(0, 8000);
    const summaryRaw = cell(data, 'summary').trim();
    const summary = (summaryRaw || `${name} in ${city} for up to ${seating.max} guests.`).slice(0, 500);
    const badges = splitList(cell(data, 'badges')).slice(0, 10);
    const tags = splitList(cell(data, 'tags')).slice(0, 20);

    const spaces = [];
    for (const [index, area] of venueAreas.slice(0, 10).entries()) {
      spaces.push({
        name: area.slice(0, 160),
        kind: spaceKindForArea(area),
        capacitySeating: seating.max,
        capacityFloating: null,
        minCapacity: seating.min,
        description: null,
        sortOrder: index,
      });
    }
    if (spaces.length === 0) {
      spaces.push({
        name: 'Main venue',
        kind: 'INDOOR',
        capacitySeating: seating.max,
        capacityFloating: null,
        minCapacity: seating.min,
        description: null,
        sortOrder: 0,
      });
    }

    const publishedLike = ['published', 'live', 'active', 'ok', 'success', 'ready'].includes(scrapeStatus);
    preparedSlugs.set(slug, rowNumber);
    candidates.push({
      rowNumber,
      slug: slug.length >= 3 ? slug : `${slug}-venue`,
      name: name.slice(0, 200),
      city: city.slice(0, 80),
      state: state.slice(0, 120),
      locality,
      venueType: venueType ? venueType.slice(0, 120) : null,
      capacityMin: seating.min,
      capacityMax: seating.max,
      isPartner: false,
      badges,
      tags,
      summary,
      description,
      addressLine: address.slice(0, 300),
      rooms: rooms ? rooms.slice(0, 120) : null,
      parking: parking ? parking.slice(0, 160) : null,
      rating,
      reviewLabel: reviewLabel ? reviewLabel.slice(0, 120) : null,
      amenities,
      facilities,
      venueAreas,
      spaces,
      policies,
      status: publishedLike ? 'PUBLISHED' : 'DRAFT',
    });
  }
  return { candidates, skippedRows, totalRows: records.length };
}

function ensureLocation(app, countryId, stateName, cityName) {
  let state = app.db.get(
    'SELECT * FROM location_states WHERE country_id = ? AND lower(name) = lower(?)',
    countryId,
    stateName,
  );
  if (!state) {
    const stateId = newId();
    const ts = nowIso();
    const baseSlug = slugify(stateName, 'state');
    let slug = baseSlug;
    let counter = 1;
    while (app.db.get('SELECT id FROM location_states WHERE slug = ?', slug)) {
      counter += 1;
      slug = `${baseSlug}-${counter}`;
    }
    app.db.run(
      `INSERT INTO location_states (id, country_id, code, name, slug, status, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, 'ACTIVE', ?, ?)`,
      stateId,
      countryId,
      stateName,
      slug,
      ts,
      ts,
    );
    state = app.db.get('SELECT * FROM location_states WHERE id = ?', stateId);
  }
  let city = app.db.get(
    'SELECT * FROM location_cities WHERE state_id = ? AND lower(name) = lower(?)',
    state.id,
    cityName,
  );
  if (!city) {
    const cityId = newId();
    const ts = nowIso();
    const baseSlug = slugify(cityName, 'city');
    let slug = baseSlug;
    let counter = 1;
    while (app.db.get('SELECT id FROM location_cities WHERE slug = ?', slug)) {
      counter += 1;
      slug = `${baseSlug}-${counter}`;
    }
    app.db.run(
      `INSERT INTO location_cities (id, state_id, country_id, name, slug, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
      cityId,
      state.id,
      countryId,
      cityName,
      slug,
      ts,
      ts,
    );
    city = app.db.get('SELECT * FROM location_cities WHERE id = ?', cityId);
  }
  return { state, city };
}

/**
 * Permanently remove venues and their dependent rows. Enquiry history is kept
 * with the venue link cleared; venue-owned media files are deleted after the
 * database transaction commits.
 */
function deleteVenuesPermanently(app, ids) {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return { count: 0 };
  const mediaKeys = [];
  let deleted = 0;
  app.helpers.transaction(() => {
    for (const id of uniqueIds) {
      const existing = app.db.get('SELECT id FROM venues WHERE id = ?', id);
      if (!existing) continue;
      const mediaRows = app.db.all('SELECT storage_key FROM venue_media WHERE venue_id = ?', id);
      for (const row of mediaRows) {
        if (row.storage_key) mediaKeys.push(row.storage_key);
      }
      app.db.run('DELETE FROM venue_media WHERE venue_id = ?', id);
      app.db.run('DELETE FROM venue_spaces WHERE venue_id = ?', id);
      app.db.run('DELETE FROM enquiry_suggestions WHERE venue_id = ?', id);
      app.db.run('UPDATE enquiries SET venue_id = NULL WHERE venue_id = ?', id);
      app.db.run('DELETE FROM venues WHERE id = ?', id);
      deleted += 1;
    }
  });
  for (const key of mediaKeys) {
    if (!key || String(key).startsWith('seed/')) continue;
    try {
      const root = path.resolve(app.config.uploadsDir);
      const target = path.resolve(root, String(key));
      if (target.startsWith(root + path.sep) && fs.existsSync(target)) fs.unlinkSync(target);
    } catch {
      /* best effort */
    }
  }
  return { count: deleted };
}

export function registerVenueRoutes(router) {
  // ══ PUBLIC ═══════════════════════════════════════════════════════════════
  router.get('/api/v1/venues/home/gallery', async (ctx) => {
    const { app, query, ser } = ctx;
    const limitRaw = Number(queryString(query, 'limit') ?? 8);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 12) : 8;
    const countryCode = queryString(query, 'countryCode');
    if (countryCode && !COUNTRY_CODE.test(countryCode.toLowerCase())) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const params = [];
    let sql = `${VENUE_SELECT} WHERE v.status = 'PUBLISHED'`;
    if (countryCode) {
      sql += ' AND lower(c.code) = ?';
      params.push(countryCode.toLowerCase());
    }
    sql += ' ORDER BY v.show_on_home DESC, COALESCE(v.home_sort_order, 9999) ASC, v.rating DESC, v.created_at DESC';
    const rows = app.db.all(sql, ...params);
    const items = [];
    for (const row of rows) {
      if (items.length >= limit) break;
      let media = null;
      if (row.cover_media_id) {
        media = app.db.get(
          "SELECT * FROM venue_media WHERE id = ? AND state = 'READY' AND kind = 'IMAGE'",
          row.cover_media_id,
        );
      }
      if (!media) {
        media = app.db.get(
          "SELECT * FROM venue_media WHERE venue_id = ? AND state = 'READY' AND kind = 'IMAGE' ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC LIMIT 1",
          row.id,
        );
      }
      let imageUrl = media ? ser.urlFor(media.storage_key) : null;
      let imageWidth = media?.width && media.width > 0 ? media.width : null;
      let imageHeight = media?.height && media.height > 0 ? media.height : null;
      if (!imageUrl && row.cover_image_url) {
        imageUrl = row.cover_image_url;
        imageWidth = null;
        imageHeight = null;
      }
      if (!imageUrl) continue;
      items.push({
        id: row.id,
        countryCode: String(row.country_code || 'in').toLowerCase(),
        slug: row.slug,
        name: row.name,
        city: row.city_name ?? '',
        imageUrl,
        imageWidth,
        imageHeight,
      });
    }
    return { items };
  });

  router.get('/api/v1/venues/home', async (ctx) => {
    const { app, query, ser } = ctx;
    const pageSizeRaw = Number(queryString(query, 'pageSize') ?? 6);
    const pageSize = Number.isFinite(pageSizeRaw) ? Math.min(Math.max(Math.trunc(pageSizeRaw), 1), 12) : 6;
    const countryCode = queryString(query, 'countryCode');
    const city = queryString(query, 'city');
    if (countryCode && !COUNTRY_CODE.test(countryCode.toLowerCase())) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const params = [];
    let sql = `${VENUE_SELECT} WHERE v.status = 'PUBLISHED' AND v.show_on_home = 1`;
    if (countryCode) {
      sql += ' AND lower(c.code) = ?';
      params.push(countryCode.toLowerCase());
    }
    if (city) {
      sql += " AND (lower(ci.name) = lower(?) OR lower(ci.slug) = lower(?))";
      params.push(city, city);
    }
    sql += ' ORDER BY COALESCE(v.home_sort_order, 9999) ASC, v.created_at DESC';
    const rows = app.db.all(sql, ...params);
    const total = rows.length;
    const items = rows.slice(0, pageSize).map((row) => ser.venueSummaryCore(row));
    return paginated(items, total, 1, pageSize);
  });

  router.get('/api/v1/venues/cities', async (ctx) => {
    const { app, query } = ctx;
    const countryCode = queryString(query, 'countryCode');
    if (countryCode && !COUNTRY_CODE.test(countryCode.toLowerCase())) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const params = [];
    let sql = `SELECT DISTINCT ci.name AS name FROM venues v
               JOIN location_cities ci ON ci.id = v.location_city_id
               JOIN location_countries c ON c.id = v.location_country_id
               WHERE v.status = 'PUBLISHED'`;
    if (countryCode) {
      sql += ' AND lower(c.code) = ?';
      params.push(countryCode.toLowerCase());
    }
    sql += ' ORDER BY ci.name COLLATE NOCASE ASC';
    return { items: app.db.all(sql, ...params).map((row) => row.name) };
  });

  router.get('/api/v1/venues', async (ctx) => {
    const { app, query, ser } = ctx;
    const { page, pageSize } = parsePagination(query);
    const countryCode = queryString(query, 'countryCode');
    if (countryCode && !COUNTRY_CODE.test(countryCode.toLowerCase())) {
      throw problems.validation({ countryCode: ['Country code must be a lowercase ISO alpha-2 value.'] });
    }
    const sort = queryString(query, 'sort', 'recent');
    if (!PUBLIC_SORTS.includes(sort)) {
      throw problems.validation({ sort: [`Sort must be one of: ${PUBLIC_SORTS.join(', ')}.`] });
    }
    const params = [];
    let sql = `${VENUE_SELECT} WHERE v.status = 'PUBLISHED'`;
    if (countryCode) {
      sql += ' AND lower(c.code) = ?';
      params.push(countryCode.toLowerCase());
    }
    sql += ' ORDER BY v.created_at DESC';
    const rows = app.db.all(sql, ...params).map((row) => {
      const cityRow = app.db.get('SELECT slug FROM location_cities WHERE id = ?', row.location_city_id);
      return { ...row, city_slug: cityRow?.slug ?? '' };
    });
    const filtered = filterPublicVenues(rows, query);
    const nearLat = queryString(query, 'nearLat');
    const nearLng = queryString(query, 'nearLng');
    const sorted = sortPublicVenues(filtered, sort, nearLat, nearLng);
    const total = sorted.length;
    const offset = (page - 1) * pageSize;
    const items = sorted.slice(offset, offset + pageSize).map((row) => ser.venueSummaryCore(row));
    return paginated(items, total, page, pageSize);
  });

  router.get('/api/v1/venues/:slug', async (ctx) => {
    const { app, params, query, ser } = ctx;
    const row = venueRowBySlug(app.db, params.slug);
    if (!row || row.status !== 'PUBLISHED') throw problems.notFound('Venue not found.');
    const countryCode = queryString(query, 'countryCode');
    if (countryCode && String(row.country_code || '').toLowerCase() !== countryCode.toLowerCase()) {
      throw problems.notFound('Venue not found.');
    }
    return ser.venueDetailCore(row);
  });

  // ══ ADMIN ════════════════════════════════════════════════════════════════
  router.get(
    '/api/v1/admin/venues',
    async (ctx) => {
      const { app, query, ser } = ctx;
      const { page, pageSize, offset } = parsePagination(query);
      const where = [];
      const params = [];
      const q = queryString(query, 'q');
      const status = queryString(query, 'status');
      const city = queryString(query, 'city');
      const isPartner = queryBool(query, 'isPartner');
      const showOnHome = queryBool(query, 'showOnHome');
      const sort = queryString(query, 'sort', 'recent');
      if (!['recent', 'name_asc', 'name_desc'].includes(sort)) {
        throw problems.validation({ sort: ['Sort must be one of: recent, name_asc, name_desc.'] });
      }
      if (status !== undefined) {
        if (!VENUE_STATUSES.includes(status)) {
          throw problems.validation({ status: [`Status must be one of: ${VENUE_STATUSES.join(', ')}.`] });
        }
        where.push('v.status = ?');
        params.push(status);
      }
      if (city) {
        where.push('(lower(ci.name) = lower(?) OR lower(ci.slug) = lower(?))');
        params.push(city, city);
      }
      if (isPartner !== undefined) {
        where.push('v.is_partner = ?');
        params.push(isPartner ? 1 : 0);
      }
      if (showOnHome !== undefined) {
        where.push('v.show_on_home = ?');
        params.push(showOnHome ? 1 : 0);
      }
      if (q) {
        const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
        where.push('(v.name LIKE ? OR v.slug LIKE ? OR v.address_line LIKE ? OR ci.name LIKE ? OR v.venue_type LIKE ?)');
        params.push(like, like, like, like, like);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const total = Number(
        app.db.get(
          `SELECT COUNT(*) AS c FROM venues v
           LEFT JOIN location_cities ci ON ci.id = v.location_city_id ${whereSql}`,
          ...params,
        )?.c ?? 0,
      );
      const orderSql =
        sort === 'name_asc'
          ? 'ORDER BY v.name COLLATE NOCASE ASC'
          : sort === 'name_desc'
            ? 'ORDER BY v.name COLLATE NOCASE DESC'
            : 'ORDER BY v.updated_at DESC, v.created_at DESC';
      const rows = app.db.all(
        `${VENUE_SELECT} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
        ...params,
        pageSize,
        offset,
      );
      return paginated(rows.map((row) => ser.adminVenueSummary(row)), total, page, pageSize);
    },
    { auth: true },
  );

  router.get(
    '/api/v1/admin/venues/:id',
    async (ctx) => {
      if (!isUuid(ctx.params.id)) throw problems.badRequest('Invalid venue id.');
      const row = venueRowById(ctx.app.db, ctx.params.id);
      if (!row) throw problems.notFound('Venue not found.');
      return ctx.ser.adminVenueDetail(row);
    },
    { auth: true },
  );

  router.delete(
    '/api/v1/admin/venues/:id',
    async (ctx) => {
      const { app, params, user, req } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid venue id.');
      const existing = app.db.get('SELECT id, name FROM venues WHERE id = ?', params.id);
      if (!existing) throw problems.notFound('Venue not found.');
      const result = deleteVenuesPermanently(app, [existing.id]);
      makeSessionAudit(app, {
        action: 'venue.delete',
        actor: user,
        req,
        entityType: 'venue',
        entityId: existing.id,
        statusCode: 204,
      });
      void result;
      return undefined;
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/venues',
    async (ctx) => {
      const { app, body, ser, user, req } = ctx;
      const { data, spaces } = validateVenuePayload(app, body, { partial: false });
      let venueId;
      ctx.helpers.transaction(() => {
        venueId = insertVenue(app, data, spaces);
      });
      makeSessionAudit(app, {
        action: 'venue.create',
        actor: user,
        req,
        entityType: 'venue',
        entityId: venueId,
        statusCode: 201,
      });
      return ser.adminVenueDetail(venueRowById(app.db, venueId));
    },
    { auth: true },
  );

  router.patch(
    '/api/v1/admin/venues/:id',
    async (ctx) => {
      const { app, params, body, ser, user, req } = ctx;
      if (!isUuid(params.id)) throw problems.badRequest('Invalid venue id.');
      const existing = venueRowById(app.db, params.id);
      if (!existing) throw problems.notFound('Venue not found.');
      const { data, spaces } = validateVenuePayload(app, body, { partial: true, existing });
      const columns = {
        slug: 'slug',
        name: 'name',
        description: 'description',
        summary: 'summary',
        eventTypes: 'event_types',
        capacityMin: 'capacity_min',
        capacityMax: 'capacity_max',
        priceDisplay: 'price_display',
        locationCountryId: 'location_country_id',
        locationStateId: 'location_state_id',
        locationCityId: 'location_city_id',
        locationLocalityId: 'location_locality_id',
        postalCode: 'postal_code',
        venueType: 'venue_type',
        rating: 'rating',
        reviewLabel: 'review_label',
        rooms: 'rooms',
        parking: 'parking',
        foodPreference: 'food_preference',
        venueAreas: 'venue_areas',
        facilities: 'facilities',
        tags: 'tags',
        badges: 'badges',
        isPartner: 'is_partner',
        showOnHome: 'show_on_home',
        homeSortOrder: 'home_sort_order',
        coverImageUrl: 'cover_image_url',
        galleryImageUrls: 'gallery_image_urls',
        addressLine: 'address_line',
        latitude: 'latitude',
        longitude: 'longitude',
        amenities: 'amenities',
        policies: 'policies',
        status: 'status',
      };
      const jsonFields = new Set([
        'eventTypes',
        'venueAreas',
        'facilities',
        'tags',
        'badges',
        'galleryImageUrls',
        'amenities',
      ]);
      const sets = [];
      const values = [];
      for (const [field, column] of Object.entries(columns)) {
        if (!Object.prototype.hasOwnProperty.call(data, field)) continue;
        let value = data[field];
        if (typeof value === 'boolean') value = value ? 1 : 0;
        if (jsonFields.has(field)) value = JSON.stringify(value ?? []);
        sets.push(`${column} = ?`);
        values.push(value);
      }
      sets.push('updated_at = ?');
      values.push(nowIso(), existing.id);
      ctx.helpers.transaction(() => {
        app.db.run(`UPDATE venues SET ${sets.join(', ')} WHERE id = ?`, ...values);
        if (spaces !== undefined) replaceVenueSpaces(app, existing.id, spaces);
      });
      makeSessionAudit(app, {
        action: 'venue.update',
        actor: user,
        req,
        entityType: 'venue',
        entityId: existing.id,
        statusCode: 200,
      });
      return ser.adminVenueDetail(venueRowById(app.db, existing.id));
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/venues/bulk-action',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      const v = new Validator();
      const ids = v.array('ids', body?.ids, { required: true, min: 1, max: 200 });
      const actions = [
        'publish',
        'move_to_draft',
        'archive',
        'mark_partner',
        'remove_partner',
        'feature_on_home',
        'remove_from_home',
        'delete',
      ];
      const action = v.enumValue('action', body?.action, actions, { label: 'Action' });
      if (Array.isArray(ids)) {
        const bad = ids.find((id) => !isUuid(id));
        if (bad !== undefined) v.add('ids', 'Every id must be a valid UUID.');
      }
      v.check();
      const uniqueIds = Array.from(new Set(ids));
      const ts = nowIso();
      let updatedCount = 0;
      if (action === 'delete') {
        const result = deleteVenuesPermanently(app, uniqueIds);
        updatedCount = result.count;
        makeSessionAudit(app, {
          action: 'venue.delete',
          actor: user,
          req,
          entityType: 'venue',
          entityId: uniqueIds.length === 1 ? uniqueIds[0] : null,
          statusCode: 200,
        });
        return { action, updatedCount };
      }
      ctx.helpers.transaction(() => {
        if (action === 'feature_on_home') {
          const max = app.db.get('SELECT COALESCE(MAX(home_sort_order), 0) AS m FROM venues WHERE show_on_home = 1');
          let nextOrder = Number(max?.m ?? 0);
          for (const id of uniqueIds) {
            const existing = app.db.get('SELECT id, home_sort_order, show_on_home FROM venues WHERE id = ?', id);
            if (!existing) continue;
            let sortOrder = existing.home_sort_order;
            if (!existing.show_on_home || sortOrder === null || sortOrder === undefined) {
              nextOrder += 1;
              sortOrder = nextOrder;
            }
            app.db.run(
              'UPDATE venues SET show_on_home = 1, home_sort_order = ?, updated_at = ? WHERE id = ?',
              sortOrder,
              ts,
              id,
            );
            updatedCount += 1;
          }
        } else {
          const mutation = {
            publish: 'status = \'PUBLISHED\'',
            move_to_draft: 'status = \'DRAFT\'',
            archive: 'status = \'ARCHIVED\'',
            mark_partner: 'is_partner = 1',
            remove_partner: 'is_partner = 0',
            remove_from_home: 'show_on_home = 0, home_sort_order = NULL',
          }[action];
          for (const id of uniqueIds) {
            const existing = app.db.get('SELECT id FROM venues WHERE id = ?', id);
            if (!existing) continue;
            app.db.run(`UPDATE venues SET ${mutation}, updated_at = ? WHERE id = ?`, ts, id);
            updatedCount += 1;
          }
        }
      });
      const auditAction = {
        publish: 'venue.publish',
        move_to_draft: 'venue.update',
        archive: 'venue.archive',
        mark_partner: 'venue.update',
        remove_partner: 'venue.update',
        feature_on_home: 'venue.update',
        remove_from_home: 'venue.update',
      }[action];
      makeSessionAudit(app, {
        action: auditAction,
        actor: user,
        req,
        entityType: 'venue',
        entityId: uniqueIds.length === 1 ? uniqueIds[0] : null,
        statusCode: 200,
      });
      return { action, updatedCount };
    },
    { auth: true },
  );

  // ── CSV bulk import ─────────────────────────────────────────────────────
  function parsePreviewRequest(body) {
    const v = new Validator();
    const csvFileName = v.string('csvFileName', body?.csvFileName, { min: 1, max: 255, label: 'CSV file name' });
    const csvContent = v.string('csvContent', body?.csvContent, { min: 1, max: 5_000_000, label: 'CSV content', trim: false });
    v.check();
    return { csvFileName, csvContent };
  }

  router.post(
    '/api/v1/admin/venues/import/preview',
    async (ctx) => {
      const { csvFileName, csvContent } = parsePreviewRequest(ctx.body);
      const { candidates, skippedRows, totalRows } = parseImportCsv(csvContent);
      return {
        csvFileName,
        totalRows,
        preparedCount: candidates.length,
        skippedCount: skippedRows.length,
        imageImportEnabled: false,
        candidates,
        skippedRows,
      };
    },
    { auth: true },
  );

  router.post(
    '/api/v1/admin/venues/import/commit',
    async (ctx) => {
      const { app, body, user, req } = ctx;
      const { csvFileName, csvContent } = parsePreviewRequest(body);
      const v = new Validator();
      const selected = v.array('selectedRowNumbers', body?.selectedRowNumbers, { required: true, min: 1 });
      let publish = false;
      if (body?.publish !== undefined) {
        const checked = v.bool('publish', body.publish);
        if (typeof checked === 'boolean') publish = checked;
      }
      if (Array.isArray(selected)) {
        const bad = selected.find((n) => !Number.isInteger(n) || n < 2);
        if (bad !== undefined) v.add('selectedRowNumbers', 'Row numbers must be whole numbers starting at 2.');
      }
      v.check();
      const selectedSet = new Set(selected);
      const { candidates, skippedRows } = parseImportCsv(csvContent);
      const country =
        app.db.get("SELECT * FROM location_countries WHERE lower(code) = 'in'") ??
        app.db.get('SELECT * FROM location_countries ORDER BY created_at ASC LIMIT 1');
      let createdCount = 0;
      let updatedCount = 0;

      ctx.helpers.transaction(() => {
        for (const candidate of candidates) {
          if (!selectedSet.has(candidate.rowNumber)) continue;
          if (!country) {
            throw problems.badRequest('No countries exist. Create a country before importing venues.');
          }
          const { state, city } = ensureLocation(app, country.id, candidate.state, candidate.city);
          const locality = candidate.locality
            ? app.db.get(
                'SELECT * FROM location_localities WHERE city_id = ? AND lower(name) = lower(?)',
                city.id,
                candidate.locality,
              )
            : null;
          const status = publish ? 'PUBLISHED' : 'DRAFT';
          const existing = app.db.get('SELECT * FROM venues WHERE slug = ?', candidate.slug);
          const ts = nowIso();
          if (existing) {
            app.db.run(
              `UPDATE venues SET name = ?, description = ?, summary = ?, capacity_min = ?, capacity_max = ?, price_display = ?,
                 location_country_id = ?, location_state_id = ?, location_city_id = ?, location_locality_id = ?, postal_code = ?,
                 venue_type = ?, rating = ?, review_label = ?, rooms = ?, parking = ?, venue_areas = ?, facilities = ?, tags = ?,
                 badges = ?, address_line = ?, amenities = ?, policies = ?, status = ?, updated_at = ?
               WHERE id = ?`,
              candidate.name,
              candidate.description,
              candidate.summary,
              candidate.capacityMin,
              candidate.capacityMax,
              existing.price_display || 'Price on request',
              country.id,
              state.id,
              city.id,
              locality?.id ?? existing.location_locality_id ?? null,
              existing.postal_code || locality?.postal_code || '000000',
              candidate.venueType ?? existing.venue_type ?? null,
              candidate.rating ?? existing.rating ?? null,
              candidate.reviewLabel ?? existing.review_label ?? null,
              candidate.rooms ?? existing.rooms ?? null,
              candidate.parking ?? existing.parking ?? null,
              JSON.stringify(candidate.venueAreas),
              JSON.stringify(candidate.facilities),
              JSON.stringify(candidate.tags),
              JSON.stringify(candidate.badges),
              candidate.addressLine,
              JSON.stringify(candidate.amenities),
              candidate.policies ?? null,
              status,
              ts,
              existing.id,
            );
            replaceVenueSpaces(app, existing.id, candidate.spaces);
            updatedCount += 1;
          } else {
            insertVenue(
              app,
              {
                slug: candidate.slug,
                name: candidate.name,
                description: candidate.description,
                summary: candidate.summary,
                eventTypes: ['WEDDING', 'CORPORATE', 'OTHER'],
                capacityMin: candidate.capacityMin,
                capacityMax: candidate.capacityMax,
                priceDisplay: 'Price on request',
                locationCountryId: country.id,
                locationStateId: state.id,
                locationCityId: city.id,
                locationLocalityId: locality?.id ?? null,
                postalCode: locality?.postal_code || '000000',
                venueType: candidate.venueType,
                rating: candidate.rating,
                reviewLabel: candidate.reviewLabel,
                rooms: candidate.rooms,
                parking: candidate.parking,
                foodPreference: null,
                venueAreas: candidate.venueAreas,
                facilities: candidate.facilities,
                tags: candidate.tags,
                badges: candidate.badges,
                isPartner: candidate.isPartner,
                showOnHome: false,
                homeSortOrder: null,
                coverImageUrl: null,
                galleryImageUrls: [],
                addressLine: candidate.addressLine,
                latitude: null,
                longitude: null,
                amenities: candidate.amenities,
                policies: candidate.policies,
                status,
              },
              candidate.spaces,
            );
            createdCount += 1;
          }
        }
      });
      makeSessionAudit(app, {
        action: 'venue.import',
        actor: user,
        req,
        entityType: 'venue',
        entityId: null,
        statusCode: 200,
      });
      return {
        csvFileName,
        importedCount: createdCount + updatedCount,
        createdCount,
        updatedCount,
        skippedCount: skippedRows.length,
        imageImportEnabled: false,
      };
    },
    { auth: true },
  );
}

void queryList;
