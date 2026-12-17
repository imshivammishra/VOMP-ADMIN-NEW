// Idempotent database seeding: super-admin bootstrap + rich demo content.
// Demo content is only inserted when the venues table is empty so restarts
// never overwrite live edits.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword } from './auth.mjs';
import { nowIso, slugify } from './validate.mjs';
import { SETTINGS_REGISTRY, WEBSITE_API_BASE_URL, decodeSettingValue } from './settings-registry.mjs';

const iso = (offsetDays = 0, offsetHours = 0) =>
  new Date(Date.now() + offsetDays * 86400000 + offsetHours * 3600000).toISOString();
const dateOnly = (offsetDays = 0) => iso(offsetDays).slice(0, 10);
const id = () => crypto.randomUUID();

export function seedAdminUser(db, config, logger = console) {
  const count = Number(db.get('SELECT COUNT(*) AS c FROM users')?.c ?? 0);
  if (count > 0) return null;
  const now = nowIso();
  const userId = id();
  db.run(
    `INSERT INTO users (id, mobile, email, name, role, password_hash, comm_email, comm_sms, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'SUPER_ADMIN', ?, 1, 1, ?, ?)`,
    userId,
    config.seedAdminMobile,
    config.seedAdminEmail,
    'Vomp Admin',
    hashPassword(config.seedAdminPassword),
    now,
    now,
  );
  logger.log?.(`[seed] created super-admin ${config.seedAdminEmail}`);
  return userId;
}

export function seedSettings(db) {
  const now = nowIso();
  for (const entry of SETTINGS_REGISTRY) {
    const existing = db.get('SELECT key FROM settings WHERE key = ?', entry.key);
    if (existing) continue;
    if (entry.default === null && !entry.public) {
      // Leave unset keys absent; readers fall back to registry defaults.
      continue;
    }
    db.run(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
      entry.key,
      JSON.stringify(entry.default),
      now,
    );
  }
}

const SEED_IMAGE_SVG = (title, from, to) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect width="1200" height="800" fill="url(#g)"/>
<circle cx="930" cy="170" r="90" fill="#ffffff" fill-opacity="0.22"/>
<path d="M0 610 L260 470 L470 560 L740 390 L980 540 L1200 430 L1200 800 L0 800 Z" fill="#000000" fill-opacity="0.16"/>
<text x="64" y="120" font-family="Georgia, serif" font-size="54" fill="#ffffff">${title}</text>
<text x="66" y="168" font-family="Arial, sans-serif" font-size="24" fill="#ffffff" fill-opacity="0.85">VenueOnMyPlate · Sample venue imagery</text>
</svg>
`;

function writeSeedImage(uploadsDir, key, title, from, to) {
  const target = path.join(uploadsDir, key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!fs.existsSync(target)) fs.writeFileSync(target, SEED_IMAGE_SVG(title, from, to), 'utf8');
}

export function seedDemoData(db, config, logger = console) {
  const venueCount = Number(db.get('SELECT COUNT(*) AS c FROM venues')?.c ?? 0);
  if (venueCount > 0) return;
  const now = nowIso();
  const admin = db.get('SELECT id, name FROM users ORDER BY created_at ASC LIMIT 1');

  // ── locations ───────────────────────────────────────────────────────────
  const countries = {};
  const states = {};
  const cities = {};
  const localities = {};

  function addCountry(code, name) {
    const row = {
      id: id(),
      code: code.toUpperCase(),
      name,
      slug: slugify(name, code.toLowerCase()),
      status: 'ACTIVE',
      created_at: now,
      updated_at: now,
    };
    db.run(
      `INSERT INTO location_countries (id, code, name, slug, flag_media_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
      row.id,
      row.code,
      row.name,
      row.slug,
      row.status,
      row.created_at,
      row.updated_at,
    );
    countries[code.toLowerCase()] = row;
    return row;
  }

  function addState(countryCode, code, name) {
    const country = countries[countryCode];
    const row = {
      id: id(),
      country_id: country.id,
      code,
      name,
      slug: slugify(name),
      status: 'ACTIVE',
      created_at: now,
      updated_at: now,
    };
    db.run(
      `INSERT INTO location_states (id, country_id, code, name, slug, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.country_id,
      row.code,
      row.name,
      row.slug,
      row.status,
      row.created_at,
      row.updated_at,
    );
    states[slugify(name)] = row;
    return row;
  }

  function addCity(countryCode, stateKey, name) {
    const state = states[stateKey];
    const row = {
      id: id(),
      state_id: state.id,
      country_id: countries[countryCode].id,
      name,
      slug: slugify(name),
      status: 'ACTIVE',
      created_at: now,
      updated_at: now,
    };
    db.run(
      `INSERT INTO location_cities (id, state_id, country_id, name, slug, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.state_id,
      row.country_id,
      row.name,
      row.slug,
      row.status,
      row.created_at,
      row.updated_at,
    );
    cities[slugify(name)] = row;
    return row;
  }

  function addLocality(citySlug, name, postalCode) {
    const city = cities[citySlug];
    const row = {
      id: id(),
      country_id: city.country_id,
      state_id: city.state_id,
      city_id: city.id,
      name,
      slug: slugify(name),
      postal_code: postalCode,
      status: 'ACTIVE',
      created_at: now,
      updated_at: now,
    };
    db.run(
      `INSERT INTO location_localities (id, country_id, state_id, city_id, name, slug, postal_code, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.country_id,
      row.state_id,
      row.city_id,
      row.name,
      row.slug,
      row.postal_code,
      row.status,
      row.created_at,
      row.updated_at,
    );
    localities[`${citySlug}/${row.slug}`] = row;
    return row;
  }

  addCountry('in', 'India');
  addCountry('ae', 'United Arab Emirates');
  addCountry('us', 'United States');
  addCountry('gb', 'United Kingdom');

  addState('in', 'RJ', 'Rajasthan');
  addState('in', 'MH', 'Maharashtra');
  addState('in', 'DL', 'Delhi');
  addState('in', 'KA', 'Karnataka');
  addState('in', 'GA', 'Goa');
  addState('in', 'GJ', 'Gujarat');
  addState('ae', 'DU', 'Dubai');
  addState('ae', 'AZ', 'Abu Dhabi');
  addState('us', 'NY', 'New York');
  addState('us', 'CA', 'California');
  addState('gb', 'ENG', 'England');

  addCity('in', 'rajasthan', 'Jaipur');
  addCity('in', 'rajasthan', 'Udaipur');
  addCity('in', 'rajasthan', 'Jodhpur');
  addCity('in', 'maharashtra', 'Mumbai');
  addCity('in', 'maharashtra', 'Pune');
  addCity('in', 'delhi', 'New Delhi');
  addCity('in', 'delhi', 'Gurugram');
  addCity('in', 'karnataka', 'Bengaluru');
  addCity('in', 'goa', 'Goa');
  addCity('in', 'gujarat', 'Ahmedabad');
  addCity('ae', 'dubai', 'Dubai');
  addCity('ae', 'abu-dhabi', 'Abu Dhabi');
  addCity('us', 'new-york', 'New York');
  addCity('us', 'california', 'Los Angeles');
  addCity('gb', 'england', 'London');

  addLocality('jaipur', 'Vaishali Nagar', '302021');
  addLocality('jaipur', 'Malviya Nagar', '302017');
  addLocality('jaipur', 'C-Scheme', '302001');
  addLocality('jaipur', 'Mansarovar', '302020');
  addLocality('jaipur', 'Amer', '302028');
  addLocality('jaipur', 'Jagatpura', '302017');
  addLocality('udaipur', 'Fatehsagar', '313001');
  addLocality('udaipur', 'Hiran Magri', '313002');
  addLocality('udaipur', 'Bapu Bazaar', '313001');
  addLocality('jodhpur', 'Ratanada', '342001');
  addLocality('jodhpur', 'Shastri Nagar', '342003');
  addLocality('mumbai', 'Bandra West', '400050');
  addLocality('mumbai', 'Andheri East', '400069');
  addLocality('mumbai', 'Juhu', '400049');
  addLocality('mumbai', 'Lower Parel', '400013');
  addLocality('pune', 'Koregaon Park', '411001');
  addLocality('pune', 'Baner', '411045');
  addLocality('new-delhi', 'Chanakyapuri', '110021');
  addLocality('new-delhi', 'Dwarka', '110075');
  addLocality('new-delhi', 'Saket', '110017');
  addLocality('gurugram', 'DLF Phase 3', '122002');
  addLocality('gurugram', 'Sector 29', '122001');
  addLocality('bengaluru', 'Whitefield', '560066');
  addLocality('bengaluru', 'Indiranagar', '560038');
  addLocality('bengaluru', 'Electronic City', '560100');
  addLocality('goa', 'Candolim', '403515');
  addLocality('goa', 'Calangute', '403516');
  addLocality('goa', 'Panaji', '403001');
  addLocality('ahmedabad', 'Satellite', '380015');
  addLocality('ahmedabad', 'Bodakdev', '380054');
  addLocality('dubai', 'Jumeirah', 'DXB-01');
  addLocality('dubai', 'Downtown Dubai', 'DXB-02');
  addLocality('abu-dhabi', 'Corniche', 'AUH-01');
  addLocality('new-york', 'Manhattan', '10001');
  addLocality('los-angeles', 'Beverly Hills', '90210');
  addLocality('london', 'Mayfair', 'W1K');

  // ── frontend modal cities ───────────────────────────────────────────────
  const modalPicks = [
    'jaipur', 'udaipur', 'jodhpur', 'mumbai', 'new-delhi',
    'bengaluru', 'goa', 'pune', 'ahmedabad', 'gurugram',
  ];
  modalPicks.forEach((citySlug, index) => {
    const city = cities[citySlug];
    db.run(
      `INSERT INTO frontend_modal_cities (id, country_id, city_id, icon_media_id, sort_order)
       VALUES (?, ?, ?, NULL, ?)`,
      id(),
      city?.country_id ?? countries.in.id,
      city?.id ?? cities.jaipur.id,
      index,
    );
  });
  for (const [index, citySlug] of ['dubai', 'abu-dhabi'].entries()) {
    const city = cities[citySlug];
    db.run(
      `INSERT INTO frontend_modal_cities (id, country_id, city_id, icon_media_id, sort_order)
       VALUES (?, ?, ?, NULL, ?)`,
      id(),
      countries.ae.id,
      city.id,
      index,
    );
  }

  // ── venue filters ───────────────────────────────────────────────────────
  const filterSeed = {
    QUICK_FILTER: [
      ['wedding', 'Wedding venues'],
      ['destination', 'Destination weddings'],
      ['luxury', 'Luxury venues'],
      ['budget', 'Budget friendly'],
      ['poolside', 'Poolside venues'],
      ['palace', 'Palace venues'],
      ['farmhouse', 'Farmhouse venues'],
      ['corporate', 'Corporate events'],
    ],
    VENUE_TYPE: [
      ['resort', 'Resort'],
      ['hotel', 'Hotel'],
      ['banquet-hall', 'Banquet hall'],
      ['farmhouse', 'Farmhouse'],
      ['heritage-property', 'Heritage property'],
      ['lawn', 'Lawn'],
      ['convention-centre', 'Convention centre'],
      ['villa', 'Villa'],
      ['palace', 'Palace'],
      ['rooftop', 'Rooftop'],
    ],
    GUEST_COUNT: [
      ['up-to-100', 'Up to 100 guests'],
      ['100-300', '100 – 300 guests'],
      ['300-500', '300 – 500 guests'],
      ['500-1000', '500 – 1,000 guests'],
      ['1000-plus', '1,000+ guests'],
    ],
    FOOD_PREFERENCE: [
      ['pure-veg', 'Pure veg'],
      ['veg-non-veg', 'Veg & non-veg'],
      ['jain', 'Jain food'],
      ['vegan', 'Vegan'],
      ['halal', 'Halal'],
    ],
    VENUE_AREA: [
      ['banquet', 'Banquet hall'],
      ['lawn', 'Lawn'],
      ['poolside', 'Poolside'],
      ['terrace', 'Terrace'],
      ['heritage', 'Heritage courtyard'],
      ['cafe', 'Cafe / restaurant'],
    ],
    FACILITY: [
      ['parking', 'Parking'],
      ['ac-rooms', 'AC rooms'],
      ['pool', 'Swimming pool'],
      ['spa', 'Spa'],
      ['gym', 'Gym'],
      ['bar', 'Bar'],
      ['elevator', 'Elevator'],
      ['wheelchair-access', 'Wheelchair access'],
    ],
    ROOM_COUNT: [
      ['10-30', '10 – 30 rooms'],
      ['30-60', '30 – 60 rooms'],
      ['60-100', '60 – 100 rooms'],
      ['100-plus', '100+ rooms'],
    ],
    RATING: [
      ['3-plus', '3★ & above'],
      ['4-plus', '4★ & above'],
      ['4-5-plus', '4.5★ & above'],
    ],
    REVIEW_LABEL: [
      ['excellent', 'Excellent'],
      ['very-good', 'Very good'],
      ['good', 'Good'],
    ],
    PARKING: [
      ['valet', 'Valet parking'],
      ['self', 'Self parking'],
      ['bus', 'Bus parking'],
      ['street', 'Street parking'],
    ],
    BADGE: [
      ['best-seller', 'Best seller'],
      ['premium', 'Premium'],
      ['verified', 'Verified'],
      ['newly-added', 'Newly added'],
      ['vomp-partner', 'Vomp partner'],
    ],
    AMENITY: [
      ['dj', 'DJ & sound'],
      ['decor', 'Decor'],
      ['catering', 'In-house catering'],
      ['alcohol', 'Alcohol allowed'],
      ['fireworks', 'Fireworks'],
      ['valet', 'Valet parking'],
      ['bridal-room', 'Bridal room'],
    ],
  };
  let sortCounter = 0;
  for (const [group, entries] of Object.entries(filterSeed)) {
    entries.forEach(([value, label], index) => {
      const prefix = group.toLowerCase().replace(/_/g, '-');
      db.run(
        `INSERT INTO venue_filters (id, group_name, key, label, value, icon, parent_label, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 1, ?, ?)`,
        id(),
        group,
        `${prefix}.${value}`,
        label,
        value,
        sortCounter + index,
        now,
        now,
      );
    });
    sortCounter += entries.length + 10;
  }

  const controls = [
    ['city', 'City', 'CITY', null, null, 0],
    ['quickFilters', 'Quick filters', 'QUICK_FILTER', 'QUICK_FILTER', 'wedding', 1],
    ['quickDestination', 'Destination weddings', 'QUICK_FILTER', 'QUICK_FILTER', 'destination', 2],
    ['quickLuxury', 'Luxury venues', 'QUICK_FILTER', 'QUICK_FILTER', 'luxury', 3],
    ['quickPoolside', 'Poolside venues', 'QUICK_FILTER', 'QUICK_FILTER', 'poolside', 4],
    ['venueType', 'Venue type', 'SIDEBAR_GROUP', 'VENUE_TYPE', null, 10],
    ['guestCount', 'Number of guests', 'SIDEBAR_GROUP', 'GUEST_COUNT', null, 11],
    ['foodPreference', 'Food preference', 'SIDEBAR_GROUP', 'FOOD_PREFERENCE', null, 12],
    ['venueArea', 'Venue area', 'SIDEBAR_GROUP', 'VENUE_AREA', null, 13],
    ['facility', 'Facilities', 'SIDEBAR_GROUP', 'FACILITY', null, 14],
    ['roomCount', 'Room count', 'SIDEBAR_GROUP', 'ROOM_COUNT', null, 15],
    ['rating', 'Rating', 'SIDEBAR_GROUP', 'RATING', null, 16],
    ['reviewLabel', 'Review label', 'SIDEBAR_GROUP', 'REVIEW_LABEL', null, 17],
    ['parking', 'Parking', 'SIDEBAR_GROUP', 'PARKING', null, 18],
    ['badge', 'Badge', 'SIDEBAR_GROUP', 'BADGE', null, 19],
    ['amenity', 'Amenity', 'SIDEBAR_GROUP', 'AMENITY', null, 20],
  ];
  for (const [key, label, kind, sourceGroup, sourceValue, sortOrder] of controls) {
    db.run(
      `INSERT INTO venue_filter_controls (key, label, kind, source_group, source_value, sort_order, is_visible, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
      key,
      label,
      kind,
      sourceGroup,
      sourceValue,
      sortOrder,
    );
  }

  // ── media helper ────────────────────────────────────────────────────────
  const media = {};
  function addReadyImage(venueId, key, title, from, to, sortOrder, file) {
    writeSeedImage(config.uploadsDir, key, title, from, to);
    const mediaId = id();
    db.run(
      `INSERT INTO venue_media (id, venue_id, kind, state, purpose, file_name, content_type, size_bytes, width, height,
                                storage_key, upload_token, thumbnail_media_id, sort_order, created_at, updated_at)
       VALUES (?, ?, 'IMAGE', 'READY', 'VENUE', ?, 'image/svg+xml', ?, 1200, 800, ?, NULL, NULL, ?, ?, ?)`,
      mediaId,
      venueId,
      file ?? `${slugify(title)}.svg`,
      fs.statSync(path.join(config.uploadsDir, key)).size,
      key,
      sortOrder,
      now,
      now,
    );
    media[key] = mediaId;
    return mediaId;
  }

  // ── venues ──────────────────────────────────────────────────────────────
  const venueSeeds = [
    {
      slug: 'leela-palace-jaipur',
      name: 'Leela Palace Jaipur',
      summary: 'Royal Rajasthani palace lawns and ballrooms for grand weddings.',
      description:
        'Set against the Aravalli hills, Leela Palace Jaipur blends Rajasthani heritage architecture with modern banquet facilities. Choose from manicured lawns, a grand ballroom and poolside spaces for weddings, receptions and corporate events.',
      eventTypes: ['WEDDING', 'ENGAGEMENT', 'RECEPTION', 'CORPORATE'],
      capacityMin: 200, capacityMax: 1800, priceDisplay: 'From ₹2,800 / plate',
      country: 'in', state: 'rajasthan', city: 'jaipur', locality: 'Vaishali Nagar', postalCode: '302021',
      venueType: 'Palace', rating: 4.8, reviewLabel: 'Excellent', rooms: '120 rooms', parking: 'Valet + 300 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Lawn', 'Ballroom', 'Poolside', 'Terrace'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool', 'Spa', 'Gym', 'Bar', 'Elevator'],
      tags: ['Palace', 'Wedding', 'Luxury'], badges: ['Best seller', 'Vomp partner'],
      isPartner: true, showOnHome: true, homeSortOrder: 1, status: 'PUBLISHED',
      addressLine: '12, Amer Road, Vaishali Nagar, Jaipur, Rajasthan', latitude: 26.9855, longitude: 75.8513,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Bridal room', 'Valet parking'],
      policies: 'Outside alcohol not permitted. Event music permitted until 10:00 PM as per local norms.',
      spaces: [
        { name: 'Grand Ballroom', kind: 'INDOOR', capacitySeating: 900, capacityFloating: 1200, minCapacity: 300, description: 'Chandelier-lit pillarless ballroom with stage.', isActive: true, sortOrder: 0 },
        { name: 'Aravalli Lawn', kind: 'LAWN', capacitySeating: 1500, capacityFloating: 1800, minCapacity: 400, description: '2-acre lawn overlooking the hills.', isActive: true, sortOrder: 1 },
        { name: 'Poolside Deck', kind: 'POOLSIDE', capacitySeating: 120, capacityFloating: 200, minCapacity: 50, description: 'Intimate cocktail deck beside the pool.', isActive: true, sortOrder: 2 },
      ],
    },
    {
      slug: 'jal-mahal-udaipur',
      name: 'Jal Mahal Lakeview Udaipur',
      summary: 'Lake-facing wedding lawns with a floating mandap experience.',
      description:
        'A serene lakefront venue in Udaipur with sunrise-facing lawns, a heritage courtyard and rooftop dining. A favourite for destination weddings and intimate engagements.',
      eventTypes: ['WEDDING', 'ENGAGEMENT', 'BIRTHDAY', 'RECEPTION'],
      capacityMin: 100, capacityMax: 900, priceDisplay: 'From ₹3,200 / plate',
      country: 'in', state: 'rajasthan', city: 'udaipur', locality: 'Fatehsagar', postalCode: '313001',
      venueType: 'Heritage property', rating: 4.7, reviewLabel: 'Excellent', rooms: '64 rooms', parking: 'Valet + 100 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Lawn', 'Terrace', 'Heritage courtyard'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool', 'Spa', 'Bar'],
      tags: ['Lakeview', 'Destination wedding', 'Heritage'], badges: ['Premium', 'Vomp partner'],
      isPartner: true, showOnHome: true, homeSortOrder: 2, status: 'PUBLISHED',
      addressLine: 'Fatehsagar Lake Road, Udaipur, Rajasthan', latitude: 24.5723, longitude: 73.6820,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Fireworks', 'Bridal room'],
      policies: 'Fireworks only with prior municipal permission.',
      spaces: [
        { name: 'Jal Lawn', kind: 'LAWN', capacitySeating: 700, capacityFloating: 900, minCapacity: 150, description: 'Lake-facing lawn for pheras and receptions.', isActive: true, sortOrder: 0 },
        { name: 'Heritage Courtyard', kind: 'INDOOR', capacitySeating: 250, capacityFloating: 300, minCapacity: 80, description: 'Marble courtyard for haldi and mehendi.', isActive: true, sortOrder: 1 },
      ],
    },
    {
      slug: 'marudhar-resort-jodhpur',
      name: 'Marudhar Desert Resort Jodhpur',
      summary: 'Sandstone resort with poolside and lawn event spaces.',
      description:
        'Built in warm Jodhpur sandstone, Marudhar Resort offers poolside dinners, a large lawn and rooftop views of Mehrangarh Fort. Great for destination weddings and family functions.',
      eventTypes: ['WEDDING', 'BIRTHDAY', 'RECEPTION', 'ANNIVERSARY'],
      capacityMin: 80, capacityMax: 700, priceDisplay: 'From ₹1,900 / plate',
      country: 'in', state: 'rajasthan', city: 'jodhpur', locality: 'Ratanada', postalCode: '342001',
      venueType: 'Resort', rating: 4.5, reviewLabel: 'Very good', rooms: '52 rooms', parking: 'Valet + 80 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Poolside', 'Lawn', 'Terrace'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool', 'Gym'],
      tags: ['Resort', 'Desert', 'Poolside'], badges: ['Verified'],
      isPartner: true, showOnHome: true, homeSortOrder: 3, status: 'PUBLISHED',
      addressLine: 'Ratanada Palace Road, Jodhpur, Rajasthan', latitude: 26.2680, longitude: 73.0340,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Fireworks'],
      policies: 'Outside vendors allowed for decor with prior approval.',
      spaces: [
        { name: 'Mehrangarh Lawn', kind: 'LAWN', capacitySeating: 500, capacityFloating: 700, minCapacity: 100, description: 'Open lawn facing the fort.', isActive: true, sortOrder: 0 },
        { name: 'Poolside', kind: 'POOLSIDE', capacitySeating: 150, capacityFloating: 200, minCapacity: 40, description: 'Cocktail and sangeet setup.', isActive: true, sortOrder: 1 },
      ],
    },
    {
      slug: 'sea-breeze-banquets-mumbai',
      name: 'Sea Breeze Banquets Mumbai',
      summary: 'Sea-facing banquet hall in Bandra for up to 600 guests.',
      description:
        'A modern banquet venue in Bandra West with a pillarless AC hall, terrace deck and in-house catering. Easy to reach from Bandra station and the Sea Link.',
      eventTypes: ['WEDDING', 'CORPORATE', 'CONFERENCE', 'ENGAGEMENT'],
      capacityMin: 100, capacityMax: 600, priceDisplay: 'From ₹2,200 / plate',
      country: 'in', state: 'maharashtra', city: 'mumbai', locality: 'Bandra West', postalCode: '400050',
      venueType: 'Banquet hall', rating: 4.4, reviewLabel: 'Very good', rooms: null, parking: 'Valet + 60 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Banquet', 'Terrace'],
      facilities: ['Parking', 'AC rooms', 'Elevator', 'Wheelchair access', 'Bar'],
      tags: ['Sea facing', 'Banquet', 'City'], badges: ['Verified', 'Best seller'],
      isPartner: false, showOnHome: true, homeSortOrder: 4, status: 'PUBLISHED',
      addressLine: 'Hill Road, Bandra West, Mumbai, Maharashtra', latitude: 19.0607, longitude: 72.8362,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Alcohol allowed'],
      policies: 'Hall booking minimum 200 guests on weekends.',
      spaces: [
        { name: 'Sea Breeze Hall', kind: 'INDOOR', capacitySeating: 450, capacityFloating: 600, minCapacity: 150, description: 'Pillarless air-conditioned banquet hall.', isActive: true, sortOrder: 0 },
        { name: 'Sky Terrace', kind: 'TERRACE', capacitySeating: 100, capacityFloating: 150, minCapacity: 50, description: 'Open terrace for cocktail hour.', isActive: true, sortOrder: 1 },
      ],
    },
    {
      slug: 'aravali-banjara-farmhouse-bengaluru',
      name: 'Aravali Banjara Farmhouse Bengaluru',
      summary: 'Green farmhouse venue with pool and grand lawn in Whitefield.',
      description:
        'A 3-acre farmhouse venue in Whitefield surrounded by greenery. Popular for day weddings, birthdays and corporate offsites with ample parking.',
      eventTypes: ['WEDDING', 'BIRTHDAY', 'CORPORATE', 'OTHER'],
      capacityMin: 50, capacityMax: 500, priceDisplay: 'From ₹1,400 / plate',
      country: 'in', state: 'karnataka', city: 'bengaluru', locality: 'Whitefield', postalCode: '560066',
      venueType: 'Farmhouse', rating: 4.3, reviewLabel: 'Good', rooms: '12 rooms', parking: 'Self + 120 cars',
      foodPreference: 'Pure veg', venueAreas: ['Lawn', 'Poolside', 'Banquet'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool'],
      tags: ['Farmhouse', 'Pool', 'Budget friendly'], badges: ['Newly added'],
      isPartner: false, showOnHome: true, homeSortOrder: 5, status: 'PUBLISHED',
      addressLine: 'Channasandra Main Road, Whitefield, Bengaluru, Karnataka', latitude: 12.9698, longitude: 77.7500,
      amenities: ['DJ & sound', 'Decor', 'In-house catering'],
      policies: 'Events must wind up by 10:30 PM.',
      spaces: [
        { name: 'Green Lawn', kind: 'LAWN', capacitySeating: 400, capacityFloating: 500, minCapacity: 60, description: 'Sprawling lawn with stage area.', isActive: true, sortOrder: 0 },
      ],
    },
    {
      slug: 'candolim-sands-goa',
      name: 'Candolim Sands Goa',
      summary: 'Beachside resort with pool lawn and sunset deck in North Goa.',
      description:
        'Steps from Candolim beach, this Goa resort offers a poolside lawn, open-air deck and air-conditioned banquet hall. Ideal for beach weddings, cocktail nights and milestone birthdays.',
      eventTypes: ['WEDDING', 'BIRTHDAY', 'RECEPTION', 'ENGAGEMENT', 'OTHER'],
      capacityMin: 60, capacityMax: 450, priceDisplay: 'From ₹2,600 / plate',
      country: 'in', state: 'goa', city: 'goa', locality: 'Candolim', postalCode: '403515',
      venueType: 'Resort', rating: 4.6, reviewLabel: 'Excellent', rooms: '88 rooms', parking: 'Valet + 70 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Lawn', 'Poolside', 'Terrace', 'Banquet'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool', 'Spa', 'Bar', 'Gym'],
      tags: ['Beach', 'Destination wedding', 'Resort'], badges: ['Premium', 'Vomp partner'],
      isPartner: true, showOnHome: true, homeSortOrder: 6, status: 'PUBLISHED',
      addressLine: 'Candolim Beach Road, Candolim, Goa', latitude: 15.5134, longitude: 73.7625,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Alcohol allowed', 'Fireworks', 'Bridal room'],
      policies: 'Beach events subject to Goa Tourism permissions.',
      spaces: [
        { name: 'Sands Lawn', kind: 'LAWN', capacitySeating: 350, capacityFloating: 450, minCapacity: 80, description: 'Beach-view lawn for sundowner weddings.', isActive: true, sortOrder: 0 },
        { name: 'Sunset Deck', kind: 'TERRACE', capacitySeating: 120, capacityFloating: 180, minCapacity: 40, description: 'Rooftop deck with pool view.', isActive: true, sortOrder: 1 },
      ],
    },
    {
      slug: 'the-royal-heritage-new-delhi',
      name: 'The Royal Heritage New Delhi',
      summary: 'Heritage-style convention centre in Chanakyapuri with 3 halls.',
      description:
        'A full-service convention and wedding venue in central Delhi with three combinable halls, lush gardens and guest rooms. Suited for large weddings and conferences.',
      eventTypes: ['WEDDING', 'CORPORATE', 'CONFERENCE', 'ANNIVERSARY'],
      capacityMin: 200, capacityMax: 1500, priceDisplay: 'From ₹3,000 / plate',
      country: 'in', state: 'delhi', city: 'new-delhi', locality: 'Chanakyapuri', postalCode: '110021',
      venueType: 'Convention centre', rating: 4.2, reviewLabel: 'Good', rooms: '40 rooms', parking: 'Valet + 400 cars',
      foodPreference: 'Veg & non-veg', venueAreas: ['Banquet', 'Lawn', 'Terrace'],
      facilities: ['Parking', 'AC rooms', 'Elevator', 'Bar', 'Wheelchair access'],
      tags: ['Convention', 'Central Delhi', 'Large events'], badges: ['Verified'],
      isPartner: false, showOnHome: false, homeSortOrder: null, status: 'PUBLISHED',
      addressLine: 'Shanti Path, Chanakyapuri, New Delhi, Delhi', latitude: 28.5921, longitude: 77.1830,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Valet parking'],
      policies: 'Standard banquet terms apply.',
      spaces: [
        { name: 'Grand Hall', kind: 'INDOOR', capacitySeating: 1200, capacityFloating: 1500, minCapacity: 400, description: 'Largest pillarless hall.', isActive: true, sortOrder: 0 },
      ],
    },
    {
      slug: 'palm-dunes-dubai',
      name: 'Palm Dunes Dubai',
      summary: 'Contemporary desert-luxe resort with ballroom and infinity pool.',
      description:
        'An international resort in Dubai with a grand ballroom, poolside lawn and sky terrace. Ideal for destination weddings, product launches and award nights.',
      eventTypes: ['WEDDING', 'CORPORATE', 'RECEPTION', 'CONFERENCE'],
      capacityMin: 100, capacityMax: 1200, priceDisplay: 'From AED 220 / plate',
      country: 'ae', state: 'dubai', city: 'dubai', locality: 'Jumeirah', postalCode: 'DXB-01',
      venueType: 'Resort', rating: 4.9, reviewLabel: 'Excellent', rooms: '210 rooms', parking: 'Valet + 350 cars',
      foodPreference: 'Halal', venueAreas: ['Ballroom', 'Lawn', 'Poolside'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool', 'Spa', 'Gym', 'Bar', 'Elevator'],
      tags: ['International', 'Luxury', 'Beach'], badges: ['Premium'],
      isPartner: true, showOnHome: true, homeSortOrder: 7, status: 'PUBLISHED',
      addressLine: 'Jumeirah Beach Road, Dubai, United Arab Emirates', latitude: 25.2048, longitude: 55.2708,
      amenities: ['DJ & sound', 'Decor', 'In-house catering', 'Valet parking', 'Bridal room'],
      policies: 'Local licensing rules apply. Halal catering only.',
      spaces: [
        { name: 'Palm Ballroom', kind: 'INDOOR', capacitySeating: 900, capacityFloating: 1200, minCapacity: 250, description: 'Grand ballroom with LED wall.', isActive: true, sortOrder: 0 },
      ],
    },
    {
      slug: 'gulmohar-garden-banquets-gurugram',
      name: 'Gulmohar Garden Banquets Gurugram',
      summary: 'Draft listing: garden banquet near Sector 29, Gurugram.',
      description:
        'A garden banquet property in Gurugram with an air-conditioned marquee and open lawn. Currently being onboarded and photos are being finalised.',
      eventTypes: ['WEDDING', 'BIRTHDAY', 'CORPORATE'],
      capacityMin: 150, capacityMax: 800, priceDisplay: 'From ₹1,700 / plate',
      country: 'in', state: 'delhi', city: 'gurugram', locality: 'Sector 29', postalCode: '122001',
      venueType: 'Lawn', rating: 4.0, reviewLabel: 'Good', rooms: null, parking: 'Self + 100 cars',
      foodPreference: 'Pure veg', venueAreas: ['Lawn', 'Banquet'],
      facilities: ['Parking', 'AC rooms'],
      tags: ['Garden', 'Budget friendly'], badges: ['Newly added'],
      isPartner: false, showOnHome: false, homeSortOrder: null, status: 'DRAFT',
      addressLine: 'Leisure Valley Road, Sector 29, Gurugram, Haryana', latitude: 28.4670, longitude: 77.0630,
      amenities: ['DJ & sound', 'Decor', 'In-house catering'],
      policies: 'No outside catering.',
      spaces: [
        { name: 'Gulmohar Lawn', kind: 'LAWN', capacitySeating: 600, capacityFloating: 800, minCapacity: 150, description: 'Open lawn with marquee backup.', isActive: true, sortOrder: 0 },
      ],
    },
    {
      slug: 'backwater-villa-ahmedabad',
      name: 'Backwater Villa Ahmedabad',
      summary: 'Compact poolside villa for intimate functions and birthdays.',
      description:
        'A boutique villa in Ahmedabad with a private pool, lawn and indoor lounge for intimate weddings, birthdays and family get-togethers.',
      eventTypes: ['BIRTHDAY', 'ENGAGEMENT', 'OTHER'],
      capacityMin: 30, capacityMax: 180, priceDisplay: 'From ₹1,100 / plate',
      country: 'in', state: 'gujarat', city: 'ahmedabad', locality: 'Satellite', postalCode: '380015',
      venueType: 'Villa', rating: 4.1, reviewLabel: 'Good', rooms: '6 rooms', parking: 'Self + 25 cars',
      foodPreference: 'Pure veg', venueAreas: ['Poolside', 'Lawn'],
      facilities: ['Parking', 'AC rooms', 'Swimming pool'],
      tags: ['Villa', 'Intimate', 'Poolside'], badges: ['Newly added'],
      isPartner: false, showOnHome: false, homeSortOrder: null, status: 'PUBLISHED',
      addressLine: 'Satellite Road, Ahmedabad, Gujarat', latitude: 23.0300, longitude: 72.5100,
      amenities: ['DJ & sound', 'In-house catering'],
      policies: 'Only day events permitted.',
      spaces: [
        { name: 'Poolside Garden', kind: 'POOLSIDE', capacitySeating: 120, capacityFloating: 180, minCapacity: 30, description: 'Lawn around the private pool.', isActive: true, sortOrder: 0 },
      ],
    },
    {
      slug: 'old-city-haveli-jaipur',
      name: 'Old City Haveli Jaipur',
      summary: 'Archived sample listing kept for history.',
      description:
        'A heritage haveli in the old city of Jaipur that is no longer accepting bookings through the platform. Retained as an archived record.',
      eventTypes: ['WEDDING', 'ENGAGEMENT'],
      capacityMin: 50, capacityMax: 300, priceDisplay: 'From ₹1,800 / plate',
      country: 'in', state: 'rajasthan', city: 'jaipur', locality: 'C-Scheme', postalCode: '302001',
      venueType: 'Heritage property', rating: 4.4, reviewLabel: 'Very good', rooms: '18 rooms', parking: 'Street parking',
      foodPreference: 'Pure veg', venueAreas: ['Heritage courtyard', 'Terrace'],
      facilities: ['AC rooms'],
      tags: ['Heritage'], badges: [],
      isPartner: false, showOnHome: false, homeSortOrder: null, status: 'ARCHIVED',
      addressLine: 'C-Scheme, Jaipur, Rajasthan', latitude: 26.9124, longitude: 75.7873,
      amenities: ['Decor'],
      policies: 'Archived.',
      spaces: [],
    },
  ];

  const venueIds = {};
  const seriesColors = [
    ['#b45309', '#78350f'],
    ['#0f766e', '#134e4a'],
    ['#9a3412', '#7c2d12'],
    ['#1d4ed8', '#1e3a8a'],
    ['#4d7c0f', '#365314'],
    ['#0e7490', '#164e63'],
    ['#7e22ce', '#4c1d95'],
    ['#be123c', '#881337'],
    ['#c2410c', '#9a3412'],
    ['#0369a1', '#075985'],
    ['#475569', '#1e293b'],
  ];

  venueSeeds.forEach((seed, index) => {
    const venueId = id();
    venueIds[seed.slug] = venueId;
    const [from, to] = seriesColors[index % seriesColors.length];
    const coverKey = `seed/${seed.slug}-1.svg`;
    const coverMediaId = addReadyImage(venueId, coverKey, seed.name, from, to, 0, `${seed.slug}-1.svg`);
    addReadyImage(venueId, `seed/${seed.slug}-2.svg`, `${seed.name} · Lawn`, to, from, 1, `${seed.slug}-2.svg`);
    addReadyImage(venueId, `seed/${seed.slug}-3.svg`, `${seed.name} · Details`, '#f59e0b', '#b45309', 2, `${seed.slug}-3.svg`);
    const city = cities[seed.city];
    const state = states[seed.state];
    const country = countries[seed.country];
    const locality = localities[`${seed.city}/${slugify(seed.locality)}`];
    db.run(
      `INSERT INTO venues (id, slug, name, description, summary, event_types, capacity_min, capacity_max, price_display,
        pricing_cta_label, location_country_id, location_state_id, location_city_id, location_locality_id, postal_code,
        venue_type, rating, review_label, rooms, parking, food_preference, venue_areas, facilities, tags, badges,
        is_partner, show_on_home, home_sort_order, cover_media_id, cover_image_url, gallery_image_urls, address_line,
        latitude, longitude, amenities, policies, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Get best price', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      venueId,
      seed.slug,
      seed.name,
      seed.description,
      seed.summary,
      JSON.stringify(seed.eventTypes),
      seed.capacityMin,
      seed.capacityMax,
      seed.priceDisplay,
      country.id,
      state.id,
      city.id,
      locality?.id ?? null,
      seed.postalCode,
      seed.venueType,
      seed.rating,
      seed.reviewLabel,
      seed.rooms,
      seed.parking,
      seed.foodPreference,
      JSON.stringify(seed.venueAreas),
      JSON.stringify(seed.facilities),
      JSON.stringify(seed.tags),
      JSON.stringify(seed.badges),
      seed.isPartner ? 1 : 0,
      seed.showOnHome ? 1 : 0,
      seed.homeSortOrder,
      coverMediaId,
      null,
      JSON.stringify([]),
      seed.addressLine,
      seed.latitude,
      seed.longitude,
      JSON.stringify(seed.amenities),
      seed.policies,
      seed.status,
      iso(-40 + index * 3),
      iso(-2 - (index % 5), -index),
    );
    (seed.spaces || []).forEach((space, spaceIndex) => {
      db.run(
        `INSERT INTO venue_spaces (id, venue_id, name, kind, capacity_seating, capacity_floating, min_capacity, description, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id(),
        venueId,
        space.name,
        space.kind,
        space.capacitySeating ?? null,
        space.capacityFloating ?? null,
        space.minCapacity ?? null,
        space.description ?? null,
        space.sortOrder ?? spaceIndex,
        space.isActive === false ? 0 : 1,
      );
    });
  });

  // ── message templates ───────────────────────────────────────────────────
  const templates = [
    {
      key: 'OTP_LOGIN',
      channel: 'SMS',
      category: 'OTP',
      name: 'Login OTP',
      description: 'Six digit OTP for customer login and enquiry verification.',
      subject: null,
      body: 'Your Vomp verification code is {{otp}}. It is valid for {{ttlMinutes}} minutes. Do not share it with anyone.',
      variables: [
        { name: 'otp', label: 'OTP', description: 'Six digit code', required: true, example: '482913' },
        { name: 'ttlMinutes', label: 'Validity (minutes)', description: 'Minutes the OTP stays valid', required: true, example: '10' },
      ],
      isActive: true,
      dltTemplateId: '1107160000000000001',
      sortOrder: 0,
    },
    {
      key: 'ENQUIRY_CONFIRMATION_EMAIL',
      channel: 'EMAIL',
      category: 'TRANSACTIONAL',
      name: 'Enquiry confirmation',
      description: 'Sent to a visitor after they submit an enquiry.',
      subject: 'We received your enquiry, {{name}} — Vomp',
      body:
        '<p>Hi {{name}},</p><p>Thanks for reaching out to VenueOnMyPlate. Our venue team will call you on {{mobile}} within 24 hours with curated options for <strong>{{city}}</strong>.</p><p>Event: {{eventType}} · Guests: {{guestCount}}</p><p>Warm regards,<br/>Team Vomp</p><p style="font-size:12px;color:#64748b">Don\'t want these emails? <a href="{{unsubscribe_url}}">Unsubscribe</a>.</p>',
      variables: [
        { name: 'name', label: 'Name', description: 'Visitor name', required: true, example: 'Priya Sharma' },
        { name: 'mobile', label: 'Mobile', description: 'Visitor mobile', required: true, example: '+919876543210' },
        { name: 'city', label: 'City', description: 'Event city', required: true, example: 'Jaipur' },
        { name: 'eventType', label: 'Event type', description: 'Type of event', required: true, example: 'Wedding' },
        { name: 'guestCount', label: 'Guest count', description: 'Expected guests', required: true, example: '400' },
      ],
      isActive: true,
      sortOrder: 1,
    },
    {
      key: 'PRICE_BEAT_ALERT_SMS',
      channel: 'SMS',
      category: 'TRANSACTIONAL',
      name: 'Price beat alert',
      description: 'Instant acknowledgement when a price beat challenge is filed.',
      subject: null,
      body: 'Hi {{name}}, we have received your price beat challenge for {{venueName}}. Our team will call you shortly.',
      variables: [
        { name: 'name', label: 'Name', required: true, example: 'Rahul' },
        { name: 'venueName', label: 'Venue name', required: true, example: 'Leela Palace Jaipur' },
      ],
      isActive: true,
      sortOrder: 2,
    },
    {
      key: 'WEDDING_OFFER_WHATSAPP',
      channel: 'WHATSAPP',
      category: 'MARKETING',
      name: 'Wedding offer broadcast',
      description: 'Seasonal wedding package promotion.',
      subject: null,
      body: 'Hi {{name}}, plan your dream wedding at {{venueName}} in {{city}} with exclusive Vomp benefits. Reply YES to know more.',
      variables: [
        { name: 'name', label: 'Name', required: true, example: 'Aditi' },
        { name: 'venueName', label: 'Venue name', required: true, example: 'Jal Mahal Lakeview Udaipur' },
        { name: 'city', label: 'City', required: true, example: 'Udaipur' },
      ],
      isActive: true,
      sortOrder: 3,
    },
    {
      key: 'NEWSLETTER_MONTHLY_EMAIL',
      channel: 'EMAIL',
      category: 'PROMOTIONAL',
      name: 'Monthly newsletter',
      description: 'Monthly venue roundup sent to newsletter subscribers.',
      subject: 'New venues and wedding ideas for {{month}}',
      body:
        '<h1>Hello {{name}},</h1><p>Here are our freshest picks for {{month}}.</p><p><a href="{{highlightUrl}}">Explore the featured venue</a></p><p style="font-size:12px;color:#64748b">You are receiving this because you subscribed to Vomp updates. <a href="{{unsubscribe_url}}">Unsubscribe</a>.</p>',
      variables: [
        { name: 'name', label: 'Name', required: true, example: 'Sneha' },
        { name: 'month', label: 'Month', required: true, example: 'January 2027' },
        { name: 'highlightUrl', label: 'Highlight URL', required: true, example: 'https://venueonmyplate.in/venues' },
      ],
      isActive: true,
      sortOrder: 4,
    },
    {
      key: 'OLD_PROMO_SMS',
      channel: 'SMS',
      category: 'PROMOTIONAL',
      name: 'Legacy promo (inactive)',
      description: 'Retired promotion kept for audit history.',
      subject: null,
      body: 'Flat 10% off on venue bookings this week at {{venueName}}. T&C apply.',
      variables: [{ name: 'venueName', label: 'Venue name', required: true, example: 'Sea Breeze Banquets Mumbai' }],
      isActive: false,
      sortOrder: 5,
    },
  ];
  const templateIds = {};
  templates.forEach((template) => {
    const templateId = id();
    templateIds[template.key] = templateId;
    db.run(
      `INSERT INTO message_templates (id, key, channel, category, name, description, subject, body, variables, is_active,
        dlt_template_id, msg91_flow_id, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      templateId,
      template.key,
      template.channel,
      template.category,
      template.name,
      template.description,
      template.subject,
      template.body,
      JSON.stringify(template.variables),
      template.isActive ? 1 : 0,
      template.dltTemplateId ?? null,
      template.sortOrder,
      now,
      now,
    );
  });

  // ── message logs ────────────────────────────────────────────────────────
  const logs = [
    ['OTP_LOGIN', 'SMS', '+919876500001', 'DELIVERED', 'admin_compose', 0, 0],
    ['OTP_LOGIN', 'SMS', '+919876500002', 'DELIVERED', 'admin_compose', -0.2, 0],
    ['OTP_LOGIN', 'SMS', '+919876500003', 'FAILED', 'admin_compose', -0.3, 0, 'DND number rejected by operator'],
    ['ENQUIRY_CONFIRMATION_EMAIL', 'EMAIL', 'priya.sharma@example.com', 'SENT', 'enquiry_autoresponder', -1, 0, null, 2],
    ['ENQUIRY_CONFIRMATION_EMAIL', 'EMAIL', 'rohit.verma@example.com', 'DELIVERED', 'enquiry_autoresponder', -2, 0, null, 2],
    ['ENQUIRY_CONFIRMATION_EMAIL', 'EMAIL', 'ananya.rao@example.com', 'BOUNCED', 'enquiry_autoresponder', -3, 0, 'Mailbox does not exist', 2],
    ['PRICE_BEAT_ALERT_SMS', 'SMS', '+919812345678', 'DELIVERED', 'price_beat', -1.5, 0],
    ['PRICE_BEAT_ALERT_SMS', 'SMS', '+919812345679', 'QUEUED', 'price_beat', -0.5, 0],
    ['WEDDING_OFFER_WHATSAPP', 'WHATSAPP', '+919900112233', 'DELIVERED', 'admin_compose', -4, 0],
    ['NEWSLETTER_MONTHLY_EMAIL', 'EMAIL', 'sneha.kulkarni@example.com', 'DELIVERED', 'newsletter', -6, 0, null, 3],
    ['NEWSLETTER_MONTHLY_EMAIL', 'EMAIL', 'vikram.singh@example.com', 'SENT', 'newsletter', -6, 0, null, 3],
    ['ENQUIRY_CONFIRMATION_EMAIL', 'EMAIL', 'bounced.user@example.com', 'BOUNCED', 'admin_compose', -7, 0, 'Hard bounce', 2],
  ];
  logs.forEach(([key, channel, recipient, status, source, days, hours, error, _tplIndex]) => {
    const template = templates.find((item) => item.key === key);
    const created = iso(days, hours);
    const sentAt = ['SENT', 'DELIVERED', 'BOUNCED'].includes(status) ? iso(days, hours + 0.01) : null;
    const deliveredAt = status === 'DELIVERED' ? iso(days, hours + 0.02) : null;
    let body = template.body;
    let subject = template.subject;
    if (Array.isArray(template.variables)) {
      for (const v of template.variables) {
        body = body.replaceAll(`{{${v.name}}}`, v.example ?? '');
        if (subject) subject = subject.replaceAll(`{{${v.name}}}`, v.example ?? '');
      }
    }
    body = body.replaceAll('{{unsubscribe_url}}', 'https://venueonmyplate.in/unsubscribe?token=demo');
    db.run(
      `INSERT INTO message_logs (id, template_key, channel, recipient, provider_message_id, status, error_message, source, metadata, sent_at, delivered_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(),
      key,
      channel,
      recipient,
      ['SENT', 'DELIVERED', 'BOUNCED'].includes(status) ? `demo-${crypto.randomBytes(4).toString('hex')}` : null,
      status,
      error ?? null,
      source,
      JSON.stringify({ renderedSubject: subject, previewBody: body.slice(0, 300), channel }),
      sentAt,
      deliveredAt,
      created,
      iso(days, hours + 0.03),
    );
  });

  // ── campaign links ──────────────────────────────────────────────────────
  const campaignRows = [
    ['lead', 'instagram', 'paid_social', 'jaipur-wedding-jan', 'jaipur', 'venues', null, 1],
    ['shortlist', 'facebook', 'paid_social', 'udaipur-destination', 'udaipur', 'home', null, 1],
    ['contact', 'google_ads', 'paid_search', 'price-beat-search', null, 'price_beat', null, 1],
    ['lead', 'youtube', 'video_ads', 'leela-palace-tour', null, 'venue_detail', 'leela-palace-jaipur', 1],
    ['lead', 'linkedin', 'display_ads', 'corporate-q1', 'mumbai', 'venues', null, 0],
  ];
  for (const [popup, source, medium, campaign, citySlug, landingPage, venueSlug, isActive] of campaignRows) {
    const city = citySlug ? cities[citySlug] : null;
    db.run(
      `INSERT INTO campaign_links (id, popup, utm_source, utm_medium, utm_campaign, city_id, landing_page, venue_slug, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(),
      popup,
      source,
      medium,
      campaign,
      city?.id ?? null,
      landingPage,
      venueSlug,
      isActive,
      iso(-10),
      iso(-1),
    );
  }

  // ── contact offices ─────────────────────────────────────────────────────
  const offices = [
    {
      country_code: 'in', title: 'Jaipur Head Office', office_type_label: 'Head office',
      description: 'Visit us for a free venue shortlist consultation over a cup of chai.',
      address_line1: '3rd Floor, Crystal Court, C-Scheme', address_line2: 'Ashok Marg',
      city: 'Jaipur', state: 'Rajasthan', postal_code: '302001', country: 'India',
      phone: '+919462460555', map_url: 'https://maps.google.com/?q=C-Scheme+Jaipur', sort_order: 0, is_featured: 1, is_active: 1,
    },
    {
      country_code: 'in', title: 'Udaipur Experience Lounge', office_type_label: 'Experience lounge',
      description: 'Destination wedding planning desk near Fatehsagar lake.',
      address_line1: '27 Fatehsagar Link Road', address_line2: 'Near Lake Palace View Point',
      city: 'Udaipur', state: 'Rajasthan', postal_code: '313001', country: 'India',
      phone: '+919462460556', map_url: 'https://maps.google.com/?q=Fatehsagar+Udaipur', sort_order: 1, is_featured: 0, is_active: 1,
    },
    {
      country_code: 'in', title: 'Mumbai Partner Desk', office_type_label: 'Partner desk',
      description: 'Dedicated support for Mumbai wedding planners and venue partners.',
      address_line1: '402 Trade View, Hill Road', address_line2: 'Bandra West',
      city: 'Mumbai', state: 'Maharashtra', postal_code: '400050', country: 'India',
      phone: '+919462460557', map_url: null, sort_order: 2, is_featured: 0, is_active: 1,
    },
    {
      country_code: 'in', title: 'Bengaluru Support Hub', office_type_label: 'Support hub',
      description: 'South India operations and partner onboarding team.',
      address_line1: '17 Prestige Tower, Whitefield Main Road', address_line2: null,
      city: 'Bengaluru', state: 'Karnataka', postal_code: '560066', country: 'India',
      phone: null, map_url: null, sort_order: 3, is_featured: 0, is_active: 1,
    },
  ];
  for (const office of offices) {
    db.run(
      `INSERT INTO contact_offices (id, country_code, title, office_type_label, description, address_line1, address_line2,
        city, state, postal_code, country, phone, map_url, sort_order, is_featured, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(),
      office.country_code,
      office.title,
      office.office_type_label,
      office.description,
      office.address_line1,
      office.address_line2,
      office.city,
      office.state,
      office.postal_code,
      office.country,
      office.phone,
      office.map_url,
      office.sort_order,
      office.is_featured,
      office.is_active,
      now,
      now,
    );
  }

  // ── footer popular cities ───────────────────────────────────────────────
  ['jaipur', 'udaipur', 'mumbai', 'new-delhi', 'bengaluru', 'goa', 'jodhpur', 'dubai'].forEach(
    (citySlug, index) => {
      db.run(
        'INSERT INTO footer_popular_cities (id, city_id, sort_order) VALUES (?, ?, ?)',
        id(),
        cities[citySlug].id,
        index * 2,
      );
    },
  );

  // ── i18n ────────────────────────────────────────────────────────────────
  const translations = [
    ['p.home.hero.title', 'Homepage hero title', 'Claim the Venue Your Love Story Deserves — Opulent, Unforgettable, Incomparable', 'अपने खास दिन के लिए परफेक्ट वेन्यू बुक करें'],
    ['p.home.hero.cta', 'Homepage hero CTA', 'Find venues', 'वेन्यू खोजें'],
    ['p.nav.venues', 'Navigation: Venues', 'Venues', 'वेन्यू'],
    ['p.nav.priceBeat', 'Navigation: Price beat', 'Price Beat Challenge', 'प्राइस बीट चैलेंज'],
    ['p.nav.contact', 'Navigation: Contact', 'Contact us', 'संपर्क करें'],
    ['p.footer.tagline', 'Footer tagline', 'India’s smartest way to shortlist wedding venues.', 'वेडिंग वेन्यू चुनने का स्मार्ट तरीका।'],
    ['p.footer.newsletter.title', 'Footer newsletter title', 'Get venue deals in your inbox', 'वेन्यू डील्स पाएं अपने इनबॉक्स में'],
    ['p.footer.newsletter.cta', 'Footer newsletter button', 'Subscribe', 'सब्सक्राइब करें'],
    ['p.footer.popularCities', 'Footer popular cities heading', 'Popular cities', 'लोकप्रिय शहर'],
    ['p.enquiry.title', 'Enquiry modal title', 'Tell us about your event', 'अपने इवेंट के बारे में बताएं'],
    ['p.enquiry.submit', 'Enquiry submit button', 'Get best price', 'सबसे अच्छी कीमत पाएं'],
    ['p.priceBeat.title', 'Price beat challenge title', 'Found a lower price? We’ll beat it.', 'कम कीमत मिली? हम उसे हराएंगे।'],
    ['p.priceBeat.upload', 'Price beat upload label', 'Upload competitor quotation', 'प्रतिस्पर्धी कोटेशन अपलोड करें'],
    ['p.unsubscribe.title', 'Unsubscribe page title', 'Manage your email preferences', 'अपनी ईमेल प्राथमिकताएं प्रबंधित करें'],
    ['p.common.loading', 'Loading label', 'Loading…', 'लोड हो रहा है…'],
    ['p.common.retry', 'Retry button', 'Try again', 'फिर कोशिश करें'],
    ['p.seo.home.title', 'Homepage SEO title', 'VenueOnMyPlate — Wedding venues & price beat', 'VenueOnMyPlate — वेडिंग वेन्यू और प्राइस बीट'],
  ];
  for (const [key, label, en, hi] of translations) {
    db.run(
      'INSERT INTO i18n_keys (key, admin_label, created_at, updated_at) VALUES (?, ?, ?, ?)',
      key,
      label,
      now,
      now,
    );
    db.run(
      'INSERT INTO i18n_translations (key, locale, value, active, updated_at) VALUES (?, ?, ?, 1, ?)',
      key,
      'en',
      en,
      now,
    );
    db.run(
      'INSERT INTO i18n_translations (key, locale, value, active, updated_at) VALUES (?, ?, ?, 1, ?)',
      key,
      'hi',
      hi,
      now,
    );
  }
  // A couple of keys that are still waiting for Hindi copy / inactive.
  for (const [key, label, en] of [
    ['p.seo.venues.title', 'Venues listing SEO title', 'Wedding venues on VenueOnMyPlate'],
    ['p.seo.venues.description', 'Venues listing SEO description', 'Browse curated wedding venues across India.'],
  ]) {
    db.run('INSERT INTO i18n_keys (key, admin_label, created_at, updated_at) VALUES (?, ?, ?, ?)', key, label, now, now);
    db.run(
      'INSERT INTO i18n_translations (key, locale, value, active, updated_at) VALUES (?, ?, ?, 1, ?)',
      key,
      'en',
      en,
      now,
    );
  }
  db.run('INSERT INTO i18n_keys (key, admin_label, created_at, updated_at) VALUES (?, ?, ?, ?)', 'p.legacy.banner', 'Legacy banner (inactive)', now, now);
  db.run(
    'INSERT INTO i18n_translations (key, locale, value, active, updated_at) VALUES (?, ?, ?, 0, ?)',
    'p.legacy.banner',
    'en',
    'Legacy monsoon offer',
    now,
  );

  // ── subscribers ─────────────────────────────────────────────────────────
  const subscriberStatuses = ['SUBSCRIBED', 'SUBSCRIBED', 'SUBSCRIBED', 'SUBSCRIBED', 'SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED', 'SUPPRESSED'];
  const subscriberSeeds = [
    ['priya.sharma@example.com', 'Priya Sharma', 'Jaipur', '+919876543210', 'footer', 'SUBSCRIBED'],
    ['rohit.verma@example.com', 'Rohit Verma', 'Mumbai', '+919876543211', 'footer', 'SUBSCRIBED'],
    ['ananya.rao@example.com', 'Ananya Rao', 'Bengaluru', '+919876543212', 'popup', 'SUBSCRIBED'],
    ['sneha.kulkarni@example.com', 'Sneha Kulkarni', 'Pune', '+919876543213', 'popup', 'SUBSCRIBED'],
    ['arjun.mehta@example.com', 'Arjun Mehta', 'New Delhi', '+919876543214', 'price_beat', 'SUBSCRIBED'],
    ['kavya.iyer@example.com', 'Kavya Iyer', 'Goa', '+919876543215', 'footer', 'SUBSCRIBED'],
    ['vikram.singh@example.com', 'Vikram Singh', 'Jodhpur', null, 'footer', 'UNSUBSCRIBED'],
    ['bounced.user@example.com', 'Bounced User', 'Udaipur', null, 'popup', 'BOUNCED'],
    ['suppressed.user@example.com', 'Suppressed User', 'Dubai', null, 'import', 'SUPPRESSED'],
  ];
  void subscriberStatuses;
  subscriberSeeds.forEach(([email, name, city, phone, source, status], index) => {
    const subscribedAt = iso(-30 + index * 2);
    const unsubscribed = status === 'UNSUBSCRIBED';
    db.run(
      `INSERT INTO subscribers (id, email, name, city, phone, source, status, consent_at, subscribed_at, unsubscribed_at,
        unsubscribe_reason, unsubscribe_feedback, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id(),
      email,
      name,
      city,
      phone,
      source,
      status,
      subscribedAt,
      subscribedAt,
      unsubscribed ? iso(-3) : null,
      unsubscribed ? 'TOO_FREQUENT' : null,
      unsubscribed ? 'Two emails a week is a bit much for me.' : null,
      subscribedAt,
      unsubscribed ? iso(-3) : subscribedAt,
    );
  });

  // ── enquiries ───────────────────────────────────────────────────────────
  const quotationKey = 'seed/price-beat-quotation-sample.pdf';
  const quotationPath = path.join(config.uploadsDir, quotationKey);
  fs.mkdirSync(path.dirname(quotationPath), { recursive: true });
  if (!fs.existsSync(quotationPath)) {
    fs.writeFileSync(
      quotationPath,
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 62>>stream\nBT /F1 14 Tf 24 90 Td (Sample competitor quotation) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
      'latin1',
    );
  }

  const enquirySeeds = [
    {
      source: 'QUICK_QUOTE', name: 'Priya Sharma', mobile: '+919876543210', email: 'priya.sharma@example.com',
      marketingConsent: true, city: 'Jaipur', venueId: venueIds['leela-palace-jaipur'], venueName: 'Leela Palace Jaipur',
      eventType: 'Wedding', eventDate: dateOnly(45), eventDateEnd: dateOnly(47), preferredTimeWindow: 'EVENING',
      localityPreference: 'Vaishali Nagar', venueTypePreference: 'Palace', roomsRequired: 40, foodPreference: 'Veg & non-veg',
      budgetRangeLabel: '₹20 – 30 lakh', guestCount: 450, message: 'Looking for a palace wedding with 40 guest rooms and a poolside sangeet.',
      pagePath: '/venues/palace/jaipur', status: 'NEW', createdAt: iso(0, -2),
      context: { currentVenueId: venueIds['leela-palace-jaipur'], currentVenueSlug: 'leela-palace-jaipur', currentVenueCity: 'Jaipur', currentVenueLocality: 'Vaishali Nagar', budgetRange: '20-30L', sourcePage: '/venues/leela-palace-jaipur' },
    },
    {
      source: 'VENUE_DETAIL_QUOTE', name: 'Rohit Verma', mobile: '+919812345678', email: 'rohit.verma@example.com',
      marketingConsent: false, city: 'Udaipur', venueId: venueIds['jal-mahal-udaipur'], venueName: 'Jal Mahal Lakeview Udaipur',
      eventType: 'Engagement', eventDate: dateOnly(30), preferredTimeWindow: 'EVENING', guestCount: 120,
      foodPreference: 'Veg & non-veg', budgetRangeLabel: '₹8 – 12 lakh', message: 'Need a lake-facing lawn for an evening engagement.',
      pagePath: '/venue/jal-mahal-udaipur', status: 'CONTACTED', createdAt: iso(-1, -4),
      adminNotes: 'Spoke to Rohit — wants a site visit on Saturday.', lastActionBy: admin?.id,
      context: { currentVenueId: venueIds['jal-mahal-udaipur'], currentVenueSlug: 'jal-mahal-udaipur', currentVenueCity: 'Udaipur', guests: 120 },
    },
    {
      source: 'PRICE_BEAT_CHALLENGE', name: 'Ananya Rao', mobile: '+919900123456', email: 'ananya.rao@example.com',
      marketingConsent: true, city: 'Bengaluru', venueId: venueIds['aravali-banjara-farmhouse-bengaluru'], venueName: 'Aravali Banjara Farmhouse Bengaluru',
      eventType: 'Birthday', eventDate: dateOnly(21), guestCount: 180, budgetRangeLabel: '₹3 – 5 lakh',
      message: 'Competitor quoted a lower per-plate price for the same date.', pagePath: '/price-beat-challenge',
      status: 'QUALIFIED', createdAt: iso(-2, -1), adminNotes: 'Valid competitor quote received. Negotiating with venue.', lastActionBy: admin?.id,
      isCampaignLead: true, campaignSource: 'google_ads', campaignMedium: 'paid_search', campaignName: 'price-beat-search',
      context: { competitorName: 'Royal Gardens', competitorQuote: '₹1,250 per plate', submittedFrom: '/price-beat-challenge' },
    },
    {
      source: 'VENUE_PARTNER', name: 'Karan Malhotra', mobile: '+919811112233', email: 'karan.malhotra@example.com',
      marketingConsent: false, city: 'Mumbai', venueId: venueIds['sea-breeze-banquets-mumbai'], venueName: 'Sea Breeze Banquets Mumbai',
      eventType: 'Corporate', eventDate: dateOnly(60), preferredTimeWindow: 'FULL_DAY', roomsRequired: 0, guestCount: 300,
      budgetRangeLabel: '₹6 – 9 lakh', message: 'Annual sales conference with award dinner.', pagePath: '/venues/sea-breeze-banquets-mumbai',
      status: 'CLOSED', createdAt: iso(-6, -3), adminNotes: 'Booked directly with venue. Closing lead.', lastActionBy: admin?.id,
      context: { company: 'Northwind Tech', gstRequired: true },
    },
    {
      source: 'CONTACT', name: 'Meera Nair', mobile: '+919833344455', email: 'meera.nair@example.com',
      marketingConsent: false, city: 'Kochi', eventType: 'Anniversary', guestCount: 60,
      message: 'Just exploring options, not sure about the city yet.', pagePath: '/contact', status: 'SPAM', createdAt: iso(-8),
      adminNotes: 'Test submission.', context: {},
    },
    {
      source: 'VENUE_DETAIL_QUOTE', name: 'Aditya Kapoor', mobile: '+919877766655', email: 'aditya.kapoor@example.com',
      city: 'Goa', venueId: venueIds['candolim-sands-goa'], venueName: 'Candolim Sands Goa', eventType: 'Wedding',
      eventDate: dateOnly(90), eventDateEnd: dateOnly(92), preferredTimeWindow: 'FLEXIBLE', venueTypePreference: 'Resort',
      roomsRequired: 60, guestCount: 320, foodPreference: 'Veg & non-veg', budgetRangeLabel: '₹25 – 40 lakh',
      message: 'Destination wedding for 320 guests with beach sundowner.', pagePath: '/venue/candolim-sands-goa',
      status: 'QUALIFIED', createdAt: iso(-3, -5), adminNotes: 'High-intent destination wedding lead.', lastActionBy: admin?.id,
      isCampaignLead: true, campaignLinkId: null, campaignSource: 'instagram', campaignMedium: 'paid_social',
      campaignName: 'goa-beach-weddings', campaignCity: 'Goa',
      context: { currentVenueId: venueIds['candolim-sands-goa'], currentVenueSlug: 'candolim-sands-goa', currentVenueCity: 'Goa' },
    },
    {
      source: 'QUICK_QUOTE', name: 'Simran Kaur', mobile: '+919855544433', email: 'simran.kaur@example.com',
      marketingConsent: true, city: 'New Delhi', eventType: 'Wedding', eventDate: dateOnly(75), guestCount: 700,
      foodPreference: 'Pure veg', budgetRangeLabel: '₹30 – 45 lakh', message: 'Need a large banquet in central Delhi for a winter wedding.',
      pagePath: '/venues', status: 'NEW', createdAt: iso(0, -1), context: { budgetRange: '30-45L' },
    },
    {
      source: 'PRICE_BEAT_CHALLENGE', name: 'Kabir Sethi', mobile: '+919866677788', email: 'kabir.sethi@example.com',
      marketingConsent: true, city: 'Jaipur', venueId: venueIds['marudhar-resort-jodhpur'], venueName: 'Marudhar Desert Resort Jodhpur',
      eventType: 'Wedding', eventDate: dateOnly(50), guestCount: 250, message: 'Have a quote from another Jodhpur resort, can you beat it?',
      pagePath: '/price-beat-challenge', status: 'NEW', createdAt: iso(-0.5, -3),
      context: { competitorName: 'Fort View Resort', competitorQuote: '₹1,650 per plate' },
    },
    {
      source: 'VENUE_PARTNER', name: 'Neha Gupta', mobile: '+919822233344', email: 'neha.gupta@example.com',
      marketingConsent: true, city: 'Jaipur', venueId: venueIds['leela-palace-jaipur'], venueName: 'Leela Palace Jaipur',
      eventType: 'Wedding', eventDate: dateOnly(100), guestCount: 500, budgetRangeLabel: '₹25 – 35 lakh',
      status: 'NEW', createdAt: iso(-0.1, -1), context: { partnerName: 'Shubh Weddings', referenceId: 'SW-2026-118' },
    },
  ];

  enquirySeeds.forEach((item, index) => {
    const enquiryId = id();
    const created = item.createdAt;
    db.run(
      `INSERT INTO enquiries (id, source, name, mobile, email, marketing_consent, city, venue_id, venue_name, event_type,
        event_date, event_date_end, preferred_time_window, locality_preference, venue_type_preference, rooms_required,
        food_preference, budget_range_label, guest_count, message, page_path, context, status, is_campaign_lead,
        campaign_link_id, campaign_source, campaign_medium, campaign_name, campaign_city, admin_notes, last_action_by,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      enquiryId,
      item.source,
      item.name,
      item.mobile,
      item.email ?? null,
      item.marketingConsent === undefined ? null : item.marketingConsent ? 1 : 0,
      item.city ?? null,
      item.venueId ?? null,
      item.venueName ?? null,
      item.eventType ?? null,
      item.eventDate ?? null,
      item.eventDateEnd ?? null,
      item.preferredTimeWindow ?? null,
      item.localityPreference ?? null,
      item.venueTypePreference ?? null,
      item.roomsRequired ?? null,
      item.foodPreference ?? null,
      item.budgetRangeLabel ?? null,
      item.guestCount ?? null,
      item.message ?? null,
      item.pagePath ?? null,
      JSON.stringify(item.context ?? {}),
      item.status,
      item.isCampaignLead ? 1 : 0,
      item.campaignLinkId ?? null,
      item.campaignSource ?? null,
      item.campaignMedium ?? null,
      item.campaignName ?? null,
      item.campaignCity ?? null,
      item.adminNotes ?? null,
      item.lastActionBy ?? null,
      created,
      iso(-0.01, index),
    );
    if (item.source === 'PRICE_BEAT_CHALLENGE') {
      const fileName = `competitor-quotation-${index}.pdf`;
      fs.copyFileSync(quotationPath, path.join(config.uploadsDir, `seed/quotation-${index}.pdf`));
      db.run(
        `INSERT INTO enquiry_attachments (id, enquiry_id, kind, file_name, content_type, size_bytes, storage_key, created_at)
         VALUES (?, ?, 'PRICE_BEAT_QUOTATION', ?, 'application/pdf', ?, ?, ?)`,
        id(),
        enquiryId,
        fileName,
        fs.statSync(quotationPath).size,
        `seed/quotation-${index}.pdf`,
        created,
      );
    }
  });

  // A couple of pre-generated suggestions for the first enquiry.
  const firstEnquiry = db.get('SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 1');
  if (firstEnquiry) {
    const top = db.get("SELECT * FROM venues WHERE status = 'PUBLISHED' ORDER BY rating DESC LIMIT 1");
    if (top) {
      db.run(
        `INSERT INTO enquiry_suggestions (id, enquiry_id, venue_id, score, reasons, sort_order, status, created_at, updated_at)
         VALUES (?, ?, ?, 86, ?, 0, 'SUGGESTED', ?, ?)`,
        id(),
        firstEnquiry.id,
        top.id,
        JSON.stringify(['Same city', 'Capacity fits 700 guests', 'Top rated venue']),
        now,
        now,
      );
    }
  }

  // ── visitor location sessions ───────────────────────────────────────────
  db.run(
    `INSERT INTO visitor_location_sessions (session_id, country_code, city, state, locality, latitude, longitude, source, user_id, updated_at)
     VALUES (?, 'in', 'Jaipur', 'Rajasthan', 'Vaishali Nagar', 26.9124, 75.7873, 'MANUAL', NULL, ?)`,
    'demo-session-jaipur-0001',
    now,
  );

  // ── audit log ───────────────────────────────────────────────────────────
  const auditSeeds = [
    ['admin.login', 'admin', admin?.id, 'Admin signed in', -8],
    ['settings.update', 'settings', null, 'Settings updated', -7],
    ['venue.create', 'venue', venueIds['leela-palace-jaipur'], 'Venue created', -6],
    ['venue.update', 'venue', venueIds['leela-palace-jaipur'], 'Venue updated', -5],
    ['venue.publish', 'venue', venueIds['leela-palace-jaipur'], 'Venue published', -4],
    ['enquiry.transition', 'enquiry', null, 'Enquiry status changed', -3],
    ['venue.media.upload', 'venue', venueIds['jal-mahal-udaipur'], 'Venue media uploaded', -2],
    ['venue.media.cover', 'venue', venueIds['candolim-sands-goa'], 'Venue cover updated', -1],
  ];
  auditSeeds.forEach(([action, entityType, entityId, actorName, days]) => {
    db.run(
      `INSERT INTO audit_log (id, action, actor_id, actor_name, entity_type, entity_id, ip_address, status_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 200, ?)`,
      id(),
      action,
      admin?.id ?? null,
      actorName,
      entityType,
      entityId,
      '127.0.0.1',
      iso(days, -2),
    );
  });

  logger.log?.('[seed] demo data seeded (venues, filters, locations, templates, enquiries, subscribers, settings)');
}

/**
 * One-time content migrations for databases seeded by older builds.
 * Keep these idempotent: they run on every server start.
 */
export function applyContentMigrations(db) {
  const now = nowIso();

  // Older seeds shipped an outdated homepage hero title. Replace it when it
  // still matches that old seed value so intentional admin edits are kept.
  db.run(
    `UPDATE i18n_translations
        SET value = ?, updated_at = ?
      WHERE key = 'p.home.hero.title'
        AND locale = 'en'
        AND value = ?`,
    'Claim the Venue Your Love Story Deserves — Opulent, Unforgettable, Incomparable',
    now,
    'Book the perfect venue for your big day',
  );

  // Older seeds defaulted the footer support address to a demo Jaipur address,
  // which adds an extra location block to the public footer. Clear only that
  // old seed default so custom admin addresses are preserved.
  const addressRow = db.get("SELECT value FROM settings WHERE key = 'support.address'");
  if (addressRow && decodeSettingValue(addressRow.value, null) === 'C-Scheme, Jaipur, Rajasthan 302001') {
    db.run("UPDATE settings SET value = 'null', updated_at = ? WHERE key = 'support.address'", now);
  }

  // The website only talks to the new VOMP API origin.
  const apiRow = db.get("SELECT key FROM settings WHERE key = 'website.apiBaseUrl'");
  if (apiRow) {
    db.run(
      "UPDATE settings SET value = ?, updated_at = ? WHERE key = 'website.apiBaseUrl'",
      JSON.stringify(WEBSITE_API_BASE_URL),
      now,
    );
  } else {
    db.run(
      "INSERT INTO settings (key, value, updated_at) VALUES ('website.apiBaseUrl', ?, ?)",
      JSON.stringify(WEBSITE_API_BASE_URL),
      now,
    );
  }

  // Older seeds stored the reels section title with raw <span> HTML, which the
  // website escaped and rendered literally. Normalize only that exact old value.
  const reelsTitleRow = db.get("SELECT value FROM settings WHERE key = 'reels.sectionTitle'");
  if (
    reelsTitleRow &&
    decodeSettingValue(reelsTitleRow.value, null) === 'A Glimpse of <span>Venue On My Plate</span>'
  ) {
    db.run(
      "UPDATE settings SET value = ?, updated_at = ? WHERE key = 'reels.sectionTitle'",
      JSON.stringify('A Glimpse of Venue On My Plate'),
      now,
    );
  }
}

export function seedDatabase(db, config, logger = console) {
  seedAdminUser(db, config, logger);
  seedSettings(db);
  if (config.seedDemoData) seedDemoData(db, config, logger);
  applyContentMigrations(db);
}
