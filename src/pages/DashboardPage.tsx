// Developed by Builtify.

import { useQuery } from '@tanstack/react-query';
import type { AdminDashboard } from '@vomp/types';
import { Link } from 'react-router-dom';
import { api } from '@vomp/sdk';

import {
  AdminEmptyState,
  AdminIcon,
  AdminPage,
  AdminPanel,
  AdminStatusBadge,
  type AdminIconName,
} from '@/components/admin';
import { formatDateTime } from '@/lib/formatting';

const emptyDashboard: AdminDashboard = {
  totalVenues: 0,
  publishedVenues: 0,
  newEnquiries: 0,
  qualifiedLeads: 0,
  recentActivity: [],
};

const AVATAR_HUES = ['#0071e3', '#34c759', '#ff9500', '#af52de', '#5856d6', '#8e8e93'];

const QUICK_LINKS: Array<{ to: string; label: string; hint: string; icon: AdminIconName }> = [
  { to: '/venues', label: 'Maintain venue inventory', hint: 'Partner flags, homepage slots, listing metadata', icon: 'venue' },
  { to: '/enquiries', label: 'Qualify enquiries', hint: 'Capture notes and keep the lead funnel tidy', icon: 'enquiry' },
  { to: '/subscribers', label: 'Grow the audience', hint: 'Subscribers, segments and CSV exports', icon: 'mail' },
  { to: '/messaging', label: 'Campaign messaging', hint: 'Email, SMS and WhatsApp templates', icon: 'messaging' },
  { to: '/audit-log', label: 'Review audit trail', hint: 'Every sensitive operator action, logged', icon: 'shieldCheck' },
];

export function DashboardPage(): JSX.Element {
  const query = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => api.adminDashboard(),
  });

  const data = query.data ?? emptyDashboard;
  const loading = query.isLoading;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const publishedPct =
    data.totalVenues > 0 ? Math.round((data.publishedVenues / data.totalVenues) * 100) : 0;
  const leadPct =
    data.newEnquiries > 0 ? Math.round((data.qualifiedLeads / data.newEnquiries) * 100) : 0;
  const activeLeads = data.newEnquiries + data.qualifiedLeads;

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    subClass: string;
    icon: AdminIconName;
    iconBg: string;
    iconColor: string;
    href: string;
  }> = [
    {
      label: 'Total venues',
      value: data.totalVenues.toLocaleString('en-IN'),
      sub: `${data.publishedVenues.toLocaleString('en-IN')} published`,
      subClass: 'bg-[var(--accent-soft)] text-[var(--accent)]',
      icon: 'venue',
      iconBg: 'rgba(0,113,227,0.09)',
      iconColor: 'var(--accent)',
      href: '/venues',
    },
    {
      label: 'Published venues',
      value: data.publishedVenues.toLocaleString('en-IN'),
      sub: `${publishedPct}% of inventory`,
      subClass: 'bg-emerald-50 text-emerald-700',
      icon: 'checkCircle',
      iconBg: 'rgba(48,209,88,0.10)',
      iconColor: '#1f8a4c',
      href: '/venues',
    },
    {
      label: 'New enquiries',
      value: data.newEnquiries.toLocaleString('en-IN'),
      sub: 'Awaiting first review',
      subClass: 'bg-amber-50 text-amber-700',
      icon: 'enquiry',
      iconBg: 'rgba(255,149,0,0.11)',
      iconColor: '#b38600',
      href: '/enquiries',
    },
    {
      label: 'Qualified leads',
      value: data.qualifiedLeads.toLocaleString('en-IN'),
      sub: `${leadPct}% qualification rate`,
      subClass: 'bg-[var(--gray-100)] text-[var(--gray-600)]',
      icon: 'activity',
      iconBg: 'rgba(94,92,230,0.10)',
      iconColor: '#5e5ce6',
      href: '/enquiries',
    },
  ];

  return (
    <AdminPage>
      {/* ── Greeting header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--gray-400)]">
              <AdminIcon name="sparkles" className="h-[11px] w-[11px]" />
              {today}
            </p>
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.04em] text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.028em] text-[var(--ink)]">{greeting}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--gray-500)]">
            {loading ? (
              'Loading your workspace overview…'
            ) : activeLeads === 0 ? (
              'Everything is clear — no open leads need attention right now.'
            ) : (
              <>
                <strong className="font-semibold text-[var(--ink)]">
                  {activeLeads.toLocaleString('en-IN')} {activeLeads === 1 ? 'lead needs' : 'leads need'}
                </strong>{' '}
                your attention today.
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-1.5">
          <Link
            to="/enquiries"
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--gray-200)] bg-white px-2.5 text-[11.5px] font-semibold text-[var(--gray-700)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[var(--gray-300)] hover:bg-[var(--gray-25)]"
          >
            <AdminIcon name="enquiry" className="h-[13px] w-[13px]" />
            Enquiries
          </Link>
          <Link
            to="/venues/new"
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--accent)] bg-[var(--accent)] px-2.5 text-[11.5px] font-semibold text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)] transition-colors hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)]"
          >
            <AdminIcon name="plus" className="h-[13px] w-[13px]" />
            New venue
          </Link>
        </div>
      </div>

      {query.isError ? (
        <div className="admin-alert-danger">
          <p className="font-semibold">Could not load dashboard metrics.</p>
          <p className="mt-1 text-[12.5px] opacity-90">Please refresh or try again in a moment.</p>
        </div>
      ) : null}

      {/* ── KPI tiles ── */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Workspace metrics">
        {kpis.map((kpi) => (
          <Link key={kpi.label} to={kpi.href} className="group block">
            <div className="h-full rounded-[12px] border border-[var(--gray-150)] bg-white p-4 shadow-[var(--shadow-xs)] transition-colors hover:border-[var(--gray-300)]">
              <div className="mb-3 flex items-start justify-between">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-[7px]"
                  style={{ background: kpi.iconBg, color: kpi.iconColor }}
                >
                  <AdminIcon name={kpi.icon} className="h-[15px] w-[15px]" />
                </div>
                <AdminIcon
                  name="chevronRight"
                  className="h-[13px] w-[13px] text-[var(--gray-300)] transition-colors group-hover:text-[var(--accent)]"
                />
              </div>
              <div className="mb-1 text-[24px] font-semibold leading-none tabular-nums tracking-[-0.03em] text-[var(--ink)]">
                {loading ? '—' : kpi.value}
              </div>
              <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--gray-700)]">{kpi.label}</div>
              <span className={`inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[9.5px] font-semibold ${kpi.subClass}`}>
                {kpi.sub}
              </span>
            </div>
          </Link>
        ))}
      </section>

      {/* ── Activity + insight rail ── */}
      <section className="grid gap-3 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <AdminPanel
            eyebrow="Activity"
            title="Recent operator actions"
            className="h-full"
            actions={
              <AdminStatusBadge
                label={`${data.recentActivity.length} recent`}
                tone={data.recentActivity.length > 0 ? 'info' : 'default'}
              />
            }
          >
            {loading ? (
              <div className="space-y-2.5" aria-label="Loading dashboard activity">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <div className="skeleton h-8 w-8 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="skeleton h-3 w-2/3" />
                      <div className="skeleton h-2.5 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : data.recentActivity.length === 0 ? (
              <AdminEmptyState
                illustration="/theme/illustrations/timeline.png"
                title="No activity yet"
                description="Admin mutations will appear here after successful actions and audit log writes."
              />
            ) : (
              <ol className="divide-y divide-[var(--gray-100)]">
                {data.recentActivity.map((row) => (
                  <li key={row.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
                      style={{ background: hueFor(row.actorName ?? 'System') }}
                    >
                      {initials(row.actorName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold tracking-[-0.005em] text-[var(--ink)]">
                        {row.action}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--gray-500)]">
                        {row.actorName ?? 'System'} · {formatDateTime(row.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <div className="-mx-4 -mb-4 mt-4 border-t border-[var(--gray-150)] bg-[var(--gray-25)] px-4 py-2.5 sm:-mx-5 sm:px-5">
              <Link
                to="/audit-log"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                Open full audit log
                <AdminIcon name="arrowRight" className="h-[11px] w-[11px]" />
              </Link>
            </div>
          </AdminPanel>
        </div>

        <div className="flex flex-col gap-3 xl:col-span-2">
          <AdminPanel eyebrow="Inventory" title="Publishing coverage">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[30px] font-semibold leading-none tabular-nums tracking-[-0.035em] text-[var(--ink)]">
                  {loading ? '—' : `${publishedPct}%`}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--gray-500)]">
                  {data.publishedVenues.toLocaleString('en-IN')} of{' '}
                  {data.totalVenues.toLocaleString('en-IN')} venues are live on the public website.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.05em] text-[var(--accent)]">
                <AdminIcon name="globe" className="h-[11px] w-[11px]" />
                Live
              </span>
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--gray-100)]" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500"
                style={{ width: `${publishedPct}%` }}
              />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-[10px] border border-[var(--gray-150)] bg-[var(--gray-25)] px-3 py-2.5">
                <dt className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[var(--gray-400)]">
                  Draft venues
                </dt>
                <dd className="mt-1 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-[var(--ink)]">
                  {loading ? '—' : Math.max(0, data.totalVenues - data.publishedVenues).toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="rounded-[10px] border border-[var(--gray-150)] bg-[var(--gray-25)] px-3 py-2.5">
                <dt className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[var(--gray-400)]">
                  Lead pipeline
                </dt>
                <dd className="mt-1 text-[17px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-[var(--ink)]">
                  {loading ? '—' : activeLeads.toLocaleString('en-IN')}
                </dd>
              </div>
            </dl>
          </AdminPanel>

          <AdminPanel eyebrow="Shortcuts" title="Jump back in" className="flex-1">
            <div className="-mx-4 -my-4 divide-y divide-[var(--gray-100)] sm:-mx-5">
              {QUICK_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--gray-25)] sm:px-5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[var(--gray-100)] text-[var(--gray-600)] transition-colors group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]">
                    <AdminIcon name={link.icon} className="h-[15px] w-[15px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold text-[var(--ink)]">{link.label}</span>
                    <span className="block truncate text-[11px] text-[var(--gray-500)]">{link.hint}</span>
                  </span>
                  <AdminIcon
                    name="arrowRight"
                    className="h-[13px] w-[13px] text-[var(--gray-300)] transition-all group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                  />
                </Link>
              ))}
            </div>
          </AdminPanel>
        </div>
      </section>
    </AdminPage>
  );
}

function initials(name: string | null): string {
  if (!name) return 'SY';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part.charAt(0).toUpperCase()).join('');
}

function hueFor(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return AVATAR_HUES[hash % AVATAR_HUES.length] ?? '#0071e3';
}
