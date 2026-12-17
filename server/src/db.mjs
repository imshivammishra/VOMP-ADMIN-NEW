// SQLite persistence layer built on Node's built-in `node:sqlite` (no native deps).

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  mobile TEXT NOT NULL,
  email TEXT UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'USER',
  password_hash TEXT,
  comm_email INTEGER NOT NULL DEFAULT 1,
  comm_sms INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS venue_filters (
  id TEXT PRIMARY KEY,
  group_name TEXT NOT NULL,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  icon TEXT,
  parent_label TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS venue_filter_controls (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  kind TEXT NOT NULL,
  source_group TEXT,
  source_value TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS location_countries (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  flag_media_id TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS location_states (
  id TEXT PRIMARY KEY,
  country_id TEXT NOT NULL,
  code TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS location_cities (
  id TEXT PRIMARY KEY,
  state_id TEXT NOT NULL,
  country_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS location_localities (
  id TEXT PRIMARY KEY,
  country_id TEXT NOT NULL,
  state_id TEXT NOT NULL,
  city_id TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  postal_code TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS frontend_modal_cities (
  id TEXT PRIMARY KEY,
  country_id TEXT NOT NULL,
  city_id TEXT NOT NULL,
  icon_media_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS footer_popular_cities (
  id TEXT PRIMARY KEY,
  city_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS contact_offices (
  id TEXT PRIMARY KEY,
  country_code TEXT,
  title TEXT NOT NULL,
  office_type_label TEXT,
  description TEXT,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT NOT NULL,
  state TEXT,
  postal_code TEXT,
  country TEXT NOT NULL,
  phone TEXT,
  map_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaign_links (
  id TEXT PRIMARY KEY,
  popup TEXT NOT NULL,
  utm_source TEXT NOT NULL,
  utm_medium TEXT NOT NULL,
  utm_campaign TEXT NOT NULL,
  city_id TEXT,
  landing_page TEXT NOT NULL DEFAULT 'home',
  venue_slug TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS venues (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  summary TEXT,
  event_types TEXT NOT NULL DEFAULT '[]',
  capacity_min INTEGER NOT NULL,
  capacity_max INTEGER NOT NULL,
  price_display TEXT NOT NULL DEFAULT '',
  pricing_cta_label TEXT NOT NULL DEFAULT 'Get best price',
  location_country_id TEXT NOT NULL,
  location_state_id TEXT NOT NULL,
  location_city_id TEXT NOT NULL,
  location_locality_id TEXT,
  postal_code TEXT,
  venue_type TEXT,
  rating REAL,
  review_label TEXT,
  rooms TEXT,
  parking TEXT,
  food_preference TEXT,
  venue_areas TEXT NOT NULL DEFAULT '[]',
  facilities TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  badges TEXT NOT NULL DEFAULT '[]',
  is_partner INTEGER NOT NULL DEFAULT 0,
  show_on_home INTEGER NOT NULL DEFAULT 0,
  home_sort_order INTEGER,
  cover_media_id TEXT,
  cover_image_url TEXT,
  gallery_image_urls TEXT NOT NULL DEFAULT '[]',
  address_line TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  amenities TEXT NOT NULL DEFAULT '[]',
  policies TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS venue_spaces (
  id TEXT PRIMARY KEY,
  venue_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  capacity_seating INTEGER,
  capacity_floating INTEGER,
  min_capacity INTEGER,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS venue_media (
  id TEXT PRIMARY KEY,
  venue_id TEXT,
  kind TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'PENDING',
  purpose TEXT NOT NULL DEFAULT 'VENUE',
  file_name TEXT,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  width INTEGER,
  height INTEGER,
  storage_key TEXT NOT NULL,
  upload_token TEXT,
  thumbnail_media_id TEXT,
  sort_order INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quotation_uploads (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  file_name TEXT,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'PENDING',
  upload_token TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT,
  marketing_consent INTEGER,
  city TEXT,
  venue_id TEXT,
  venue_name TEXT,
  event_type TEXT,
  event_date TEXT,
  event_date_end TEXT,
  preferred_time_window TEXT,
  locality_preference TEXT,
  venue_type_preference TEXT,
  rooms_required INTEGER,
  food_preference TEXT,
  budget_range_label TEXT,
  guest_count INTEGER,
  message TEXT,
  page_path TEXT,
  context TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'NEW',
  is_campaign_lead INTEGER NOT NULL DEFAULT 0,
  campaign_link_id TEXT,
  campaign_source TEXT,
  campaign_medium TEXT,
  campaign_name TEXT,
  campaign_city TEXT,
  admin_notes TEXT,
  last_action_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enquiry_attachments (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'PRICE_BEAT_QUOTATION',
  file_name TEXT,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enquiry_suggestions (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL,
  venue_id TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  reasons TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SUGGESTED',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  city TEXT,
  phone TEXT,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'SUBSCRIBED',
  consent_at TEXT,
  subscribed_at TEXT NOT NULL,
  unsubscribed_at TEXT,
  unsubscribe_reason TEXT,
  unsubscribe_feedback TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS message_templates (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  subject TEXT,
  body TEXT NOT NULL,
  variables TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  dlt_template_id TEXT,
  msg91_flow_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS message_logs (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL,
  error_message TEXT,
  source TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  sent_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS i18n_keys (
  key TEXT PRIMARY KEY,
  admin_label TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS i18n_translations (
  key TEXT NOT NULL,
  locale TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (key, locale)
);

CREATE TABLE IF NOT EXISTS reels (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  venue_name TEXT,
  location TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT,
  entity_type TEXT,
  entity_id TEXT,
  ip_address TEXT,
  status_code INTEGER NOT NULL DEFAULT 200,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS visitor_location_sessions (
  session_id TEXT PRIMARY KEY,
  country_code TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT,
  locality TEXT,
  latitude REAL,
  longitude REAL,
  source TEXT NOT NULL,
  user_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_venues_status ON venues(status);
CREATE INDEX IF NOT EXISTS idx_venues_slug ON venues(slug);
CREATE INDEX IF NOT EXISTS idx_media_venue ON venue_media(venue_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
CREATE INDEX IF NOT EXISTS idx_enquiries_created ON enquiries(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_suggestions_enquiry ON enquiry_suggestions(enquiry_id);
CREATE INDEX IF NOT EXISTS idx_i18n_locale ON i18n_translations(locale);
CREATE INDEX IF NOT EXISTS idx_reels_sort ON reels(sort_order);
`;

function bindValue(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

export function openDatabase(databasePath) {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(SCHEMA);

  return {
    raw: db,
    all(sql, ...params) {
      return db.prepare(sql).all(...params.map(bindValue));
    },
    get(sql, ...params) {
      return db.prepare(sql).get(...params.map(bindValue));
    },
    run(sql, ...params) {
      const result = db.prepare(sql).run(...params.map(bindValue));
      return { changes: Number(result.changes ?? 0), lastInsertRowid: result.lastInsertRowid };
    },
    exec(sql) {
      db.exec(sql);
    },
    close() {
      try {
        db.close();
      } catch {
        /* ignore */
      }
    },
  };
}

export function createDbHelpers(db) {
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw error;
    }
  }
  return { transaction };
}

/** Parse an INTEGER/REAL-as-TEXT style SQLite column. */
export function nowIso() {
  return new Date().toISOString();
}

export function parseJson(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
