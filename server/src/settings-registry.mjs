// Canonical registry of admin-editable settings (mirrors AdminSettingKey in @vomp/types).

export const WEBSITE_API_BASE_URL = 'https://dev.api.venueonmyplate.com';

export const SETTINGS_REGISTRY = [
  {
    key: 'home.ownerSectionVisible',
    label: 'Homepage owner section',
    description: 'Show the founder / owner story section on the public homepage.',
    group: 'Website',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'website.apiBaseUrl',
    label: 'Website API source URL',
    description: `Public API origin the website reads data from. Fixed to ${WEBSITE_API_BASE_URL}.`,
    group: 'Website',
    type: 'string',
    public: true,
    default: WEBSITE_API_BASE_URL,
  },
  {
    key: 'reels.sectionVisible',
    label: 'Reels section visible',
    description: 'Show the reels section on the public homepage.',
    group: 'Reels',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'reels.sectionTitle',
    label: 'Reels section title',
    description: 'Heading shown above the reels section on the homepage.',
    group: 'Reels',
    type: 'string',
    public: true,
    default: 'A Glimpse of <span>Venue On My Plate</span>',
  },
  {
    key: 'reels.sectionSubtitle',
    label: 'Reels section subtitle',
    description: 'Supporting sentence shown below the reels heading.',
    group: 'Reels',
    type: 'string',
    public: true,
    default: 'Explore venue insights, destination celebrations and beautiful places through real videos from Venue On My Plate.',
  },
  {
    key: 'enquiry.teamWhatsApp',
    label: 'Enquiry team WhatsApp',
    description: 'WhatsApp number that receives new enquiry alerts and powers click-to-chat.',
    group: 'Contact',
    type: 'string',
    public: false,
    default: '919462460555',
  },
  {
    key: 'support.phone',
    label: 'Support phone',
    description: 'Phone number shown in the website footer and contact pages.',
    group: 'Contact',
    type: 'string',
    public: true,
    default: '+91 94624 60555',
  },
  {
    key: 'support.email',
    label: 'Support email',
    description: 'Email address shown on the website for customer support.',
    group: 'Contact',
    type: 'string',
    public: true,
    default: 'hello@venueonmyplate.in',
  },
  {
    key: 'support.address',
    label: 'Support address',
    description: 'Postal address shown in the website footer. Leave empty to hide it.',
    group: 'Contact',
    type: 'string',
    public: true,
    default: null,
  },
  {
    key: 'support.whatsappMessage',
    label: 'Support WhatsApp message',
    description: 'Prefilled message for WhatsApp click-to-chat buttons.',
    group: 'Contact',
    type: 'string',
    public: true,
    default: 'Hi Vomp team, I need help planning my event.',
  },
  {
    key: 'campaign.instagramUrl',
    label: 'Instagram ad landing URL',
    description: 'Default landing URL for Instagram ad campaigns.',
    group: 'Campaign links',
    type: 'string',
    public: false,
    default: null,
  },
  {
    key: 'campaign.facebookUrl',
    label: 'Facebook ad landing URL',
    description: 'Default landing URL for Facebook ad campaigns.',
    group: 'Campaign links',
    type: 'string',
    public: false,
    default: null,
  },
  {
    key: 'campaign.googleAdsUrl',
    label: 'Google Ads landing URL',
    description: 'Default landing URL for Google Ads campaigns.',
    group: 'Campaign links',
    type: 'string',
    public: false,
    default: null,
  },
  {
    key: 'campaign.youtubeUrl',
    label: 'YouTube ad landing URL',
    description: 'Default landing URL for YouTube ad campaigns.',
    group: 'Campaign links',
    type: 'string',
    public: false,
    default: null,
  },
  {
    key: 'campaign.linkedinUrl',
    label: 'LinkedIn ad landing URL',
    description: 'Default landing URL for LinkedIn ad campaigns.',
    group: 'Campaign links',
    type: 'string',
    public: false,
    default: null,
  },
  {
    key: 'tracking.gtm.enabled',
    label: 'Google Tag Manager',
    description: 'Load the Google Tag Manager container on the public website.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.gtm.containerId',
    label: 'GTM container ID',
    description: 'Google Tag Manager container ID such as GTM-XXXXXXX.',
    group: 'Tracking',
    type: 'string',
    public: true,
    default: null,
  },
  {
    key: 'tracking.ga4.enabled',
    label: 'Google Analytics 4',
    description: 'Send page views and events to GA4.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.ga4.measurementId',
    label: 'GA4 measurement ID',
    description: 'GA4 measurement ID such as G-XXXXXXXXXX.',
    group: 'Tracking',
    type: 'string',
    public: true,
    default: null,
  },
  {
    key: 'tracking.metaPixel.enabled',
    label: 'Meta Pixel',
    description: 'Load the Meta Pixel on the public website.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.metaPixel.pixelId',
    label: 'Meta Pixel ID',
    description: 'Numeric Meta Pixel ID.',
    group: 'Tracking',
    type: 'string',
    public: true,
    default: null,
  },
  {
    key: 'tracking.events.pageView',
    label: 'Track page views',
    description: 'Send page view events to the configured tracking destinations.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.events.lead',
    label: 'Track lead submissions',
    description: 'Send lead events when an enquiry form is submitted.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.events.subscribe',
    label: 'Track newsletter subscriptions',
    description: 'Send events when a visitor subscribes to the newsletter.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.events.venueView',
    label: 'Track venue views',
    description: 'Send events when a venue detail page is viewed.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'tracking.events.search',
    label: 'Track searches',
    description: 'Send events when a visitor searches or applies filters.',
    group: 'Tracking',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'seo.googleSiteVerification',
    label: 'Google site verification',
    description: 'Verification meta tag value for Google Search Console.',
    group: 'SEO',
    type: 'string',
    public: true,
    default: null,
  },
  {
    key: 'operational.leadCaptureEnabled',
    label: 'Lead capture enabled',
    description: 'Allow public enquiry and quote forms to submit new leads.',
    group: 'Operations',
    type: 'boolean',
    public: true,
    default: true,
  },
  {
    key: 'operational.enquiryEmailsEnabled',
    label: 'Enquiry notification emails',
    description: 'Send internal alert emails to the enquiry team for new leads.',
    group: 'Operations',
    type: 'boolean',
    public: false,
    default: true,
  },
];

export const SETTINGS_BY_KEY = new Map(SETTINGS_REGISTRY.map((entry) => [entry.key, entry]));

const SETTING_PATTERNS = {
  'tracking.gtm.containerId': {
    pattern: /^GTM-[A-Z0-9]{4,}$/,
    message: 'Use a Google Tag Manager container ID such as GTM-XXXXXXX.',
  },
  'tracking.ga4.measurementId': {
    pattern: /^G-[A-Z0-9]{6,}$/,
    message: 'Use a GA4 measurement ID such as G-XXXXXXXXXX.',
  },
  'tracking.metaPixel.pixelId': {
    pattern: /^\d{8,20}$/,
    message: 'Use the numeric Meta Pixel ID.',
  },
  'support.email': {
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    message: 'Enter a valid support email address.',
  },
  'campaign.instagramUrl': { url: true },
  'campaign.facebookUrl': { url: true },
  'campaign.googleAdsUrl': { url: true },
  'campaign.youtubeUrl': { url: true },
  'campaign.linkedinUrl': { url: true },
  'website.apiBaseUrl': { apiOrigin: true },
};

/**
 * Validate one setting entry. Returns `{ ok: true, value }` or `{ ok: false, message }`.
 */
export function validateSettingValue(key, rawValue) {
  const entry = SETTINGS_BY_KEY.get(key);
  if (!entry) return { ok: false, message: 'Unknown setting key.' };

  if (entry.type === 'boolean') {
    if (typeof rawValue !== 'boolean') return { ok: false, message: 'Value must be true or false.' };
    return { ok: true, value: rawValue };
  }

  if (key === 'website.apiBaseUrl') {
    if (rawValue === null || rawValue === '') return { ok: true, value: WEBSITE_API_BASE_URL };
    if (typeof rawValue !== 'string') return { ok: false, message: 'Value must be text or null.' };
    const normalized = rawValue.trim().replace(/\/+$/, '');
    if (normalized && normalized !== WEBSITE_API_BASE_URL) {
      return {
        ok: false,
        message: `The website API origin is fixed to ${WEBSITE_API_BASE_URL}.`,
      };
    }
    return { ok: true, value: WEBSITE_API_BASE_URL };
  }

  if (rawValue !== null && typeof rawValue !== 'string') {
    return { ok: false, message: 'Value must be text or null.' };
  }
  if (rawValue === null) return { ok: true, value: null };
  const text = rawValue.trim();
  if (text.length === 0) return { ok: true, value: null };
  if (text.length > 2000) return { ok: false, message: 'Value is too long.' };

  const rule = SETTING_PATTERNS[key];
  if (rule?.pattern && !rule.pattern.test(text)) {
    return { ok: false, message: rule.message };
  }
  if (rule?.url) {
    try {
      const url = new URL(text);
      if (!['http:', 'https:'].includes(url.protocol)) {
        return { ok: false, message: 'Enter a valid http(s) URL.' };
      }
    } catch {
      return { ok: false, message: 'Enter a valid http(s) URL.' };
    }
  }
  if (rule?.apiOrigin) {
    try {
      const url = new URL(text);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        return { ok: false, message: 'Use a full http(s) origin only (no path, query, hash, or credentials).' };
      }
      // normalize to origin (no trailing slash)
      return { ok: true, value: url.origin };
    } catch {
      return { ok: false, message: 'Enter a valid http(s) URL.' };
    }
  }
  return { ok: true, value: text };
}

export function decodeSettingValue(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function readSettingsMap(db) {
  const rows = db.all('SELECT key, value FROM settings');
  const map = {};
  for (const entry of SETTINGS_REGISTRY) map[entry.key] = entry.default;
  for (const row of rows) {
    if (SETTINGS_BY_KEY.has(row.key)) {
      map[row.key] = decodeSettingValue(row.value, SETTINGS_BY_KEY.get(row.key).default);
    }
  }
  return map;
}
