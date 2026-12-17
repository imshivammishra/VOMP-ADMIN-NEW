// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminI18nListResponse, AdminI18nStatusFilter, I18nKeyTranslations } from '@vomp/types';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '@vomp/sdk';

import {
  AdminEmptyState,
  AdminField,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminMetricCard,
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

const translationFormSchema = z.object({
  adminLabel: z.string().max(255).optional(),
  value: z.string().max(10000),
  active: z.boolean(),
});

type TranslationForm = z.infer<typeof translationFormSchema>;

const emptyResponse: AdminI18nListResponse = {
  keys: [],
  prefixes: [],
  counts: { complete: 0, inactive: 0, missing: 0 },
  page: 1,
  pageSize: 20,
  total: 0,
};

export function TranslationsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [status, setStatus] = useState<'' | AdminI18nStatusFilter>('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<I18nKeyTranslations | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'i18n', 'keys', { search, group, status, page }],
    queryFn: () =>
      api.adminListI18nKeys({
        q: search || undefined,
        prefix: group || undefined,
        status: status || undefined,
        page,
        pageSize: 20,
      }),
    placeholderData: (previous) => previous,
  });

  const data = query.data ?? emptyResponse;
  const totalKeys = data.counts.complete + data.counts.missing + data.counts.inactive;

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Content ops"
        title="Translation keys"
        description="Manage approved public-facing copy from the translation key store."
      />

      <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <AdminMetricCard
          label="Total keys"
          value={totalKeys.toLocaleString('en-IN')}
          icon="translate"
          tone="slate"
        />
        <AdminMetricCard
          label="Complete"
          value={data.counts.complete.toLocaleString('en-IN')}
          icon="checkCircle"
          tone="emerald"
        />
        <AdminMetricCard
          label="Missing"
          value={data.counts.missing.toLocaleString('en-IN')}
          icon="alert"
          tone="amber"
        />
        <AdminMetricCard
          label="Inactive"
          value={data.counts.inactive.toLocaleString('en-IN')}
          icon="settings"
          tone="sky"
        />
      </section>

      <AdminFilterBar
        footer={
          <>
            <span className="admin-soft-pill">
              <AdminIcon name="layers" className="h-4 w-4 text-slate-400" />
              {data.prefixes.length} groups
            </span>
            <span className="admin-soft-pill">
              <AdminIcon name="search" className="h-4 w-4 text-slate-400" />
              {data.total.toLocaleString('en-IN')} keys in view
            </span>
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
                placeholder="Search by key, label, or English text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </AdminFilterField>
        </div>

        <AdminFilterField label="Prefix">
          <select
            className="admin-select"
            value={group}
            onChange={(event) => {
              setGroup(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All keys</option>
            {data.prefixes.map((prefix) => (
              <option key={prefix} value={prefix}>
                {prefix}
              </option>
            ))}
          </select>
        </AdminFilterField>

        <AdminFilterField label="Status">
          <select
            className="admin-select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | AdminI18nStatusFilter);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="complete">Complete</option>
            <option value="missing">Missing</option>
            <option value="inactive">Inactive</option>
          </select>
        </AdminFilterField>
      </AdminFilterBar>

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
            <AdminTableHeadCell>Key</AdminTableHeadCell>
            <AdminTableHeadCell>Admin label</AdminTableHeadCell>
            <AdminTableHeadCell>English copy</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {query.isLoading ? (
            <tr>
              <AdminTableCell colSpan={5}>
                <div className="py-10">
                  <LogoLoader label="Loading translation keys…" size={72} />
                </div>
              </AdminTableCell>
            </tr>
          ) : data.keys.length === 0 ? (
            <tr>
              <AdminTableCell colSpan={5} className="p-0">
                <AdminEmptyState
                  illustration="/theme/illustrations/rocket.png"
                  title="No translation keys match the filters"
                  description="Try another prefix or search phrase to find the copy block you want to edit."
                />
              </AdminTableCell>
            </tr>
          ) : (
            data.keys.map((item) => (
              <tr key={item.key}>
                <AdminTableCell>
                  <code className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                    {item.key}
                  </code>
                </AdminTableCell>
                <AdminTableCell>{item.adminLabel ?? '—'}</AdminTableCell>
                <AdminTableCell>
                  <p className="max-w-xl line-clamp-2 text-sm leading-6 text-slate-700">
                    {item.translations.en?.value ?? ''}
                  </p>
                </AdminTableCell>
                <AdminTableCell>
                  <StatusBadge status={statusFor(item)} />
                </AdminTableCell>
                <AdminTableCell className="text-right">
                  <button
                    type="button"
                    onClick={() => setEditing(item)}
                    className="admin-btn-secondary"
                  >
                    <AdminIcon name="edit" className="h-4 w-4" />
                    Edit
                  </button>
                </AdminTableCell>
              </tr>
            ))
          )}
        </tbody>
      </AdminTableShell>

      {query.isError ? (
        <div className="admin-alert-danger">
          <p className="font-semibold">
            {toErrorMessage(query.error, 'Could not load translation keys.')}
          </p>
        </div>
      ) : null}

      {editing ? (
        <TranslationEditor
          keyData={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'i18n', 'keys'] });
          }}
        />
      ) : null}
    </AdminPage>
  );
}

function TranslationEditor({
  keyData,
  onClose,
  onSaved,
}: {
  keyData: I18nKeyTranslations;
  onClose: () => void;
  onSaved: () => void;
}): JSX.Element {
  const english = keyData.translations.en;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TranslationForm>({
    resolver: zodResolver(translationFormSchema),
    defaultValues: {
      adminLabel: keyData.adminLabel ?? '',
      value: english?.value ?? '',
      active: english?.active ?? true,
    },
  });

  const mutation = useMutation({
    mutationFn: (values: TranslationForm) =>
      api.adminUpdateI18nKey(keyData.key, {
        locale: 'en',
        value: values.value,
        adminLabel: values.adminLabel?.trim() || undefined,
        active: values.active,
      }),
    onSuccess: onSaved,
  });

  return (
    <AdminModalShell
      eyebrow="English copy"
      title="Edit translation key"
      subtitle={
        <code className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
          {keyData.key}
        </code>
      }
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="admin-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="translation-editor-form"
            disabled={mutation.isPending}
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : 'Save translation'}
          </button>
        </>
      }
    >
      <form
        id="translation-editor-form"
        className="space-y-5"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
      >
        <AdminField label="Admin label" required error={errors.adminLabel?.message}>
          <input className="admin-input" {...register('adminLabel')} />
        </AdminField>
        <AdminField label="English text" required error={errors.value?.message}>
          <textarea rows={7} className="admin-textarea" {...register('value')} />
        </AdminField>
        <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <input type="checkbox" className="admin-checkbox" {...register('active')} />
          Active on the public site
        </label>

        {mutation.isError ? (
          <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {toErrorMessage(mutation.error, 'Could not save translation.')}
          </div>
        ) : null}
      </form>
    </AdminModalShell>
  );
}

function StatusBadge({ status }: { status: ReturnType<typeof statusFor> }): JSX.Element {
  const tone =
    status === 'complete' ? 'success' : status === 'inactive' ? 'default' : 'warning';

  return <AdminStatusBadge label={status} tone={tone} />;
}

function statusFor(keyData: I18nKeyTranslations): 'complete' | 'missing' | 'inactive' {
  const english = keyData.translations.en;
  if (!english) return 'missing';
  if (!english.active) return 'inactive';
  return english.value.trim() ? 'complete' : 'missing';
}
