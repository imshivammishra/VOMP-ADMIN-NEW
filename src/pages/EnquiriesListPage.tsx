// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';
import type { Enquiry, EnquirySource, EnquiryStatus } from '@vomp/types';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';

import {
  AdminEmptyState,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminPage,
  AdminPageHeader,
  AdminPagination,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { enquiryStatusTone, formatDateTime, formatEnquirySource, formatStatusLabel, buildWhatsAppHref, normalizeWhatsAppNumber } from '@/lib/formatting';
import {
  getEnquiryCity,
  getEnquiryGuestCount,
  getEnquiryMobile,
  getEnquiryVenueName,
} from '@/lib/enquiry-display';
import { LogoLoader } from '@/components/logo-loader';
import { useToast } from '@/lib/toast';
import { toErrorMessage } from '@/lib/errors';
import { downloadEnquiriesCsv } from '@/lib/csv-export';

type BulkTarget = Exclude<EnquiryStatus, 'NEW'>;

const BULK_ACTIONS: Array<{ to: BulkTarget; label: string }> = [
  { to: 'CONTACTED', label: 'Mark contacted' },
  { to: 'QUALIFIED', label: 'Mark qualified' },
  { to: 'CLOSED', label: 'Close' },
  { to: 'SPAM', label: 'Mark spam' },
];

export function EnquiriesListPage(): JSX.Element {
  const [status, setStatus] = useState<'' | EnquiryStatus>('NEW');
  const [source, setSource] = useState<'' | EnquirySource>('');
  const [campaignOnly, setCampaignOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pillKey, setPillKey] = useState<
    'all' | 'new' | 'qualified' | 'partner' | 'price-beat' | 'campaign'
  >('new');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const applyPill = (next: typeof pillKey): void => {
    setPillKey(next);
    setPage(1);
    if (next === 'all') {
      setStatus('');
      setSource('');
      setCampaignOnly(false);
    } else if (next === 'new') {
      setStatus('NEW');
      setSource('');
      setCampaignOnly(false);
    } else if (next === 'qualified') {
      setStatus('QUALIFIED');
      setSource('');
      setCampaignOnly(false);
    } else if (next === 'partner') {
      setStatus('');
      setSource('VENUE_PARTNER');
      setCampaignOnly(false);
    } else if (next === 'price-beat') {
      setStatus('');
      setSource('PRICE_BEAT_CHALLENGE');
      setCampaignOnly(false);
    } else if (next === 'campaign') {
      setStatus('');
      setSource('');
      setCampaignOnly(true);
    }
  };

  const pillClass = (key: typeof pillKey): string =>
    pillKey === key
      ? 'admin-soft-pill border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]'
      : 'admin-soft-pill hover:border-slate-300 hover:bg-slate-100';

  const query = useQuery({
    queryKey: ['admin', 'enquiries', { status, source, campaignOnly, search, page }],
    queryFn: () =>
      api.adminListEnquiries({
        status: status || undefined,
        source: source || undefined,
        campaignOnly: campaignOnly || undefined,
        q: search || undefined,
        page,
        pageSize: 20,
      }),
    placeholderData: (previous) => previous,
  });

  const data = query.data ?? { items: [] as Enquiry[], total: 0, page: 1, pageSize: 20 };

  // Settings drive the WhatsApp target so operators don't need to keep a
  // contact handy — bulk sends are routed to the team WhatsApp configured
  // under Settings → Enquiries.
  const adminSettingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.adminSettings(),
    staleTime: 60_000,
  });
  const settingsWhatsApp = (() => {
    const entry = adminSettingsQuery.data?.items.find((item) => item.key === 'enquiry.teamWhatsApp');
    return typeof entry?.value === 'string' ? entry.value : '';
  })();
  const whatsAppTarget = normalizeWhatsAppNumber(
    settingsWhatsApp || import.meta.env.VITE_ENQUIRY_TEAM_WHATSAPP || '',
  );

  const allVisibleIds = useMemo(() => data.items.map((row) => row.id), [data.items]);
  const allSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.has(id));
  const someSelected = !allSelected && allVisibleIds.some((id) => selectedIds.has(id));

  const toggleOne = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = (): void => {
    setSelectedIds((prev) => {
      if (allVisibleIds.every((id) => prev.has(id))) {
        const next = new Set(prev);
        allVisibleIds.forEach((id) => next.delete(id));
        return next;
      }
      const next = new Set(prev);
      allVisibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const clearSelection = (): void => setSelectedIds(new Set());

  // Selection is tied to the current page/filter view: bulk WhatsApp only
  // includes rows from `data.items`, so persisting selection across query
  // changes would surface a non-zero count with no visible checked rows
  // and silently leak IDs from prior pages into bulk status updates.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [status, source, campaignOnly, search, page, pillKey]);

  const bulkMutation = useMutation({
    mutationFn: (to: BulkTarget) =>
      api.adminBulkTransitionEnquiries({ ids: Array.from(selectedIds), to }),
    onSuccess: (result, to) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      clearSelection();
      const moved = result.updatedIds.length;
      const skipped = result.skipped.length;
      toast({
        tone: skipped > 0 && moved === 0 ? 'error' : 'success',
        title:
          moved > 0
            ? `${moved} enquir${moved === 1 ? 'y' : 'ies'} updated to ${to.toLowerCase()}`
            : 'No enquiries were updated',
        description:
          skipped > 0
            ? `${skipped} skipped: ${result.skipped
                .slice(0, 3)
                .map((s) => s.reason)
                .join(', ')}${skipped > 3 ? '…' : ''}`
            : undefined,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Bulk update failed',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.adminDeleteEnquiry(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'enquiries'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      setDeleteTarget(null);
      toast({ tone: 'success', title: 'Enquiry deleted' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Delete failed',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  // CSV export walks the filtered list one page at a time so the request
  // size stays bounded; we cap at 5 pages of 100 (500 rows) which covers
  // every realistic export window while preventing runaway server load.
  const exportMutation = useMutation({
    mutationFn: async () => {
      const pageSize = 100;
      const maxPages = 5;
      const all = [] as Awaited<ReturnType<typeof api.adminListEnquiries>>['items'];
      for (let pageIndex = 1; pageIndex <= maxPages; pageIndex += 1) {
        const result = await api.adminListEnquiries({
          status: status || undefined,
          source: source || undefined,
          campaignOnly: campaignOnly || undefined,
          q: search || undefined,
          page: pageIndex,
          pageSize,
        });
        all.push(...result.items);
        if (result.items.length < pageSize) break;
      }
      return all;
    },
    onSuccess: (rows) => {
      if (rows.length === 0) {
        toast({ tone: 'error', title: 'Nothing to export', description: 'The current filter has no enquiries.' });
        return;
      }
      const suffix = source ? source.toLowerCase().replace(/_/g, '-') : 'enquiries';
      const stamp = new Date().toISOString().slice(0, 10);
      downloadEnquiriesCsv(rows, `vomp-${suffix}-${stamp}.csv`);
      toast({ tone: 'success', title: `Exported ${rows.length} enquir${rows.length === 1 ? 'y' : 'ies'}` });
    },
    onError: (error) => {
      toast({ tone: 'error', title: 'Export failed', description: toErrorMessage(error, 'Please retry.') });
    },
  });

  const openWhatsAppForSelection = (): void => {
    const selected = data.items.filter((row) => selectedIds.has(row.id));
    if (selected.length === 0) return;

    if (!whatsAppTarget) {
      toast({
        tone: 'error',
        title: 'Team WhatsApp number is not set',
        description: 'Add a number under Settings → Enquiries to enable bulk WhatsApp sends.',
      });
      return;
    }

    // Bulk WhatsApp consolidates every selected lead into a single message
    // routed to the team WhatsApp configured in Settings, so the operator
    // gets a ready-to-forward thread rather than opening N tabs.
    const lines = selected.map((lead, idx) => {
      const parts = [
        `${idx + 1}. ${lead.name}`,
        getEnquiryMobile(lead) ?? `+91 ${lead.mobile.replace(/^\+?91/, '').replace(/\D/g, '')}`,
      ];
      const venueName = getEnquiryVenueName(lead);
      const guestCount = getEnquiryGuestCount(lead);
      if (venueName) parts.push(`venue: ${venueName}`);
      if (lead.eventDate) parts.push(`event: ${lead.eventDate}`);
      if (guestCount) parts.push(`guests: ${guestCount}`);
      if (lead.source) parts.push(`source: ${lead.source.toLowerCase()}`);
      return parts.join(' — ');
    });
    const header = `Venue On My Plate — ${selected.length} selected ${
      selected.length === 1 ? 'lead' : 'leads'
    }`;
    const message = `${header}\n\n${lines.join('\n')}`;
    window.open(buildWhatsAppHref(whatsAppTarget, message), '_blank', 'noopener,noreferrer');
  };

  // Pill counts are independent of the active filter — derived from
  // dedicated lightweight queries so flipping a pill does not zero out the
  // other counts.
  const baseSearch = search || undefined;
  const countAll = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'all', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, pageSize: 1 }),
    staleTime: 30_000,
  });
  const countNew = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'new', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, status: 'NEW', pageSize: 1 }),
    staleTime: 30_000,
  });
  const countQualified = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'qualified', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, status: 'QUALIFIED', pageSize: 1 }),
    staleTime: 30_000,
  });
  const countPartner = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'partner', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, source: 'VENUE_PARTNER', pageSize: 1 }),
    staleTime: 30_000,
  });
  const countPriceBeat = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'price-beat', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, source: 'PRICE_BEAT_CHALLENGE', pageSize: 1 }),
    staleTime: 30_000,
  });
  const countCampaign = useQuery({
    queryKey: ['admin', 'enquiries', 'count', 'campaign', baseSearch],
    queryFn: () => api.adminListEnquiries({ q: baseSearch, campaignOnly: true, pageSize: 1 }),
    staleTime: 30_000,
  });
  const pillCounts = {
    all: countAll.data?.total ?? data.total,
    new: countNew.data?.total ?? 0,
    qualified: countQualified.data?.total ?? 0,
    partner: countPartner.data?.total ?? 0,
    'price-beat': countPriceBeat.data?.total ?? 0,
    campaign: countCampaign.data?.total ?? 0,
  };

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Lead operations"
        title="Enquiries"
        description="Review incoming leads, their source, and the next action your team should take."
      />

      <AdminFilterBar
        footer={
          <>
            <button
              type="button"
              className={pillClass('all')}
              onClick={() => applyPill('all')}
            >
              <AdminIcon name="enquiry" className="h-4 w-4" />
              {pillCounts.all.toLocaleString('en-IN')} enquiries
            </button>
            <button
              type="button"
              className={pillClass('new')}
              onClick={() => applyPill('new')}
            >
              <AdminIcon name="clock" className="h-4 w-4" />
              {pillCounts.new.toLocaleString('en-IN')} new
            </button>
            <button
              type="button"
              className={pillClass('qualified')}
              onClick={() => applyPill('qualified')}
            >
              <AdminIcon name="checkCircle" className="h-4 w-4" />
              {pillCounts.qualified.toLocaleString('en-IN')} qualified
            </button>
            <button
              type="button"
              className={pillClass('partner')}
              onClick={() => applyPill('partner')}
            >
              <AdminIcon name="building" className="h-4 w-4" />
              {pillCounts.partner.toLocaleString('en-IN')} partner-source leads
            </button>
            <button
              type="button"
              className={pillClass('price-beat')}
              onClick={() => applyPill('price-beat')}
            >
              <AdminIcon name="enquiry" className="h-4 w-4" />
              {pillCounts['price-beat'].toLocaleString('en-IN')} price-beat challenges
            </button>
            <button
              type="button"
              className={pillClass('campaign')}
              onClick={() => applyPill('campaign')}
            >
              <AdminIcon name="activity" className="h-4 w-4" />
              {pillCounts.campaign.toLocaleString('en-IN')} campaign leads
            </button>
            {pillKey !== 'all' ? (
              <button
                type="button"
                onClick={() => applyPill('all')}
                className="admin-soft-pill border-dashed text-slate-500 hover:border-slate-400 hover:text-slate-700"
              >
                <AdminIcon name="close" className="h-4 w-4" />
                Clear filter
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => exportMutation.mutate()}
              disabled={exportMutation.isPending}
              className="admin-soft-pill hover:border-slate-300 hover:bg-slate-100"
            >
              <AdminIcon name="arrowRight" className="h-4 w-4" />
              {exportMutation.isPending ? 'Exporting…' : 'Export CSV'}
            </button>
          </>
        }
      >
        <AdminFilterField label="Status">
          <select
            className="admin-select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | EnquiryStatus);
              setPage(1);
              setPillKey('all');
            }}
          >
            <option value="">All statuses</option>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="CLOSED">Closed</option>
            <option value="SPAM">Spam</option>
          </select>
        </AdminFilterField>

        <AdminFilterField label="Source">
          <select
            className="admin-select"
            value={source}
            onChange={(event) => {
              setSource(event.target.value as '' | EnquirySource);
              setPillKey('all');
              setPage(1);
            }}
          >
            <option value="">All sources</option>
            <option value="QUICK_QUOTE">Quick quote</option>
            <option value="VENUE_DETAIL_QUOTE">Venue detail quote</option>
            <option value="PRICE_BEAT_CHALLENGE">Price beat challenge</option>
            <option value="VENUE_PARTNER">Venue partner</option>
            <option value="CONTACT">Contact</option>
          </select>
        </AdminFilterField>

        <AdminFilterField label="Lead type">
          <select
            className="admin-select"
            value={campaignOnly ? 'campaign' : 'all'}
            onChange={(event) => {
              const nextCampaignOnly = event.target.value === 'campaign';
              setCampaignOnly(nextCampaignOnly);
              setPillKey(nextCampaignOnly ? 'campaign' : 'all');
              setPage(1);
            }}
          >
            <option value="all">All leads</option>
            <option value="campaign">Campaign leads only</option>
          </select>
        </AdminFilterField>

        <div className="md:col-span-2">
          <AdminFilterField label="Search">
            <div className="relative">
              <AdminIcon
                name="search"
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                className="admin-input pl-11"
                placeholder="Search by name, mobile, city, or venue"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </AdminFilterField>
        </div>
      </AdminFilterBar>

      {selectedIds.size > 0 ? (
        <div
          role="region"
          aria-label="Bulk enquiry actions"
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 shadow-sm"
        >
          <span className="text-sm font-semibold text-slate-800">
            {selectedIds.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {BULK_ACTIONS.map((action) => (
              <button
                key={action.to}
                type="button"
                className="admin-btn-secondary"
                onClick={() => bulkMutation.mutate(action.to)}
                disabled={bulkMutation.isPending}
              >
                {action.label}
              </button>
            ))}
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={openWhatsAppForSelection}
              disabled={bulkMutation.isPending}
            >
              <AdminIcon name="enquiry" className="h-4 w-4" />
              WhatsApp
            </button>
          </div>
          <button
            type="button"
            className="admin-soft-pill ml-auto border-dashed text-slate-500 hover:border-slate-400 hover:text-slate-700"
            onClick={clearSelection}
          >
            <AdminIcon name="close" className="h-4 w-4" />
            Clear selection
          </button>
        </div>
      ) : null}

      <AdminTableShell
        footer={
          <AdminPagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onChange={setPage}
          />
        }
      >
        <thead>
          <tr>
            <AdminTableHeadCell className="w-10">
              <input
                type="checkbox"
                aria-label="Select all visible enquiries"
                className="h-4 w-4 cursor-pointer rounded border-slate-300 text-slate-950 focus:ring-slate-400"
                checked={allSelected}
                ref={(node) => {
                  if (node) node.indeterminate = someSelected;
                }}
                onChange={toggleAllVisible}
                disabled={allVisibleIds.length === 0}
              />
            </AdminTableHeadCell>
            <AdminTableHeadCell>Lead</AdminTableHeadCell>
            <AdminTableHeadCell>Source</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell>Created</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {query.isLoading ? (
            <tr>
              <AdminTableCell colSpan={6}>
                <div className="py-10">
                  <LogoLoader label="Loading enquiries…" size={72} />
                </div>
              </AdminTableCell>
            </tr>
          ) : data.items.length === 0 ? (
            <tr>
              <AdminTableCell colSpan={6} className="p-0">
                <AdminEmptyState
                  illustration="/theme/illustrations/timeline.png"
                  title="No enquiries found"
                  description="Try a different source, status, or search term to surface the lead records you need."
                />
              </AdminTableCell>
            </tr>
          ) : (
            data.items.map((row) => (
              <tr key={row.id} className={selectedIds.has(row.id) ? 'bg-slate-50/60' : undefined}>
                <AdminTableCell className="w-10">
                  <input
                    type="checkbox"
                    aria-label={`Select enquiry from ${row.name}`}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300 text-slate-950 focus:ring-slate-400"
                    checked={selectedIds.has(row.id)}
                    onChange={() => toggleOne(row.id)}
                  />
                </AdminTableCell>
                <AdminTableCell>
                  <div className="min-w-[220px]">
                    <p className="font-semibold text-slate-950">{row.name}</p>
                    <p className="mt-1 text-sm text-slate-500">{getEnquiryMobile(row) ?? row.mobile}</p>
                    <p className="mt-1 text-sm text-slate-500">{getEnquiryCity(row) ?? 'No city captured'}</p>
                  </div>
                </AdminTableCell>
                <AdminTableCell>
                  <div className="space-y-1">
                    <p>{formatEnquirySource(row.source)}</p>
                    {row.isCampaignLead ? (
                      <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                        <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
                          Campaign
                        </span>
                        {row.campaignSource ? (
                          <span>{row.campaignSource.replace(/_/g, ' ')}</span>
                        ) : null}
                        {row.campaignCity ? <span>{row.campaignCity}</span> : null}
                      </div>
                    ) : null}
                  </div>
                </AdminTableCell>
                <AdminTableCell>
                  <AdminStatusBadge
                    label={formatStatusLabel(row.status)}
                    tone={enquiryStatusTone(row.status)}
                  />
                </AdminTableCell>
                <AdminTableCell>{formatDateTime(row.createdAt)}</AdminTableCell>
                <AdminTableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Link to={`/enquiries/${row.id}`} className="admin-btn-secondary">
                      <AdminIcon name="arrowRight" className="h-4 w-4" />
                      Review
                    </Link>
                    <button
                      type="button"
                      className="admin-btn-secondary text-[var(--danger,#dc2626)]"
                      onClick={() => setDeleteTarget(row)}
                    >
                      Delete
                    </button>
                  </div>
                </AdminTableCell>
              </tr>
            ))
          )}
        </tbody>
      </AdminTableShell>

      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[16px] border border-slate-200 bg-white p-5 shadow-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Delete enquiry</p>
            <h2 className="mt-2 text-lg font-semibold text-slate-950">Delete this enquiry permanently?</h2>
            <p className="mt-2 text-sm text-slate-600">
              {deleteTarget.name} ({getEnquiryMobile(deleteTarget) ?? deleteTarget.mobile}) will be removed permanently. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="admin-btn-secondary" onClick={() => setDeleteTarget(null)} disabled={deleteMutation.isPending}>
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary bg-red-600 hover:bg-red-700 border-red-600"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AdminPage>
  );
}
