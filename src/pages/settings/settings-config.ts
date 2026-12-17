// Developed by Builtify.

import type { AdminIconName } from '@/components/admin';

export type SettingsNavItem = {
  key:
    | 'overview'
    | 'website'
    | 'reels'
    | 'api-source'
    | 'contact'
    | 'footer-offices'
    | 'campaign-links'
    | 'campaign-urls'
    | 'tracking'
    | 'operations'
    | 'security';
  label: string;
  title: string;
  description: string;
  to: string;
  icon: AdminIconName;
};

export const WEBSITE_API_BASE_URL = 'https://dev.api.venueonmyplate.com';

export const settingsNavItems: SettingsNavItem[] = [
  {
    key: 'overview',
    label: 'Overview',
    title: 'Overview',
    description: 'See the current configuration status and jump into the right settings area.',
    to: '/settings',
    icon: 'home',
  },
  {
    key: 'website',
    label: 'Website',
    title: 'Website',
    description: 'Manage public website visibility settings such as the homepage owner section.',
    to: '/settings/website',
    icon: 'sparkles',
  },
  {
    key: 'reels',
    label: 'Reels',
    title: 'Reels',
    description:
      'Control whether the home page reels section is visible and customise its heading and subtitle.',
    to: '/settings/reels',
    icon: 'image',
  },
  {
    key: 'api-source',
    label: 'API Source',
    title: 'API Source',
    description:
      'The public website always reads its data from the new VOMP API at https://dev.api.venueonmyplate.com.',
    to: '/settings/api-source',
    icon: 'globe',
  },
  {
    key: 'contact',
    label: 'Contact & WhatsApp',
    title: 'Contact & WhatsApp',
    description: 'Configure support contacts, team WhatsApp routing, and the public WhatsApp message.',
    to: '/settings/contact',
    icon: 'phone',
  },
  {
    key: 'footer-offices',
    label: 'Footer & Offices',
    title: 'Footer & Offices',
    description: 'Curate footer popular cities and manage office location cards shown on the public site.',
    to: '/settings/footer-offices',
    icon: 'building',
  },
  {
    key: 'campaign-links',
    label: 'Campaign Links',
    title: 'Campaign Links',
    description: 'Build ad landing links, review saved campaigns, and control whether each link remains active.',
    to: '/settings/campaign-links',
    icon: 'note',
  },
  {
    key: 'campaign-urls',
    label: 'Campaign URLs',
    title: 'Campaign URLs',
    description:
      'Store the public landing URL used by Instagram, Facebook, Google Ads, YouTube, and LinkedIn campaigns.',
    to: '/settings/campaign-urls',
    icon: 'globe',
  },
  {
    key: 'tracking',
    label: 'Tracking & Analytics',
    title: 'Tracking & Analytics',
    description: 'Control analytics runtimes, tracking event toggles, and Search Console verification.',
    to: '/settings/tracking',
    icon: 'activity',
  },
  {
    key: 'operations',
    label: 'Operations',
    title: 'Operations',
    description: 'Use operational live controls carefully during incidents or maintenance windows.',
    to: '/settings/operations',
    icon: 'alert',
  },
  {
    key: 'security',
    label: 'Security',
    title: 'Security',
    description: 'Change your admin password. You will be signed out after updating it.',
    to: '/settings/security',
    icon: 'lock',
  },
];

export function getSettingsNavItem(pathname: string): SettingsNavItem {
  const fallback = settingsNavItems[0];
  if (!fallback) {
    throw new Error('Settings navigation is not configured.');
  }

  return settingsNavItems.find((item) => item.to !== '/settings' && pathname.startsWith(item.to)) ?? fallback;
}