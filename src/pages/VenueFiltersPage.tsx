// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type AdminVenueFilterControl,
  type AdminVenueFilterCreate,
  type VenueFilterGroup,
  type VenueFilterOption,
} from '@vomp/types';
import { api } from '@vomp/sdk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  AdminField,
  AdminFormSection,
  AdminIcon,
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
import { useToast } from '@/lib/toast';
import { adminVenueFilterCreateSchema } from '@vomp/types';

const groups: Array<{ value: VenueFilterGroup; label: string }> = [
  { value: 'QUICK_FILTER', label: 'Quick chips' },
  { value: 'VENUE_TYPE', label: 'Venue type' },
  { value: 'GUEST_COUNT', label: 'No of guests' },
  { value: 'FOOD_PREFERENCE', label: 'Food preference' },
  { value: 'VENUE_AREA', label: 'Venue area' },
  { value: 'FACILITY', label: 'Facilities' },
  { value: 'ROOM_COUNT', label: 'Room counts' },
  { value: 'RATING', label: 'Ratings' },
  { value: 'REVIEW_LABEL', label: 'Review labels' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'BADGE', label: 'Badges' },
];

const defaultValues: AdminVenueFilterCreate = {
  group: 'VENUE_TYPE',
  label: '',
  value: '',
  icon: '',
  parentLabel: '',
  sortOrder: 0,
  isActive: true,
};

export function VenueFiltersPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const publicControlsHydrated = useRef(false);
  const [page, setPage] = useState(1);
  const [group, setGroup] = useState<VenueFilterGroup | ''>('');
  const [editing, setEditing] = useState<VenueFilterOption | null>(null);
  const [publicControls, setPublicControls] = useState<AdminVenueFilterControl[]>([]);

  const filtersQuery = useQuery({
    queryKey: ['admin', 'venue-filters', { page, group }],
    queryFn: () =>
      api.adminListVenueFilters({
        page,
        pageSize: 20,
        group: group || undefined,
        includeInactive: true,
        sort: 'sort_order',
      }),
  });

  const publicControlsQuery = useQuery({
    queryKey: ['admin', 'venue-filters', 'config'],
    queryFn: () => api.adminListVenueFilterControls(),
  });

  const form = useForm<AdminVenueFilterCreate>({
    resolver: zodResolver(adminVenueFilterCreateSchema),
    defaultValues,
  });

  useEffect(() => {
    if (!editing) {
      form.reset(defaultValues);
      return;
    }
    form.reset({
      group: editing.group,
      label: editing.label,
      value: editing.value,
      icon: editing.icon ?? '',
      parentLabel: editing.parentLabel ?? '',
      sortOrder: editing.sortOrder,
      isActive: editing.isActive,
    });
  }, [editing, form]);

  useEffect(() => {
    if (!publicControlsQuery.data || publicControlsHydrated.current) return;
    setPublicControls(publicControlsQuery.data.items);
    publicControlsHydrated.current = true;
  }, [publicControlsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (values: AdminVenueFilterCreate) =>
      editing
        ? api.adminUpdateVenueFilter(editing.id, values)
        : api.adminCreateVenueFilter(values),
    onSuccess: async () => {
      setEditing(null);
      form.reset(defaultValues);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'venue-filters'] });
      await queryClient.invalidateQueries({ queryKey: ['public', 'venue-filters'] });
      toast({ tone: 'success', title: 'Filter option saved' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not save filter option',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.adminDeleteVenueFilter(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'venue-filters'] });
      await queryClient.invalidateQueries({ queryKey: ['public', 'venue-filters'] });
      toast({ tone: 'success', title: 'Filter option deleted' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not delete filter option',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const publicControlsMutation = useMutation({
    mutationFn: (items: AdminVenueFilterControl[]) =>
      api.updateAdminVenueFilterControls({
        items: items.map((item) => ({
          key: item.key,
          sortOrder: item.sortOrder,
          isVisible: item.isVisible,
          isActive: item.isActive,
        })),
      }),
    onSuccess: async (response) => {
      setPublicControls(response.items);
      publicControlsHydrated.current = true;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'venue-filters'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'venue-filters'] }),
      ]);
      toast({ tone: 'success', title: 'Public listing controls updated' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update public listing controls',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const publicControlsDirty = useMemo(() => {
    const current = publicControlsQuery.data?.items ?? [];
    return JSON.stringify(current) !== JSON.stringify(publicControls);
  }, [publicControls, publicControlsQuery.data?.items]);

  if (filtersQuery.isLoading || publicControlsQuery.isLoading) {
    return <LogoLoader label="Loading filters..." className="py-16" />;
  }

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Discovery controls"
        title="Venue filters"
        description="Manage the exact filter values shown on the public wedding venues page without changing the frontend layout."
        meta={<AdminStatusBadge label="Live on public site" tone="success" />}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-5">
          <div className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Public listing layout
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950">Visible filters and order</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                  Control which filter groups appear on the public venues page, whether they remain active, and the exact order they render in.
                </p>
              </div>
              <AdminStatusBadge
                label={publicControlsDirty ? 'Unsaved changes' : 'Saved'}
                tone={publicControlsDirty ? 'warning' : 'success'}
              />
            </div>

            <div className="mt-5 space-y-3">
              {publicControls.map((item, index) => (
                <div
                  key={item.key}
                  className="rounded-[10px] border border-slate-200 bg-slate-50/80 p-4"
                >
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                          #{index + 1}
                        </span>
                        <span className="font-semibold text-slate-950">{item.label}</span>
                        <span className="rounded-full bg-white px-3 py-1 text-xs text-slate-500">
                          {item.kind}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-500">
                        {describePublicControl(item)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                        disabled={index === 0}
                        onClick={() =>
                          setPublicControls((current) => moveControl(current, index, index - 1))
                        }
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                        disabled={index === publicControls.length - 1}
                        onClick={() =>
                          setPublicControls((current) => moveControl(current, index, index + 1))
                        }
                      >
                        ↓
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={item.isVisible}
                        onChange={(event) =>
                          setPublicControls((current) =>
                            current.map((candidate) =>
                              candidate.key === item.key
                                ? { ...candidate, isVisible: event.target.checked }
                                : candidate,
                            ),
                          )
                        }
                      />
                      Show this control on the public page
                    </label>
                    <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={item.isActive}
                        onChange={(event) =>
                          setPublicControls((current) =>
                            current.map((candidate) =>
                              candidate.key === item.key
                                ? { ...candidate, isActive: event.target.checked }
                                : candidate,
                            ),
                          )
                        }
                      />
                      Accept and apply this filter in live queries
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="admin-btn-primary"
                disabled={!publicControlsDirty || publicControlsMutation.isPending}
                onClick={() => publicControlsMutation.mutate(publicControls)}
              >
                <AdminIcon name="checkCircle" className="h-4 w-4" />
                {publicControlsMutation.isPending ? 'Saving controls…' : 'Save public controls'}
              </button>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={!publicControlsDirty}
                onClick={() => setPublicControls(publicControlsQuery.data?.items ?? [])}
              >
                Reset changes
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-slate-200 bg-white p-4 shadow-sm">
            <select
              className="admin-select max-w-xs"
              value={group}
              onChange={(event) => {
                setPage(1);
                setGroup(event.target.value as VenueFilterGroup | '');
              }}
            >
              <option value="">All filter groups</option>
              {groups.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <p className="text-sm text-slate-500">
              Changes are fetched by the public page on refresh and by React Query refetches.
            </p>
          </div>

          <AdminTableShell
            footer={
              <AdminPagination
                page={filtersQuery.data?.page ?? page}
                pageSize={filtersQuery.data?.pageSize ?? 20}
                total={filtersQuery.data?.total ?? 0}
                onChange={setPage}
              />
            }
          >
            <thead>
              <tr>
                <AdminTableHeadCell>Label</AdminTableHeadCell>
                <AdminTableHeadCell>Group</AdminTableHeadCell>
                <AdminTableHeadCell>Value</AdminTableHeadCell>
                <AdminTableHeadCell>Icon</AdminTableHeadCell>
                <AdminTableHeadCell>Sort order</AdminTableHeadCell>
                <AdminTableHeadCell>Status</AdminTableHeadCell>
                <AdminTableHeadCell />
              </tr>
            </thead>
            <tbody>
              {(filtersQuery.data?.items ?? []).map((item) => (
                <tr key={item.id}>
                  <AdminTableCell>
                    <div className="font-semibold text-slate-950">{item.label}</div>
                    {item.parentLabel ? (
                      <div className="mt-1 text-xs text-slate-500">Under {item.parentLabel}</div>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{groupLabel(item.group)}</AdminTableCell>
                  <AdminTableCell>
                    <code className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">
                      {item.value}
                    </code>
                  </AdminTableCell>
                  <AdminTableCell>{item.icon ?? '—'}</AdminTableCell>
                  <AdminTableCell>{item.sortOrder}</AdminTableCell>
                  <AdminTableCell>
                    <AdminStatusBadge
                      label={item.isActive ? 'Active' : 'Hidden'}
                      tone={item.isActive ? 'success' : 'warning'}
                    />
                  </AdminTableCell>
                  <AdminTableCell>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        onClick={() => setEditing(item)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="rounded-[10px] border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(item.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </AdminTableCell>
                </tr>
              ))}
            </tbody>
          </AdminTableShell>
        </div>

        <form
          onSubmit={form.handleSubmit((values) => saveMutation.mutate(normalizeForm(values)))}
        >
          <AdminFormSection
            eyebrow={editing ? 'Edit option' : 'New option'}
            title={editing ? editing.label : 'Create filter option'}
            description="Keep labels polished. Values are stable lowercase keys used for filtering and rendering."
          >
            <AdminField label="Group" required error={form.formState.errors.group?.message}>
              <select className="admin-select" {...form.register('group')}>
                {groups.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Sort order" required error={form.formState.errors.sortOrder?.message}>
              <input type="number" min={0} max={1000} className="admin-input" {...form.register('sortOrder')} />
            </AdminField>
            <AdminField label="Label" required error={form.formState.errors.label?.message}>
              <input className="admin-input" {...form.register('label')} />
            </AdminField>
            <AdminField label="Value" required error={form.formState.errors.value?.message}>
              <input className="admin-input" placeholder="heritage_property" {...form.register('value')} />
            </AdminField>
            <AdminField label="Icon" hint="Use a short semantic name, e.g. hotel, garden, star.">
              <input className="admin-input" {...form.register('icon')} />
            </AdminField>
            <AdminField label="Parent label" hint="Optional grouping label such as Catering or Outdoor.">
              <input className="admin-input" {...form.register('parentLabel')} />
            </AdminField>
            <label className="md:col-span-2 flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <input type="checkbox" className="admin-checkbox" {...form.register('isActive')} />
              Show this option on the public filters
            </label>
            <div className="md:col-span-2 flex gap-3">
              <button
                type="submit"
                className="admin-btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={saveMutation.isPending}
              >
                <AdminIcon name="checkCircle" className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving...' : editing ? 'Save changes' : 'Create option'}
              </button>
              {editing ? (
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </AdminFormSection>
        </form>
      </div>
    </AdminPage>
  );
}

function groupLabel(value: VenueFilterGroup): string {
  return groups.find((item) => item.value === value)?.label ?? value;
}

function normalizeForm(values: AdminVenueFilterCreate): AdminVenueFilterCreate {
  return {
    ...values,
    label: values.label.trim(),
    value: values.value.trim(),
    icon: values.icon?.trim() || undefined,
    parentLabel: values.parentLabel?.trim() || undefined,
  };
}

function moveControl(
  items: AdminVenueFilterControl[],
  fromIndex: number,
  toIndex: number,
): AdminVenueFilterControl[] {
  if (toIndex < 0 || toIndex >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return items;
  next.splice(toIndex, 0, moved);
  return next.map((item, index) => ({ ...item, sortOrder: index }));
}

function describePublicControl(item: AdminVenueFilterControl): string {
  if (item.kind === 'CITY') {
    return 'City picker shown above the venue results.';
  }

  if (item.kind === 'QUICK_FILTER') {
    return `Quick chip for "${item.label}"${item.sourceValue ? ` using value "${item.sourceValue}"` : ''}.`;
  }

  return item.sourceGroup
    ? `Sidebar filter group tied to ${item.sourceGroup.replace(/_/g, ' ').toLowerCase()}.`
    : 'Sidebar filter group.';
}
