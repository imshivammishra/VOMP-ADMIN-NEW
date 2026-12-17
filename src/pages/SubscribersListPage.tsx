// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';
import type { Subscriber, SubscriberStatus } from '@vomp/types';
import { useState } from 'react';

import {
  AdminEmptyState,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminPage,
  AdminPageHeader,
  AdminPagination,
  SearchableLocationField,
  AdminSidePanel,
  AdminStatusBadge,
  type AdminStatusTone,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { formatDateTime, formatStatusLabel } from '@/lib/formatting';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

const STATUS_TONE: Record<SubscriberStatus, AdminStatusTone> = {
  SUBSCRIBED: 'success',
  UNSUBSCRIBED: 'default',
  BOUNCED: 'warning',
  SUPPRESSED: 'error',
};

const UNSUBSCRIBE_REASON_LABEL: Record<string, string> = {
  NO_LONGER_NEEDED: 'No longer needed',
  TOO_FREQUENT: 'Too frequent',
  NOT_RELEVANT: 'Not relevant',
  FOUND_MY_VENUE: 'I found my venue',
  NEVER_SUBSCRIBED: 'Did not subscribe',
  OTHER: 'Other',
};

// Status actions an operator can apply manually. Re-subscribing is reserved
// for genuine support cases; suppression is the compliance hard-stop that
// future campaigns must always honour.
const STATUS_ACTIONS: Array<{ to: SubscriberStatus; label: string }> = [
  { to: 'SUBSCRIBED', label: 'Re-subscribe' },
  { to: 'UNSUBSCRIBED', label: 'Unsubscribe' },
  { to: 'SUPPRESSED', label: 'Suppress' },
];

export function SubscribersListPage(): JSX.Element {
  const [status, setStatus] = useState<'' | SubscriberStatus>('SUBSCRIBED');
  const [city, setCity] = useState('');
  const [source, setSource] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Subscriber | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const filterOptionsQuery = useQuery({
    queryKey: ['admin', 'subscribers', 'filter-options'],
    queryFn: () => api.adminSubscriberFilterOptions(),
  });

  const filters = {
    status: status || undefined,
    city: city.trim() || undefined,
    source: source.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
    q: search.trim() || undefined,
  };

  const query = useQuery({
    queryKey: ['admin', 'subscribers', { ...filters, page }],
    queryFn: () => api.adminListSubscribers({ ...filters, page, pageSize: 20 }),
    placeholderData: (previous) => previous,
  });

  const data = query.data ?? { items: [] as Subscriber[], total: 0, page: 1, pageSize: 20 };

  const updateMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: SubscriberStatus }) =>
      api.adminUpdateSubscriber(id, { status: next }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'subscribers'] });
      setSelected(updated);
      toast({
        tone: 'success',
        title: `Subscriber marked ${formatStatusLabel(updated.status).toLowerCase()}`,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Update failed',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      api.adminExportSubscribers({
        status: status || undefined,
        city: city.trim() || undefined,
        source: source.trim() || undefined,
        from: from || undefined,
        to: to || undefined,
      }),
    onSuccess: ({ blob, fileName }) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast({ tone: 'success', title: 'Subscriber CSV downloaded' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Export failed',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const copyLinkMutation = useMutation({
    mutationFn: (id: string) => api.adminGenerateSubscriberUnsubscribeLink(id),
    onSuccess: async ({ unsubscribeUrl }) => {
      if (!navigator.clipboard?.writeText) {
        toast({
          tone: 'error',
          title: 'Clipboard unavailable',
          description: 'This browser session could not copy the unsubscribe link.',
        });
        return;
      }

      try {
        await navigator.clipboard.writeText(unsubscribeUrl);
        toast({
          tone: 'success',
          title: 'Unsubscribe link copied',
          description:
            'This generates a secure unsubscribe link. Existing unsubscribe links for this subscriber remain valid.',
        });
      } catch {
        toast({
          tone: 'error',
          title: 'Copy failed',
          description: 'The fresh unsubscribe link was generated, but clipboard access was denied.',
        });
      }
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not generate link',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const cityOptions = (filterOptionsQuery.data?.cities ?? []).map((name: string) => ({
    id: name,
    name,
  }));
  const sourceOptions = filterOptionsQuery.data?.sources ?? [];
  const selectedLinkBlocked = selected?.status === 'SUPPRESSED' || selected?.status === 'BOUNCED';

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Audience"
        title="Subscribers"
        description="Manage newsletter and campaign subscribers, review unsubscribe reasons, and export a clean send list."
      />

      <AdminFilterBar
        footer={
          <button
            type="button"
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
            className="admin-soft-pill hover:border-slate-300 hover:bg-slate-100"
          >
            <AdminIcon name="download" className="h-4 w-4" />
            {exportMutation.isPending ? 'Exporting…' : 'Export CSV'}
          </button>
        }
      >
        <AdminFilterField label="Status">
          <select
            className="admin-select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | SubscriberStatus);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="SUBSCRIBED">Subscribed</option>
            <option value="UNSUBSCRIBED">Unsubscribed</option>
            <option value="BOUNCED">Bounced</option>
            <option value="SUPPRESSED">Suppressed</option>
          </select>
        </AdminFilterField>

        <AdminFilterField label="Source">
          <select
            className="admin-select"
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All sources</option>
            {sourceOptions.map((option: string) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </AdminFilterField>

        <AdminFilterField label="City">
          <SearchableLocationField
            value={city}
            onValueChange={(value) => {
              setCity(value);
              setPage(1);
            }}
            options={cityOptions}
            onSelect={(option) => {
              setCity(option.name);
              setPage(1);
            }}
            placeholder={filterOptionsQuery.isLoading ? 'Loading cities…' : 'Search subscriber city'}
            emptyMessage={city.trim() ? 'No matching subscriber cities' : 'No subscriber cities yet'}
          />
        </AdminFilterField>

        <AdminFilterField label="Subscribed from">
          <input
            type="date"
            className="admin-input"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
        </AdminFilterField>

        <AdminFilterField label="Subscribed to">
          <input
            type="date"
            className="admin-input"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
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
                placeholder="Search by email or name"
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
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
              <AdminTableHeadCell>Subscriber</AdminTableHeadCell>
              <AdminTableHeadCell>Source</AdminTableHeadCell>
              <AdminTableHeadCell>Status</AdminTableHeadCell>
              <AdminTableHeadCell>Subscribed</AdminTableHeadCell>
              <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
            </tr>
          </thead>
          <tbody>
            {query.isLoading ? (
              <tr>
                <AdminTableCell colSpan={5}>
                  <div className="py-10">
                    <LogoLoader label="Loading subscribers…" size={72} />
                  </div>
                </AdminTableCell>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <AdminTableCell colSpan={5} className="p-0">
                  <AdminEmptyState
                    illustration="/theme/illustrations/timeline.png"
                    title="No subscribers found"
                    description="Adjust the status, source, or date range to surface the audience records you need."
                  />
                </AdminTableCell>
              </tr>
            ) : (
              data.items.map((row) => (
                <tr
                  key={row.id}
                  className={selected?.id === row.id ? 'bg-slate-50/60' : undefined}
                >
                  <AdminTableCell>
                    <div className="min-w-[220px]">
                      <p className="font-semibold text-slate-950">{row.email}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {row.name ?? 'No name captured'}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">{row.city ?? 'No city'}</p>
                    </div>
                  </AdminTableCell>
                  <AdminTableCell>{row.source ?? '—'}</AdminTableCell>
                  <AdminTableCell>
                    <AdminStatusBadge
                      label={formatStatusLabel(row.status)}
                      tone={STATUS_TONE[row.status]}
                    />
                  </AdminTableCell>
                  <AdminTableCell>{formatDateTime(row.subscribedAt)}</AdminTableCell>
                  <AdminTableCell className="text-right">
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      onClick={() => setSelected(row)}
                    >
                      <AdminIcon name="arrowRight" className="h-4 w-4" />
                      Review
                    </button>
                  </AdminTableCell>
                </tr>
              ))
            )}
          </tbody>
        </AdminTableShell>

        {selected ? (
          <AdminSidePanel
            title={selected.email}
            description={selected.name ?? undefined}
          >
            <dl className="flex flex-col gap-4 text-sm">
              <div>
                <dt className="font-label-caps uppercase tracking-widest text-slate-400">Status</dt>
                <dd className="mt-1">
                  <AdminStatusBadge
                    label={formatStatusLabel(selected.status)}
                    tone={STATUS_TONE[selected.status]}
                  />
                </dd>
              </div>
              <div>
                <dt className="font-label-caps uppercase tracking-widest text-slate-400">Source</dt>
                <dd className="mt-1 text-slate-700">{selected.source ?? '—'}</dd>
              </div>
              <div>
                <dt className="font-label-caps uppercase tracking-widest text-slate-400">City</dt>
                <dd className="mt-1 text-slate-700">{selected.city ?? '—'}</dd>
              </div>
              <div>
                <dt className="font-label-caps uppercase tracking-widest text-slate-400">
                  Consent captured
                </dt>
                <dd className="mt-1 text-slate-700">{formatDateTime(selected.consentAt ?? undefined)}</dd>
              </div>
              <div>
                <dt className="font-label-caps uppercase tracking-widest text-slate-400">
                  Subscribed
                </dt>
                <dd className="mt-1 text-slate-700">{formatDateTime(selected.subscribedAt)}</dd>
              </div>
              {selected.unsubscribedAt ? (
                <div>
                  <dt className="font-label-caps uppercase tracking-widest text-slate-400">
                    Unsubscribed
                  </dt>
                  <dd className="mt-1 text-slate-700">
                    {formatDateTime(selected.unsubscribedAt)}
                  </dd>
                </div>
              ) : null}
              {selected.unsubscribeReason ? (
                <div>
                  <dt className="font-label-caps uppercase tracking-widest text-slate-400">
                    Unsubscribe reason
                  </dt>
                  <dd className="mt-1 text-slate-700">
                    {UNSUBSCRIBE_REASON_LABEL[selected.unsubscribeReason] ??
                      selected.unsubscribeReason}
                  </dd>
                </div>
              ) : null}
              {selected.unsubscribeFeedback ? (
                <div>
                  <dt className="font-label-caps uppercase tracking-widest text-slate-400">
                    Feedback
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap text-slate-700">
                    {selected.unsubscribeFeedback}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-2 flex flex-col gap-2">
              <p className="font-label-caps text-xs uppercase tracking-widest text-slate-400">
                Unsubscribe link
              </p>
              <button
                type="button"
                className="admin-btn-secondary self-start"
                disabled={copyLinkMutation.isPending || selectedLinkBlocked}
                onClick={() => copyLinkMutation.mutate(selected.id)}
              >
                <AdminIcon name="download" className="h-4 w-4" />
                {copyLinkMutation.isPending ? 'Generating…' : 'Copy unsubscribe link'}
              </button>
              <p className="text-xs text-slate-500">
                {selectedLinkBlocked
                  ? 'Suppressed and bounced contacts are already blocked from campaigns, so link generation stays disabled.'
                  : 'Each fresh link invalidates the previously issued unsubscribe link for this contact.'}
              </p>
            </div>

            <div className="mt-2 flex flex-col gap-2">
              <p className="font-label-caps text-xs uppercase tracking-widest text-slate-400">
                Change status
              </p>
              <div className="flex flex-wrap gap-2">
                {STATUS_ACTIONS.filter((action) => action.to !== selected.status).map((action) => (
                  <button
                    key={action.to}
                    type="button"
                    className="admin-btn-secondary"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({ id: selected.id, next: action.to })
                    }
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          </AdminSidePanel>
        ) : null}
      </div>
    </AdminPage>
  );
}
