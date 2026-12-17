// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminVenueBulkAction, AdminVenueSummary, AdminVenueUpdate } from '@vomp/types';
import { api } from '@vomp/sdk';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  AdminEmptyState,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  AdminPagination,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/formatting';
import { useToast } from '@/lib/toast';

type VenueRow = AdminVenueSummary;
type PillKey = 'all' | 'published' | 'partner' | 'homepage';
type PendingPublishAction =
  | { kind: 'bulk'; count: number; ids: string[] }
  | { kind: 'single'; id: string; name: string };
type PendingDeleteAction =
  | { kind: 'bulk'; count: number; ids: string[] }
  | { kind: 'single'; id: string; name: string };

const statusTone: Record<VenueRow['status'], 'default' | 'success' | 'warning'> = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

const BULK_ACTIONS: Array<{ action: AdminVenueBulkAction; label: string }> = [
  { action: 'publish', label: 'Publish selected' },
  { action: 'move_to_draft', label: 'Move to draft' },
  { action: 'archive', label: 'Archive' },
  { action: 'mark_partner', label: 'Mark partner' },
  { action: 'remove_partner', label: 'Remove partner' },
  { action: 'feature_on_home', label: 'Feature' },
  { action: 'remove_from_home', label: 'Remove home' },
];

export function VenuesListPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | VenueRow['status']>('');
  const [pill, setPill] = useState<PillKey>('all');
  const [page, setPage] = useState(1);
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingPublishAction, setPendingPublishAction] = useState<PendingPublishAction | null>(null);
  const [pendingDeleteAction, setPendingDeleteAction] = useState<PendingDeleteAction | null>(null);

  const effectiveStatus = pill === 'published' ? 'PUBLISHED' : statusFilter || undefined;
  const isPartner = pill === 'partner' ? true : undefined;
  const showOnHome = pill === 'homepage' ? true : undefined;

  const query = useQuery({
    queryKey: ['admin', 'venues', { search, statusFilter, pill, page }],
    queryFn: () =>
      api.adminListVenues({
        q: search || undefined,
        status: effectiveStatus,
        isPartner,
        showOnHome,
        page,
        pageSize: 20,
      }),
    placeholderData: (previous) => previous,
  });

  const quickUpdate = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: AdminVenueUpdate }) => api.adminUpdateVenue(id, patch),
    onMutate: ({ id }) => {
      setPendingRowId(id);
    },
    onSuccess: (saved, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'venue', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      toast({
        tone: 'success',
        title: describeVenueUpdate(saved.name, variables.patch),
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update the venue',
        description: toErrorMessage(error, 'Please retry or open the full editor.'),
      });
    },
    onSettled: () => {
      setPendingRowId(null);
    },
  });

  const bulkAction = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: AdminVenueBulkAction }) =>
      api.adminBulkVenueAction({ ids, action }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      setSelectedIds(new Set());
      toast({
        tone: 'success',
        title: describeBulkVenueUpdate(result.action, result.updatedCount),
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Bulk venue action failed',
        description: toErrorMessage(error, 'Please retry after reviewing your selection.'),
      });
    },
  });

  const deleteVenue = useMutation({
    mutationFn: async (target: PendingDeleteAction) => {
      if (target.kind === 'single') {
        await api.adminDeleteVenue(target.id);
        return { count: 1 };
      }
      const result = await api.adminBulkVenueAction({ ids: target.ids, action: 'delete' });
      return { count: result.updatedCount };
    },
    onSuccess: (result) => {
      const visibleCount = query.data?.items.length ?? 0;
      if (result.count > 0 && page > 1 && visibleCount > 0 && result.count >= visibleCount) {
        setPage((current) => Math.max(1, current - 1));
      }
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'destinations'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      setSelectedIds(new Set());
      setPendingDeleteAction(null);
      toast({
        tone: 'success',
        title: `${result.count} venue${result.count === 1 ? '' : 's'} permanently deleted`,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not delete venue',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const data = query.data ?? { items: [], total: 0, page: 1, pageSize: 20 };
  const allVisibleIds = useMemo(() => data.items.map((row) => row.id), [data.items]);
  const allSelected = allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.has(id));
  const someSelected = !allSelected && allVisibleIds.some((id) => selectedIds.has(id));

  const baseSearch = search || undefined;
  const countPublished = useQuery({
    queryKey: ['admin', 'venues', 'count', 'published', baseSearch],
    queryFn: () => api.adminListVenues({ q: baseSearch, status: 'PUBLISHED', pageSize: 1 }),
    staleTime: 30_000,
  });
  const countPartner = useQuery({
    queryKey: ['admin', 'venues', 'count', 'partner', baseSearch],
    queryFn: () => api.adminListVenues({ q: baseSearch, isPartner: true, pageSize: 1 }),
    staleTime: 30_000,
  });
  const countHomepage = useQuery({
    queryKey: ['admin', 'venues', 'count', 'homepage', baseSearch],
    queryFn: () => api.adminListVenues({ q: baseSearch, showOnHome: true, pageSize: 1 }),
    staleTime: 30_000,
  });
  const countAll = useQuery({
    queryKey: ['admin', 'venues', 'count', 'all', baseSearch],
    queryFn: () => api.adminListVenues({ q: baseSearch, pageSize: 1 }),
    staleTime: 30_000,
  });

  const pillCounts = {
    all: countAll.data?.total ?? data.total,
    published: countPublished.data?.total ?? 0,
    partner: countPartner.data?.total ?? 0,
    homepage: countHomepage.data?.total ?? 0,
  };

  const pillClass = (key: PillKey): string =>
    pill === key
      ? 'admin-soft-pill border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]'
      : 'admin-soft-pill hover:border-slate-300 hover:bg-slate-100';

  const setPillAndReset = (next: PillKey): void => {
    setPill(next);
    setPage(1);
    if (next !== 'published') setStatusFilter('');
  };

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

  useEffect(() => {
    setSelectedIds(new Set());
  }, [search, statusFilter, pill, page]);

  function runSingleQuickAction(row: VenueRow, patch: AdminVenueUpdate): void {
    if (patch.status === 'PUBLISHED') {
      setPendingPublishAction({ kind: 'single', id: row.id, name: row.name });
      return;
    }

    quickUpdate.mutate({ id: row.id, patch });
  }

  function runBulkAction(action: AdminVenueBulkAction): void {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      return;
    }

    if (action === 'publish') {
      setPendingPublishAction({ kind: 'bulk', ids, count: ids.length });
      return;
    }

    if (action === 'delete') {
      setPendingDeleteAction({ kind: 'bulk', ids, count: ids.length });
      return;
    }

    bulkAction.mutate({ ids, action });
  }

  function confirmDelete(): void {
    if (!pendingDeleteAction) return;
    deleteVenue.mutate(pendingDeleteAction);
  }

  function confirmPublish(): void {
    if (!pendingPublishAction) return;

    if (pendingPublishAction.kind === 'single') {
      quickUpdate.mutate({
        id: pendingPublishAction.id,
        patch: { status: 'PUBLISHED' },
      });
    } else {
      bulkAction.mutate({
        ids: pendingPublishAction.ids,
        action: 'publish',
      });
    }

    setPendingPublishAction(null);
  }

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Venue operations"
        title="Venue inventory"
        description="Search, review, and maintain the venue catalog used by your team."
        refreshing={query.isFetching && !query.isLoading}
        onRefresh={() => void queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] })}
        actions={
          <>
            <Link to="/venues/import" className="admin-btn-secondary">
              <AdminIcon name="note" className="h-4 w-4" />
              Bulk import
            </Link>
            <Link to="/venues/new" className="admin-btn-primary">
              <AdminIcon name="plus" className="h-4 w-4" />
              Add venue
            </Link>
          </>
        }
      />

      <AdminFilterBar
        footer={
          <>
            <button type="button" className={pillClass('all')} onClick={() => setPillAndReset('all')}>
              <AdminIcon name="layers" className="h-4 w-4" />
              {pillCounts.all.toLocaleString('en-IN')} total venues
            </button>
            <button type="button" className={pillClass('published')} onClick={() => setPillAndReset('published')}>
              <AdminIcon name="sparkles" className="h-4 w-4" />
              {pillCounts.published.toLocaleString('en-IN')} published
            </button>
            <button type="button" className={pillClass('partner')} onClick={() => setPillAndReset('partner')}>
              <AdminIcon name="user" className="h-4 w-4" />
              {pillCounts.partner.toLocaleString('en-IN')} partner venues
            </button>
            <button type="button" className={pillClass('homepage')} onClick={() => setPillAndReset('homepage')}>
              <AdminIcon name="home" className="h-4 w-4" />
              {pillCounts.homepage.toLocaleString('en-IN')} on homepage
            </button>
            {pill !== 'all' ? (
              <button
                type="button"
                onClick={() => setPillAndReset('all')}
                className="admin-soft-pill border-dashed text-slate-500 hover:border-slate-400 hover:text-slate-700"
              >
                <AdminIcon name="close" className="h-4 w-4" />
                Clear filter
              </button>
            ) : null}
          </>
        }
      >
        <div className="md:col-span-2 xl:col-span-3">
          <AdminFilterField label="Search">
            <div className="relative">
              <AdminIcon
                name="search"
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                className="admin-input pl-11"
                placeholder="Search by venue name, city, or slug"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </AdminFilterField>
        </div>

        <AdminFilterField label="Status">
          <select
            className="admin-select"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as typeof statusFilter);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminFilterField>
      </AdminFilterBar>

      {selectedIds.size > 0 ? (
        <div
          role="region"
          aria-label="Bulk venue actions"
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 shadow-sm"
        >
          <span className="text-sm font-semibold text-slate-800">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            {BULK_ACTIONS.map((action) => (
              <button
                key={action.action}
                type="button"
                className="admin-btn-secondary"
                onClick={() => runBulkAction(action.action)}
                disabled={bulkAction.isPending}
              >
                {action.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="admin-btn-danger ml-auto"
            onClick={() => {
              const ids = Array.from(selectedIds);
              if (ids.length > 0) {
                setPendingDeleteAction({ kind: 'bulk', ids, count: ids.length });
              }
            }}
            disabled={bulkAction.isPending || deleteVenue.isPending}
          >
            <AdminIcon name="close" className="h-4 w-4" />
            Delete permanently
          </button>
          <button
            type="button"
            className="admin-soft-pill border-dashed text-slate-500 hover:border-slate-400 hover:text-slate-700"
            onClick={clearSelection}
          >
            <AdminIcon name="close" className="h-4 w-4" />
            Clear selection
          </button>
        </div>
      ) : null}

      <AdminTableShell
        footer={<AdminPagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
      >
        <thead>
          <tr>
            <AdminTableHeadCell className="w-10">
              <input
                type="checkbox"
                aria-label="Select all visible venues"
                className="admin-checkbox"
                checked={allSelected}
                ref={(node) => {
                  if (node) node.indeterminate = someSelected;
                }}
                onChange={toggleAllVisible}
              />
            </AdminTableHeadCell>
            <AdminTableHeadCell>Name</AdminTableHeadCell>
            <AdminTableHeadCell>Location</AdminTableHeadCell>
            <AdminTableHeadCell>Type</AdminTableHeadCell>
            <AdminTableHeadCell>Capacity</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell>Updated</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {query.isLoading ? (
            <tr>
              <AdminTableCell colSpan={8}>
                <div className="py-10">
                  <LogoLoader label="Loading venues…" size={72} />
                </div>
              </AdminTableCell>
            </tr>
          ) : data.items.length === 0 ? (
            <tr>
              <AdminTableCell colSpan={8} className="p-0">
                <AdminEmptyState
                  illustration="/theme/illustrations/rocket.png"
                  title="No venues match the current filters"
                  description="Adjust the search or status filter, or create a new venue to populate the admin inventory."
                  action={
                    <Link to="/venues/new" className="admin-btn-primary">
                      <AdminIcon name="plus" className="h-4 w-4" />
                      Create venue
                    </Link>
                  }
                />
              </AdminTableCell>
            </tr>
          ) : (
            data.items.map((row) => (
              <tr key={row.id} className={selectedIds.has(row.id) ? 'bg-slate-50/60' : undefined}>
                <AdminTableCell>
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.name}`}
                    className="admin-checkbox"
                    checked={selectedIds.has(row.id)}
                    onChange={() => toggleOne(row.id)}
                  />
                </AdminTableCell>
                <AdminTableCell>
                  <div className="min-w-[220px]">
                    <p className="font-semibold text-slate-950">{row.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{row.slug}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {row.isPartner ? <AdminStatusBadge label="Partner" tone="info" /> : null}
                      {row.showOnHome ? (
                        <AdminStatusBadge
                          label={row.homeSortOrder !== null ? `Homepage #${row.homeSortOrder}` : 'Homepage'}
                          tone="success"
                        />
                      ) : null}
                    </div>
                  </div>
                </AdminTableCell>
                <AdminTableCell>
                  <div className="min-w-[170px]">
                    <p className="font-medium text-slate-800">{row.city}</p>
                    <p className="mt-1 text-sm text-slate-500">{row.locality ?? '—'}</p>
                  </div>
                </AdminTableCell>
                <AdminTableCell>{row.venueType ?? 'Venue'}</AdminTableCell>
                <AdminTableCell>{row.capacityMax.toLocaleString('en-IN')}</AdminTableCell>
                <AdminTableCell>
                  <AdminStatusBadge
                    label={row.status.charAt(0) + row.status.slice(1).toLowerCase()}
                    tone={statusTone[row.status]}
                  />
                </AdminTableCell>
                <AdminTableCell>{formatDate(row.updatedAt.slice(0, 10))}</AdminTableCell>
                <AdminTableCell className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    <Link to={`/venues/${row.id}`} className="admin-btn-secondary">
                      <AdminIcon name="edit" className="h-4 w-4" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      disabled={pendingRowId === row.id}
                      onClick={() =>
                        runSingleQuickAction(row, {
                          status: row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
                        })
                      }
                      className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {row.status === 'PUBLISHED' ? 'Move to draft' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      disabled={pendingRowId === row.id}
                      onClick={() =>
                        quickUpdate.mutate({
                          id: row.id,
                          patch: {
                            status: row.status === 'ARCHIVED' ? 'DRAFT' : 'ARCHIVED',
                            ...(row.status === 'ARCHIVED' ? {} : { showOnHome: false, homeSortOrder: null }),
                          },
                        })
                      }
                      className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {row.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      disabled={pendingRowId === row.id || (row.status === 'ARCHIVED' && !row.showOnHome)}
                      onClick={() =>
                        quickUpdate.mutate({
                          id: row.id,
                          patch: {
                            showOnHome: !row.showOnHome,
                            homeSortOrder: row.showOnHome ? null : row.homeSortOrder ?? 1,
                          },
                        })
                      }
                      className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {row.showOnHome ? 'Remove home' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      disabled={pendingRowId === row.id || deleteVenue.isPending}
                      onClick={() =>
                        quickUpdate.mutate({
                          id: row.id,
                          patch: {
                            isPartner: !row.isPartner,
                          },
                        })
                      }
                      className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {row.isPartner ? 'Remove partner' : 'Partner'}
                    </button>
                    <button
                      type="button"
                      disabled={deleteVenue.isPending}
                      onClick={() =>
                        setPendingDeleteAction({ kind: 'single', id: row.id, name: row.name })
                      }
                      className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <AdminIcon name="close" className="h-4 w-4" />
                      Delete
                    </button>
                  </div>
                </AdminTableCell>
              </tr>
            ))
          )}
        </tbody>
      </AdminTableShell>

      {pendingDeleteAction ? (
        <AdminModalShell
          title="Delete venue permanently?"
          eyebrow="Cannot be undone"
          subtitle={
            pendingDeleteAction.kind === 'single'
              ? `“${pendingDeleteAction.name}” will be permanently removed from the venue catalogue and public website.`
              : `${pendingDeleteAction.count} selected venues will be permanently removed from the venue catalogue and public website.`
          }
          onClose={() => {
            if (!deleteVenue.isPending) setPendingDeleteAction(null);
          }}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={deleteVenue.isPending}
                onClick={() => setPendingDeleteAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                disabled={deleteVenue.isPending}
                onClick={confirmDelete}
              >
                {deleteVenue.isPending ? 'Deleting…' : 'Delete permanently'}
              </button>
            </>
          }
        >
          <div className="admin-alert-danger">
            This permanently deletes the venue record, its spaces, media links, and enquiry
            suggestions. Existing enquiries keep their history with the venue link cleared. This
            action cannot be reversed.
          </div>
        </AdminModalShell>
      ) : null}

      {pendingPublishAction ? (
        <AdminModalShell
          title="Confirm publish"
          eyebrow="Publishing safeguard"
          subtitle={
            pendingPublishAction.kind === 'single'
              ? `Publish ${pendingPublishAction.name} to the live venue catalog?`
              : `Publish ${pendingPublishAction.count} selected venues to the live venue catalog?`
          }
          onClose={() => setPendingPublishAction(null)}
          footer={
            <>
              <button type="button" onClick={() => setPendingPublishAction(null)} className="admin-btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={confirmPublish} className="admin-btn-primary">
                Confirm publish
              </button>
            </>
          }
        >
          <div className="admin-alert-info">
            Publishing should only happen after the venue data is reviewed. Confirm to continue.
          </div>
        </AdminModalShell>
      ) : null}
    </AdminPage>
  );
}

function describeVenueUpdate(name: string, patch: AdminVenueUpdate): string {
  if (patch.status === 'PUBLISHED') return `${name} is now published`;
  if (patch.status === 'DRAFT') return `${name} moved to draft`;
  if (patch.status === 'ARCHIVED') return `${name} has been archived`;
  if (patch.showOnHome === true) return `${name} is now featured on the homepage`;
  if (patch.showOnHome === false) return `${name} removed from the homepage`;
  if (patch.isPartner === true) return `${name} marked as VOMP partner`;
  if (patch.isPartner === false) return `${name} partner tag removed`;
  return `${name} updated`;
}

function describeBulkVenueUpdate(action: AdminVenueBulkAction, count: number): string {
  if (action === 'publish') return `${count} venues published`;
  if (action === 'move_to_draft') return `${count} venues moved to draft`;
  if (action === 'archive') return `${count} venues archived`;
  if (action === 'mark_partner') return `${count} venues marked as partners`;
  if (action === 'remove_partner') return `${count} venues removed from partner list`;
  if (action === 'feature_on_home') return `${count} venues featured on home`;
  if (action === 'delete') return `${count} venues permanently deleted`;
  return `${count} venues removed from home`;
}
