// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Reel,
  ReelBulkCreateResult,
  ReelCreate,
  ReelsListResponse,
  ReelUpdate,
} from '@vomp/types';
import { api } from '@vomp/sdk';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  AdminEmptyState,
  AdminField,
  AdminIcon,
  AdminMetricCard,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminStatusBadge,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

const MAX_BULK_LINES = 100;

type ReelFormState = {
  url: string;
  title: string;
  venueName: string;
  location: string;
  thumbnailUrl: string;
  isActive: boolean;
};

const EMPTY_REEL_FORM: ReelFormState = {
  url: '',
  title: '',
  venueName: '',
  location: '',
  thumbnailUrl: '',
  isActive: true,
};

function formFromReel(reel: Reel): ReelFormState {
  return {
    url: reel.videoUrl,
    title: reel.title,
    venueName: reel.venueName ?? '',
    location: reel.location ?? '',
    thumbnailUrl: reel.thumbnailUrl,
    isActive: reel.isActive,
  };
}

function countBulkLines(input: string): number {
  return input
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0).length;
}

export function ReelsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [bulkInput, setBulkInput] = useState('');
  const [bulkResult, setBulkResult] = useState<ReelBulkCreateResult | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<ReelFormState>(EMPTY_REEL_FORM);
  const [editingReel, setEditingReel] = useState<Reel | null>(null);
  const [editForm, setEditForm] = useState<ReelFormState>(EMPTY_REEL_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Reel | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden'>('all');

  const reelsQuery = useQuery({
    queryKey: ['admin', 'reels'],
    queryFn: () => api.adminListReels(),
  });

  const reels = useMemo(() => reelsQuery.data?.items ?? [], [reelsQuery.data?.items]);
  const activeCount = reels.filter((reel) => reel.isActive).length;
  const isFiltered = search.trim().length > 0 || statusFilter !== 'all';
  const filteredReels = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return reels.filter((reel) => {
      if (statusFilter === 'active' && !reel.isActive) return false;
      if (statusFilter === 'hidden' && reel.isActive) return false;
      if (!needle) return true;
      return [reel.title, reel.videoId, reel.venueName ?? '', reel.location ?? ''].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [reels, search, statusFilter]);

  const invalidateReels = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', 'reels'] });

  const bulkCreate = useMutation({
    mutationFn: (input: string) => api.adminBulkCreateReels({ input }),
    onSuccess: async (result) => {
      setBulkResult(result);
      if (result.created.length > 0) {
        setBulkInput('');
      }
      await invalidateReels();
      toast({
        tone: result.created.length > 0 ? 'success' : 'info',
        title:
          result.created.length > 0
            ? `${result.created.length} reel${result.created.length === 1 ? '' : 's'} added`
            : 'No new reels added',
        description:
          result.skipped.length > 0
            ? `${result.skipped.length} line${result.skipped.length === 1 ? '' : 's'} skipped — review the import report below.`
            : undefined,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Bulk reel import failed',
        description: toErrorMessage(error, 'Paste one YouTube Shorts link per line and retry.'),
      });
    },
  });

  const createReel = useMutation({
    mutationFn: (body: ReelCreate) => api.adminCreateReel(body),
    onSuccess: async () => {
      setCreateOpen(false);
      setCreateForm(EMPTY_REEL_FORM);
      await invalidateReels();
      toast({ tone: 'success', title: 'Reel added' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not add reel',
        description: toErrorMessage(error, 'Check the YouTube link and try again.'),
      });
    },
  });

  const updateReel = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ReelUpdate }) =>
      api.adminUpdateReel(id, body),
    onSuccess: async () => {
      setEditingReel(null);
      await invalidateReels();
      toast({ tone: 'success', title: 'Reel updated' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update reel',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const deleteReel = useMutation({
    mutationFn: (id: string) => api.adminDeleteReel(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await invalidateReels();
      toast({ tone: 'success', title: 'Reel permanently deleted' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not delete reel',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const reorderReels = useMutation({
    mutationFn: (ids: string[]) => api.adminReorderReels({ ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ['admin', 'reels'] });
      const previous = queryClient.getQueryData<ReelsListResponse>(['admin', 'reels']);
      if (previous) {
        const byId = new Map(previous.items.map((reel) => [reel.id, reel]));
        const reordered = ids
          .map((id) => byId.get(id))
          .filter((reel): reel is Reel => Boolean(reel));
        for (const reel of previous.items) {
          if (!ids.includes(reel.id)) reordered.push(reel);
        }
        queryClient.setQueryData<ReelsListResponse>(['admin', 'reels'], {
          items: reordered.map((reel, index) => ({ ...reel, sortOrder: (index + 1) * 10 })),
        });
      }
      return { previous };
    },
    onSuccess: (response) => {
      queryClient.setQueryData(['admin', 'reels'], response);
    },
    onError: (error, _ids, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['admin', 'reels'], context.previous);
      }
      toast({
        tone: 'error',
        title: 'Could not reorder reels',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  function moveReel(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= reels.length) return;
    const next = [...reels];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    reorderReels.mutate(next.map((reel) => reel.id));
  }

  function toggleReel(reel: Reel): void {
    updateReel.mutate({ id: reel.id, body: { isActive: !reel.isActive } });
  }

  function submitBulk(): void {
    if (!bulkInput.trim()) return;
    bulkCreate.mutate(bulkInput);
  }

  function submitCreate(): void {
    if (!createForm.url.trim()) return;
    createReel.mutate({
      url: createForm.url.trim(),
      title: createForm.title.trim() || undefined,
      venueName: createForm.venueName.trim() || null,
      location: createForm.location.trim() || null,
      thumbnailUrl: createForm.thumbnailUrl.trim() || null,
      isActive: createForm.isActive,
    });
  }

  function openEdit(reel: Reel): void {
    setEditingReel(reel);
    setEditForm(formFromReel(reel));
  }

  function submitEdit(): void {
    if (!editingReel) return;
    const body: ReelUpdate = {
      venueName: editForm.venueName.trim() || null,
      location: editForm.location.trim() || null,
      isActive: editForm.isActive,
    };
    const url = editForm.url.trim();
    if (url) body.url = url;
    const title = editForm.title.trim();
    if (title) body.title = title;
    const thumbnail = editForm.thumbnailUrl.trim();
    // Only send the thumbnail when the admin actually changed it. Leaving the
    // field untouched keeps the stored thumbnail; changing the video URL with
    // an untouched field lets the server switch to the new YouTube poster.
    if (thumbnail !== editingReel.thumbnailUrl) {
      body.thumbnailUrl = thumbnail || null;
    }
    updateReel.mutate({ id: editingReel.id, body });
  }

  const bulkLineCount = countBulkLines(bulkInput);
  const isBusy =
    bulkCreate.isPending ||
    createReel.isPending ||
    updateReel.isPending ||
    deleteReel.isPending ||
    reorderReels.isPending;

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Content ops"
        title="Reels & video stories"
        description="Manage the YouTube Shorts shown in the public home page “Moments Worth Experiencing” section. Paste many Shorts links at once to bulk import."
        actions={
          <>
            <Link to="/settings/reels" className="admin-btn-secondary">
              <AdminIcon name="settings" className="h-4 w-4" />
              Reel settings
            </Link>
            <button
              type="button"
              className="admin-btn-primary"
              onClick={() => {
                setCreateForm(EMPTY_REEL_FORM);
                setCreateOpen(true);
              }}
            >
              <AdminIcon name="plus" className="h-4 w-4" />
              Add reel
            </button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <AdminMetricCard
          label="Total reels"
          value={reels.length.toLocaleString('en-IN')}
          icon="image"
          tone="sky"
          footer="All reels in the library"
        />
        <AdminMetricCard
          label="Active on website"
          value={activeCount.toLocaleString('en-IN')}
          icon="checkCircle"
          tone="emerald"
          footer="Shown in the public reels rail"
        />
        <AdminMetricCard
          label="Hidden"
          value={(reels.length - activeCount).toLocaleString('en-IN')}
          icon="eyeOff"
          tone="amber"
          footer="Kept in admin but not shown publicly"
        />
      </div>

      <AdminPanel
        title="Bulk add YouTube Shorts"
        eyebrow="Fast import"
        actions={
          <span className="text-xs text-slate-500">
            {bulkLineCount} / {MAX_BULK_LINES} lines
          </span>
        }
      >
        <div className="space-y-4">
          <p className="max-w-4xl text-sm leading-6 text-slate-500">
            Paste one YouTube Shorts link per line. Optional metadata can follow the link using
            pipes: <code>link | title | venue name | city</code>. Watch, youtu.be, embed links and
            bare 11-character video IDs are also accepted. Duplicate videos are skipped
            automatically.
          </p>
          <AdminField label="YouTube Shorts links" hint="One link per line. Up to 100 links per batch.">
            <textarea
              className="admin-textarea min-h-[180px] font-mono text-[12.5px]"
              placeholder={'https://www.youtube.com/shorts/kboDgh9st7k\nhttps://youtu.be/6ioKDpyfn5o | Yaan Wellness | Yaan Wellness | Udaipur'}
              value={bulkInput}
              onChange={(event) => setBulkInput(event.target.value)}
            />
          </AdminField>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
              disabled={bulkCreate.isPending || bulkLineCount === 0 || bulkLineCount > MAX_BULK_LINES}
              onClick={submitBulk}
            >
              <AdminIcon name="plus" className="h-4 w-4" />
              {bulkCreate.isPending
                ? 'Importing…'
                : `Import ${bulkLineCount || ''} reel${bulkLineCount === 1 ? '' : 's'}`.trim()}
            </button>
            {bulkInput ? (
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={bulkCreate.isPending}
                onClick={() => setBulkInput('')}
              >
                Clear
              </button>
            ) : null}
            {bulkLineCount > MAX_BULK_LINES ? (
              <span className="text-sm font-medium text-rose-600">
                Too many lines. Split into batches of {MAX_BULK_LINES} or fewer.
              </span>
            ) : null}
          </div>

          {bulkResult ? (
            <div className="space-y-3 rounded-[10px] border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <AdminStatusBadge
                  label={`${bulkResult.created.length} added`}
                  tone={bulkResult.created.length > 0 ? 'success' : 'default'}
                />
                <AdminStatusBadge
                  label={`${bulkResult.skipped.length} skipped`}
                  tone={bulkResult.skipped.length > 0 ? 'warning' : 'default'}
                />
                <span className="text-xs text-slate-500">
                  {bulkResult.totalLines} non-empty line{bulkResult.totalLines === 1 ? '' : 's'} processed
                </span>
              </div>
              {bulkResult.skipped.length > 0 ? (
                <ul className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
                  {bulkResult.skipped.map((item) => (
                    <li
                      key={`${item.lineNumber}-${item.value}`}
                      className="flex flex-wrap items-start gap-2 rounded-[8px] bg-white px-3 py-2"
                    >
                      <span className="font-semibold text-slate-700">Line {item.lineNumber}</span>
                      <AdminStatusBadge
                        label={item.reason === 'duplicate' ? 'Duplicate' : 'Invalid'}
                        tone={item.reason === 'duplicate' ? 'warning' : 'error'}
                      />
                      <span className="min-w-0 break-all text-slate-500">{item.value}</span>
                      <span className="w-full text-slate-500">{item.message}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </AdminPanel>

      <AdminPanel
        title="Reel library"
        eyebrow="Display order"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-xs text-slate-500">
              {isFiltered
                ? `Showing ${filteredReels.length} of ${reels.length} reels`
                : 'Use the arrows to change the order shown on the website.'}
            </span>
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={reelsQuery.isFetching}
              onClick={() => void reelsQuery.refetch()}
            >
              <AdminIcon name="refresh" className="h-4 w-4" />
              {reelsQuery.isFetching ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        }
      >
        {reelsQuery.isLoading ? (
          <LogoLoader label="Loading reels…" className="py-12" />
        ) : reelsQuery.isError ? (
          <AdminEmptyState
            illustration="/theme/illustrations/timeline.png"
            title="Could not load reels"
            description={toErrorMessage(reelsQuery.error, 'Please retry in a moment.')}
            action={
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => void reelsQuery.refetch()}
              >
                Retry
              </button>
            }
          />
        ) : reels.length === 0 ? (
          <AdminEmptyState
            illustration="/brand/vomp-logo.png"
            title="No reels yet"
            description="Add a single YouTube Short above or paste a list of Shorts links to bulk import the first reels."
            action={
              <button
                type="button"
                className="admin-btn-primary"
                onClick={() => {
                  setCreateForm(EMPTY_REEL_FORM);
                  setCreateOpen(true);
                }}
              >
                <AdminIcon name="plus" className="h-4 w-4" />
                Add reel
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                className="admin-input max-w-xs"
                value={search}
                placeholder="Search title, video ID, venue or city"
                aria-label="Search reels"
                onChange={(event) => setSearch(event.target.value)}
              />
              {(
                [
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['hidden', 'Hidden'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={
                    statusFilter === value
                      ? 'admin-soft-pill border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'admin-soft-pill hover:border-slate-300 hover:bg-slate-100'
                  }
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
              {isFiltered ? (
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                  }}
                >
                  Clear filters
                </button>
              ) : null}
            </div>
            {filteredReels.length === 0 ? (
              <AdminEmptyState
                illustration="/theme/illustrations/timeline.png"
                title="No reels match your filters"
                description="Try a different search term or clear the active/hidden filter."
                action={
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                    }}
                  >
                    Clear filters
                  </button>
                }
              />
            ) : (
              <ul className="divide-y divide-[var(--gray-150)]">
                {filteredReels.map((reel) => {
                  const reelIndex = reels.findIndex((item) => item.id === reel.id);
                  return (
                    <li
                      key={reel.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            className="admin-icon-btn !h-7 !w-7"
                            aria-label={`Move ${reel.title} up`}
                            disabled={isFiltered || reelIndex <= 0 || reorderReels.isPending}
                            onClick={() => moveReel(reelIndex, -1)}
                          >
                            <AdminIcon name="chevronDown" className="h-4 w-4 rotate-180" />
                          </button>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {reelIndex + 1}
                          </span>
                          <button
                            type="button"
                            className="admin-icon-btn !h-7 !w-7"
                            aria-label={`Move ${reel.title} down`}
                            disabled={
                              isFiltered ||
                              reelIndex === reels.length - 1 ||
                              reorderReels.isPending
                            }
                            onClick={() => moveReel(reelIndex, 1)}
                          >
                            <AdminIcon name="chevronDown" className="h-4 w-4" />
                          </button>
                        </div>
                        <a
                          href={reel.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="relative block h-20 w-14 shrink-0 overflow-hidden rounded-[8px] bg-slate-900"
                        >
                          <img
                            src={reel.thumbnailUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        </a>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {reel.title}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                            {reel.videoId}
                          </p>
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {[reel.venueName, reel.location].filter(Boolean).join(' · ') ||
                              'No venue metadata'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <AdminStatusBadge
                              label={reel.isActive ? 'Active' : 'Hidden'}
                              tone={reel.isActive ? 'success' : 'warning'}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        <button
                          type="button"
                          className="admin-btn-secondary"
                          disabled={isBusy}
                          onClick={() => toggleReel(reel)}
                        >
                          <AdminIcon
                            name={reel.isActive ? 'eyeOff' : 'eye'}
                            className="h-4 w-4"
                          />
                          {reel.isActive ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          className="admin-btn-secondary"
                          onClick={() => openEdit(reel)}
                        >
                          <AdminIcon name="edit" className="h-4 w-4" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-btn-danger"
                          onClick={() => setDeleteTarget(reel)}
                        >
                          <AdminIcon name="close" className="h-4 w-4" />
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </AdminPanel>

      {createOpen ? (
        <AdminModalShell
          title="Add reel"
          eyebrow="YouTube Shorts"
          subtitle="Paste a YouTube Shorts, watch, youtu.be, or embed link. Leave the title empty to fetch it from YouTube automatically."
          onClose={() => setCreateOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                disabled={createReel.isPending || !createForm.url.trim()}
                onClick={submitCreate}
              >
                {createReel.isPending ? 'Adding…' : 'Add reel'}
              </button>
            </>
          }
        >
          <ReelFormFields form={createForm} onChange={setCreateForm} />
        </AdminModalShell>
      ) : null}

      {editingReel ? (
        <AdminModalShell
          title="Edit reel"
          eyebrow="YouTube Shorts"
          subtitle={`Video ID: ${editingReel.videoId}`}
          onClose={() => setEditingReel(null)}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setEditingReel(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                disabled={updateReel.isPending || !editForm.title.trim()}
                onClick={submitEdit}
              >
                {updateReel.isPending ? 'Saving…' : 'Save reel'}
              </button>
            </>
          }
        >
          <ReelFormFields form={editForm} onChange={setEditForm} editing />
        </AdminModalShell>
      ) : null}

      {deleteTarget ? (
        <AdminModalShell
          title="Delete reel permanently?"
          eyebrow="Cannot be undone"
          subtitle={`“${deleteTarget.title}” will be removed from the reel library and hidden from the public website immediately.`}
          onClose={() => setDeleteTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                disabled={deleteReel.isPending}
                onClick={() => deleteReel.mutate(deleteTarget.id)}
              >
                {deleteReel.isPending ? 'Deleting…' : 'Delete permanently'}
              </button>
            </>
          }
        >
          <div className="admin-alert-danger">
            This action permanently deletes the reel record. The YouTube video itself is not
            affected.
          </div>
        </AdminModalShell>
      ) : null}
    </AdminPage>
  );
}

function ReelFormFields({
  form,
  onChange,
  editing = false,
}: {
  form: ReelFormState;
  onChange: (next: ReelFormState) => void;
  editing?: boolean;
}): JSX.Element {
  return (
    <div className="grid gap-4">
      <AdminField
        label="YouTube link or video ID"
        required={!editing}
        hint="Shorts, watch, youtu.be, embed links, or an 11-character video ID."
      >
        <input
          className="admin-input"
          value={form.url}
          placeholder="https://www.youtube.com/shorts/kboDgh9st7k"
          onChange={(event) => onChange({ ...form, url: event.target.value })}
        />
      </AdminField>
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField
          label="Title"
          hint={editing ? undefined : 'Optional — fetched from YouTube when empty.'}
        >
          <input
            className="admin-input"
            value={form.title}
            placeholder="Short title shown in admin"
            onChange={(event) => onChange({ ...form, title: event.target.value })}
          />
        </AdminField>
        <AdminField label="Venue name" hint="Optional.">
          <input
            className="admin-input"
            value={form.venueName}
            placeholder="e.g. Yaan Wellness"
            onChange={(event) => onChange({ ...form, venueName: event.target.value })}
          />
        </AdminField>
        <AdminField label="City / location" hint="Optional.">
          <input
            className="admin-input"
            value={form.location}
            placeholder="e.g. Udaipur"
            onChange={(event) => onChange({ ...form, location: event.target.value })}
          />
        </AdminField>
        <AdminField
          label="Custom thumbnail URL"
          hint="Optional — leave empty or clear it to use the YouTube poster."
        >
          <input
            className="admin-input"
            value={form.thumbnailUrl}
            placeholder="https://…"
            onChange={(event) => onChange({ ...form, thumbnailUrl: event.target.value })}
          />
        </AdminField>
      </div>
      <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <input
          type="checkbox"
          className="admin-checkbox"
          checked={form.isActive}
          onChange={(event) => onChange({ ...form, isActive: event.target.checked })}
        />
        Show this reel on the public website
      </label>
    </div>
  );
}
