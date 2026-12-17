// Developed by Builtify.

export interface RouteMeta {
  title: string;
  description: string;
  eyebrow: string;
}

const routeMetaEntries: Array<{ match: RegExp; meta: RouteMeta }> = [
  {
    match: /^\/$/,
    meta: {
      eyebrow: 'Overview',
      title: 'Operations dashboard',
      description: 'Daily visibility into venues, leads, and operator activity.',
    },
  },
  {
    match: /^\/venues$/,
    meta: {
      eyebrow: 'Venue operations',
      title: 'Venue inventory',
      description: 'Search, review, and maintain the live venue catalog.',
    },
  },
  {
    match: /^\/destinations$/,
    meta: {
      eyebrow: 'Venue operations',
      title: 'Destinations',
      description: 'Cities and states grouped automatically from the venue catalogue and published on the public destinations directory.',
    },
  },
  {
    match: /^\/venues\/import$/,
    meta: {
      eyebrow: 'Venue operations',
      title: 'Bulk import venues',
      description: 'Preview a CSV, remove unwanted rows, and import only sanitized venue records.',
    },
  },
  {
    match: /^\/venues\/new$/,
    meta: {
      eyebrow: 'Venue operations',
      title: 'Create venue',
      description: 'Add a new venue with the same internal workflow and approval standards.',
    },
  },
  {
    match: /^\/venues\/[^/]+$/,
    meta: {
      eyebrow: 'Venue operations',
      title: 'Edit venue',
      description: 'Update internal venue guidance, discovery metadata, and listing readiness.',
    },
  },
  {
    match: /^\/venue-filters$/,
    meta: {
      eyebrow: 'Discovery controls',
      title: 'Venue filters',
      description: 'Manage public listing filter options, icons, and quick chips.',
    },
  },
  {
    match: /^\/reels$/,
    meta: {
      eyebrow: 'Content ops',
      title: 'Reels & video stories',
      description: 'Manage the YouTube Shorts shown on the public home page and bulk import Shorts links.',
    },
  },
  {
    match: /^\/immersive-tours$/,
    meta: {
      eyebrow: 'Content ops',
      title: 'Immersive tours',
      description: 'Upload, replace, and retire the video content type used on public venue detail pages.',
    },
  },
  {
    match: /^\/locations$/,
    meta: {
      eyebrow: 'System',
      title: 'Location masters',
      description: 'Maintain the venue location hierarchy used across country, state, city, and locality selectors.',
    },
  },
  {
    match: /^\/enquiries$/,
    meta: {
      eyebrow: 'Lead operations',
      title: 'Enquiries',
      description: 'Track quote leads, contact intent, and qualification status.',
    },
  },
  {
    match: /^\/enquiries\/[^/]+$/,
    meta: {
      eyebrow: 'Lead operations',
      title: 'Enquiry review',
      description: 'Capture context, notes, and next-step disposition for every lead.',
    },
  },
  {
    match: /^\/subscribers$/,
    meta: {
      eyebrow: 'Audience',
      title: 'Subscribers',
      description: 'Manage newsletter and campaign subscribers, unsubscribe reasons, and CSV exports.',
    },
  },
  {
    match: /^\/translations$/,
    meta: {
      eyebrow: 'Content ops',
      title: 'Translation keys',
      description: 'Manage public-facing English copy from the approved i18n key store.',
    },
  },
  {
    match: /^\/audit-log$/,
    meta: {
      eyebrow: 'Governance',
      title: 'Audit log',
      description: 'Inspect operator actions, entities touched, and request outcomes.',
    },
  },
  {
    match: /^\/settings\/sql-runner$/,
    meta: {
      eyebrow: 'Super admin',
      title: 'SQL runner',
      description: 'Run guarded single-statement database queries with preview-first controls.',
    },
  },
  {
    match: /^\/settings\/website$/,
    meta: {
      eyebrow: 'System',
      title: 'Website settings',
      description: 'Manage public website visibility settings without affecting unrelated runtime controls.',
    },
  },
  {
    match: /^\/settings\/reels$/,
    meta: {
      eyebrow: 'System',
      title: 'Reel settings',
      description: 'Control public home page reels section visibility, heading, and subtitle.',
    },
  },
  {
    match: /^\/settings\/campaign-urls$/,
    meta: {
      eyebrow: 'System',
      title: 'Campaign URL settings',
      description: 'Store the public landing URL for each advertising platform.',
    },
  },
  {
    match: /^\/settings\/api-source$/,
    meta: {
      eyebrow: 'System',
      title: 'Website API source',
      description: 'Switch the public website between the new VOMP API, the legacy API, or a custom API origin.',
    },
  },
  {
    match: /^\/settings\/contact$/,
    meta: {
      eyebrow: 'System',
      title: 'Contact & WhatsApp settings',
      description: 'Maintain public support details and internal WhatsApp routing values.',
    },
  },
  {
    match: /^\/settings\/footer-offices$/,
    meta: {
      eyebrow: 'System',
      title: 'Footer & office settings',
      description: 'Curate footer popular cities and the office cards shown on the public Contact page.',
    },
  },
  {
    match: /^\/settings\/campaign-links$/,
    meta: {
      eyebrow: 'System',
      title: 'Campaign links',
      description: 'Create and manage saved campaign landing links without mixing them into the general settings form.',
    },
  },
  {
    match: /^\/settings\/tracking$/,
    meta: {
      eyebrow: 'System',
      title: 'Tracking & analytics settings',
      description: 'Control analytics runtimes, event toggles, and Search Console verification from a dedicated section.',
    },
  },
  {
    match: /^\/settings\/operations$/,
    meta: {
      eyebrow: 'System',
      title: 'Operational settings',
      description: 'Use operational live controls carefully during incidents or maintenance windows.',
    },
  },
  {
    match: /^\/settings$/,
    meta: {
      eyebrow: 'System',
      title: 'Settings',
      description: 'Choose a settings area and manage only the related runtime controls in that section.',
    },
  },
  {
    match: /^\/messaging$/,
    meta: {
      eyebrow: 'Communications',
      title: 'Messaging templates',
      description: 'Manage SMS, email, and WhatsApp templates for OTP, transactional, and marketing messages.',
    },
  },
];

const defaultMeta: RouteMeta = {
  eyebrow: 'Admin',
  title: 'Venue On My Plate admin',
  description: 'Secure internal operations workspace.',
};

export function getRouteMeta(pathname: string): RouteMeta {
  return routeMetaEntries.find((entry) => entry.match.test(pathname))?.meta ?? defaultMeta;
}
