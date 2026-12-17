// Request validation primitives. Mirrors the constraints declared in @vomp/types
// so the admin UI receives the same field-keyed `errors` payloads as before.

import crypto from 'node:crypto';
import { problems } from './http.mjs';

export const patterns = {
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  mobile: /^\+91[6-9]\d{9}$/,
  isoDate: /^\d{4}-\d{2}-\d{2}$/,
  isoDateTime: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  locale: /^[a-z]{2}(?:-[A-Z]{2})?$/,
  filterValue: /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
  i18nKey: /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/,
  phrase: /^[A-Za-z][A-Za-z0-9_]*$/,
  templateKey: /^[A-Z0-9_]+$/,
  gtmContainerId: /^GTM-[A-Z0-9]{4,}$/,
  ga4MeasurementId: /^G-[A-Z0-9]{6,}$/,
  metaPixelId: /^\d{8,20}$/,
};

export function isUuid(value) {
  return typeof value === 'string' && patterns.uuid.test(value);
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !patterns.isoDate.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
  );
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function slugify(text, fallback = 'item') {
  const slug = String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return slug || fallback;
}

export function newId() {
  return crypto.randomUUID();
}

export function nowIso() {
  return new Date().toISOString();
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export class Validator {
  constructor() {
    this.errors = {};
  }

  add(field, message) {
    if (!this.errors[field]) this.errors[field] = [];
    if (!this.errors[field].includes(message)) this.errors[field].push(message);
    return undefined;
  }

  get hasErrors() {
    return Object.keys(this.errors).length > 0;
  }

  check(detail = 'Please fix the highlighted fields.') {
    if (this.hasErrors) throw problems.validation(this.errors, detail);
  }

  // ── strings ───────────────────────────────────────────────────────────────
  string(field, value, opts = {}) {
    const {
      required = true,
      min = 1,
      max = Infinity,
      trim = true,
      pattern,
      patternMessage,
      label = field,
    } = opts;
    if (value === undefined || value === null) {
      if (required) return this.add(field, `${label} is required.`);
      return undefined;
    }
    if (typeof value !== 'string') return this.add(field, `${label} must be text.`);
    const text = trim ? value.trim() : value;
    if (required && text.length === 0) return this.add(field, `${label} is required.`);
    if (!required && text.length === 0) return undefined;
    if (text.length < min) return this.add(field, `${label} must be at least ${min} characters.`);
    if (text.length > max) return this.add(field, `${label} must be at most ${max} characters.`);
    if (pattern && !pattern.test(text)) {
      return this.add(field, patternMessage || `${label} has an invalid format.`);
    }
    return text;
  }

  optionalString(field, value, opts = {}) {
    return this.string(field, value, { ...opts, required: false });
  }

  nullableString(field, value, opts = {}) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const result = this.string(field, value, { ...opts, required: false });
    return result === undefined && !this.errors[field] ? null : result;
  }

  email(field, value, opts = {}) {
    const { required = false, normalize = true } = opts;
    if (value === undefined || value === null) {
      if (required) return this.add(field, 'Email is required.');
      return undefined;
    }
    if (typeof value !== 'string') return this.add(field, 'Enter a valid email address.');
    let text = value.trim();
    if (text === '') {
      if (required) return this.add(field, 'Email is required.');
      return undefined;
    }
    if (normalize) text = text.toLowerCase();
    if (text.length > 254 || !patterns.email.test(text)) {
      return this.add(field, 'Enter a valid email address.');
    }
    return text;
  }

  uuid(field, value, opts = {}) {
    const { required = true, nullable = false } = opts;
    if (value === undefined || value === null || value === '') {
      if (nullable) return null;
      if (required) return this.add(field, `${field} must be a valid UUID.`);
      return undefined;
    }
    if (typeof value !== 'string' || !patterns.uuid.test(value)) {
      return this.add(field, `${field} must be a valid UUID.`);
    }
    return value;
  }

  enumValue(field, value, allowed, opts = {}) {
    const { required = true, label = field } = opts;
    if (value === undefined || value === null || value === '') {
      if (required) return this.add(field, `${label} is required.`);
      return undefined;
    }
    if (!allowed.includes(value)) {
      return this.add(field, `${label} must be one of: ${allowed.join(', ')}.`);
    }
    return value;
  }

  bool(field, value, opts = {}) {
    const { required = true, defaultValue } = opts;
    if (value === undefined || value === null) {
      if (required) return this.add(field, `${field} must be true or false.`);
      return defaultValue;
    }
    if (typeof value !== 'boolean') return this.add(field, `${field} must be true or false.`);
    return value;
  }

  int(field, value, opts = {}) {
    const { required = true, min = -Infinity, max = Infinity, nullable = false, defaultValue } = opts;
    if (value === undefined || value === null || value === '') {
      if (nullable) return null;
      if (!required) return defaultValue;
      return this.add(field, `${field} is required.`);
    }
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n) || !Number.isInteger(n)) return this.add(field, `${field} must be a whole number.`);
    if (n < min) return this.add(field, `${field} must be at least ${min}.`);
    if (n > max) return this.add(field, `${field} must be at most ${max}.`);
    return n;
  }

  number(field, value, opts = {}) {
    const { required = true, min = -Infinity, max = Infinity, nullable = false, defaultValue } = opts;
    if (value === undefined || value === null || value === '') {
      if (nullable) return null;
      if (!required) return defaultValue;
      return this.add(field, `${field} is required.`);
    }
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return this.add(field, `${field} must be a number.`);
    if (n < min) return this.add(field, `${field} must be at least ${min}.`);
    if (n > max) return this.add(field, `${field} must be at most ${max}.`);
    return n;
  }

  array(field, value, opts = {}) {
    const { required = false, min = 0, max = Infinity, defaultValue = [] } = opts;
    if (value === undefined || value === null) {
      if (required) return this.add(field, `${field} is required.`);
      return defaultValue;
    }
    if (!Array.isArray(value)) return this.add(field, `${field} must be an array.`);
    if (value.length < min) return this.add(field, `${field} must contain at least ${min} item(s).`);
    if (value.length > max) return this.add(field, `${field} must contain at most ${max} item(s).`);
    return value;
  }

  raw(field, message) {
    return this.add(field, message);
  }
}

export const PAGINATION = { defaultPageSize: 20, maxPageSize: 100 };

export function parsePagination(query, defaults = {}) {
  const rawPage = Number(query.page);
  const rawSize = Number(query.pageSize);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  let pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.floor(rawSize)
      : (defaults.defaultPageSize ?? PAGINATION.defaultPageSize);
  pageSize = Math.min(pageSize, defaults.maxPageSize ?? PAGINATION.maxPageSize);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function paginated(items, total, page, pageSize) {
  return { items, page, pageSize, total };
}

/** Read a scalar from a URLSearchParams bag where repeated keys arrive as arrays. */
export function firstValue(query, key) {
  const value = query[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

export function likePattern(text) {
  return `%${String(text).replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}
