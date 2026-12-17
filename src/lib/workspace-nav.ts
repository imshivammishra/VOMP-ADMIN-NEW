// Developed by Builtify.

import type { AdminIconName } from '@/components/admin';

export interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: AdminIconName;
  end?: boolean;
}

export interface WorkspaceNavSection {
  title: string;
  items: WorkspaceNavItem[];
}

export interface WorkspaceQuickAction {
  href: string;
  label: string;
  hint: string;
  icon: AdminIconName;
}

export const WORKSPACE_NAV_SECTIONS: WorkspaceNavSection[] = [
  {
    title: 'Command',
    items: [{ href: '/', label: 'Dashboard', icon: 'home', end: true }],
  },
  {
    title: 'Venue operations',
    items: [
      { href: '/venues', label: 'Venues', icon: 'venue', end: true },
      { href: '/destinations', label: 'Destinations', icon: 'mapPin' },
      { href: '/venues/import', label: 'Bulk import', icon: 'note' },
      { href: '/immersive-tours', label: 'Immersive tours', icon: 'sparkles' },
      { href: '/reels', label: 'Reels', icon: 'image' },
      { href: '/venue-filters', label: 'Filters', icon: 'filter' },
      { href: '/locations', label: 'Locations', icon: 'mapPin' },
    ],
  },
  {
    title: 'Leads & audience',
    items: [
      { href: '/enquiries', label: 'Enquiries', icon: 'enquiry' },
      { href: '/subscribers', label: 'Subscribers', icon: 'mail' },
      { href: '/messaging', label: 'Messaging', icon: 'messaging' },
    ],
  },
  {
    title: 'Platform',
    items: [
      { href: '/settings', label: 'Settings', icon: 'settings' },
      { href: '/translations', label: 'Translations', icon: 'translate' },
      { href: '/audit-log', label: 'Audit log', icon: 'shieldCheck' },
    ],
  },
];

export const WORKSPACE_QUICK_ACTIONS: WorkspaceQuickAction[] = [
  { href: '/venues/new', label: 'New venue', hint: 'Add a venue to the catalog', icon: 'venue' },
  { href: '/enquiries', label: 'Review enquiries', hint: 'Qualify fresh leads', icon: 'enquiry' },
  { href: '/subscribers', label: 'Subscribers', hint: 'Audience and exports', icon: 'mail' },
  { href: '/messaging', label: 'Message templates', hint: 'Email, SMS and WhatsApp', icon: 'messaging' },
];

export const WORKSPACE_PAGES: Array<{ href: string; label: string; section: string; icon: AdminIconName; keywords: string }> = WORKSPACE_NAV_SECTIONS.flatMap(
  (section) =>
    section.items.map((item) => ({
      href: item.href,
      label: item.label,
      section: section.title,
      icon: item.icon,
      keywords: `${item.label} ${section.title} ${item.href}`.toLowerCase(),
    })),
).concat([
  { href: '/venues/new', label: 'New venue', section: 'Venue operations', icon: 'plus', keywords: 'new venue create add' },
  { href: '/settings/sql-runner', label: 'SQL runner', section: 'Platform', icon: 'layers', keywords: 'sql database query runner' },
  { href: '/settings/website', label: 'Website settings', section: 'Platform', icon: 'globe', keywords: 'settings website' },
  { href: '/settings/reels', label: 'Reel settings', section: 'Platform', icon: 'image', keywords: 'settings reels video shorts visibility heading' },
  { href: '/settings/campaign-urls', label: 'Campaign URLs', section: 'Platform', icon: 'globe', keywords: 'settings campaign urls instagram facebook google ads youtube linkedin' },
  { href: '/settings/api-source', label: 'API source', section: 'Platform', icon: 'globe', keywords: 'settings api source website legacy custom endpoint' },
  { href: '/settings/contact', label: 'Contact & WhatsApp', section: 'Platform', icon: 'phone', keywords: 'settings contact whatsapp' },
  { href: '/settings/footer-offices', label: 'Footer & offices', section: 'Platform', icon: 'building', keywords: 'settings footer offices' },
  { href: '/settings/campaign-links', label: 'Campaign links', section: 'Platform', icon: 'note', keywords: 'settings campaign links' },
  { href: '/settings/tracking', label: 'Tracking & analytics', section: 'Platform', icon: 'activity', keywords: 'settings tracking analytics' },
  { href: '/settings/operations', label: 'Operational settings', section: 'Platform', icon: 'alert', keywords: 'settings operations' },
]);

export function isNavItemActive(pathname: string, item: WorkspaceNavItem): boolean {
  if (item.end) return pathname === item.href;
  if (item.href === '/venues') {
    return pathname === '/venues' || /^\/venues\/(?!import$|new$)[^/]+$/.test(pathname);
  }
  if (item.href === '/settings') return pathname === '/settings' || (pathname.startsWith('/settings/') && pathname !== '/settings/sql-runner');
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function findActiveNav(pathname: string): { section: WorkspaceNavSection; item: WorkspaceNavItem } | null {
  for (const section of WORKSPACE_NAV_SECTIONS) {
    // Prefer the most specific match (longest href) so nested pages highlight correctly.
    const matches = section.items.filter((item) => isNavItemActive(pathname, item));
    if (matches.length > 0) {
      matches.sort((a, b) => b.href.length - a.href.length);
      const best = matches[0];
      if (best) return { section, item: best };
    }
  }
  return null;
}
