// Developed by Builtify.

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '@vomp/sdk';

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
import { formatDateTime } from '@/lib/formatting';
import { describeAuditAction } from '@/lib/audit-labels';
import { LogoLoader } from '@/components/logo-loader';

export function AuditLogPage(): JSX.Element {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ['admin', 'audit-log', { action, from, to, page }],
    queryFn: () =>
      api.adminAuditLog({
        action: action || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        pageSize: 50,
      }),
    placeholderData: (previous) => previous,
  });

  const data = query.data ?? { items: [], total: 0, page: 1, pageSize: 50 };

  const visibleCounts = useMemo(
    () => ({
      failures: data.items.filter((item) => item.statusCode >= 400).length,
      entityTouches: data.items.filter((item) => item.entityType).length,
    }),
    [data.items],
  );

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Governance"
        title="Audit log"
        description="Review operator activity, affected records, request context, and outcomes from one ledger."
      />

      <AdminFilterBar
        footer={
          <>
            <span className="admin-soft-pill">
              <AdminIcon name="activity" className="h-4 w-4 text-slate-400" />
              {data.total.toLocaleString('en-IN')} total entries
            </span>
            <span className="admin-soft-pill">
              <AdminIcon name="alert" className="h-4 w-4 text-rose-500" />
              {visibleCounts.failures} failures in view
            </span>
            <span className="admin-soft-pill">
              <AdminIcon name="layers" className="h-4 w-4 text-sky-500" />
              {visibleCounts.entityTouches} entity touches
            </span>
          </>
        }
      >
        <AdminFilterField label="Action">
          <input
            className="admin-input"
            placeholder="Search action, for example venue.update"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setPage(1);
            }}
          />
        </AdminFilterField>

        <AdminFilterField label="From">
          <input
            type="datetime-local"
            className="admin-input"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
          />
        </AdminFilterField>

        <AdminFilterField label="To">
          <input
            type="datetime-local"
            className="admin-input"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
          />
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
            <AdminTableHeadCell>Time</AdminTableHeadCell>
            <AdminTableHeadCell>Action</AdminTableHeadCell>
            <AdminTableHeadCell>Actor</AdminTableHeadCell>
            <AdminTableHeadCell>Entity</AdminTableHeadCell>
            <AdminTableHeadCell>IP</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {query.isLoading ? (
            <tr>
              <AdminTableCell colSpan={6}>
                <div className="py-10">
                  <LogoLoader label="Loading audit log…" size={72} />
                </div>
              </AdminTableCell>
            </tr>
          ) : data.items.length === 0 ? (
            <tr>
              <AdminTableCell colSpan={6} className="p-0">
                <AdminEmptyState
                  illustration="/theme/illustrations/timeline.png"
                  title="No audit entries match the filters"
                  description="Try widening the time range or searching a different action name."
                />
              </AdminTableCell>
            </tr>
          ) : (
            data.items.map((row) => (
              <tr key={row.id}>
                <AdminTableCell>{formatDateTime(row.createdAt)}</AdminTableCell>
                <AdminTableCell>
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-medium text-slate-800">{describeAuditAction(row.action)}</span>
                    <code className="self-start rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                      {row.action}
                    </code>
                  </div>
                </AdminTableCell>
                <AdminTableCell>{row.actorName ?? row.actorId ?? 'System'}</AdminTableCell>
                <AdminTableCell>
                  {row.entityType ? (
                    <code className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                      {row.entityType}/{row.entityId ?? '—'}
                    </code>
                  ) : (
                    '—'
                  )}
                </AdminTableCell>
                <AdminTableCell>{row.ipAddress ?? '—'}</AdminTableCell>
                <AdminTableCell>
                  <AdminStatusBadge
                    label={String(row.statusCode)}
                    tone={row.statusCode >= 400 ? 'error' : 'success'}
                  />
                </AdminTableCell>
              </tr>
            ))
          )}
        </tbody>
      </AdminTableShell>
    </AdminPage>
  );
}
