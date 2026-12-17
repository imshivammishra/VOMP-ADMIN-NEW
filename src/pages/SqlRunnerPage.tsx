// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  adminSqlRunnerRequestSchema,
  type AdminSqlRunnerRequest,
  type AdminSqlRunnerResponse,
} from '@vomp/types';
import { api } from '@vomp/sdk';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import {
  AdminEmptyState,
  AdminIcon,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { useAuthStore } from '@/lib/auth-store';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

const defaultValues: AdminSqlRunnerRequest = {
  sql: '',
  mode: 'preview',
  confirmationPhrase: '',
};

export function SqlRunnerPage(): JSX.Element {
  const { user } = useAuthStore();
  const { toast } = useToast();
  const [result, setResult] = useState<AdminSqlRunnerResponse | null>(null);

  const form = useForm<AdminSqlRunnerRequest>({
    resolver: zodResolver(adminSqlRunnerRequestSchema),
    defaultValues,
  });

  const statusQuery = useQuery({
    queryKey: ['admin', 'settings', 'sql-runner', 'status'],
    queryFn: () => api.adminSqlRunnerStatus(),
    enabled: user?.role === 'SUPER_ADMIN',
    staleTime: 60_000,
  });

  const runMutation = useMutation({
    mutationFn: (body: AdminSqlRunnerRequest) => api.adminRunSqlQuery(body),
    onSuccess: (response) => {
      setResult(response);
      toast({
        tone: response.committed ? 'success' : 'info',
        title: response.committed ? 'Query committed' : 'Preview ready',
        description: response.summary,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Query could not run',
        description: toErrorMessage(error, 'Review the SQL and try again.'),
      });
    },
  });

  const mode = form.watch('mode');
  const status = statusQuery.data;
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const handleSubmit = form.handleSubmit((values) => {
    runMutation.mutate({
      ...values,
      confirmationPhrase: values.confirmationPhrase?.trim() || null,
    });
  });

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Super admin"
        title="SQL runner"
        description="Preview first, then explicitly confirm before any write query is committed."
        backTo="/settings"
        backLabel="Back to settings"
        meta={
          <AdminStatusBadge
            label={status?.enabled ? 'Enabled' : 'Disabled'}
            tone={status?.enabled ? 'warning' : 'default'}
          />
        }
      />

      {!isSuperAdmin ? (
        <AdminPanel title="Restricted access" eyebrow="Guardrail">
          <AdminEmptyState
            illustration="/theme/illustrations/rocket.png"
            title="This tool is limited to SUPER_ADMIN accounts"
            description="Ask a super admin to run the query or to elevate your access if that is part of your role."
          />
        </AdminPanel>
      ) : statusQuery.isLoading ? (
        <AdminPanel title="Loading SQL runner" eyebrow="Guardrail">
          <div className="py-10">
            <LogoLoader label="Checking SQL runner status…" size={72} />
          </div>
        </AdminPanel>
      ) : statusQuery.isError ? (
        <AdminPanel title="Status unavailable" eyebrow="Guardrail">
          <p className="text-sm leading-6 text-rose-700">
            {toErrorMessage(statusQuery.error, 'Could not load SQL runner status.')}
          </p>
        </AdminPanel>
      ) : !status?.enabled ? (
        <AdminPanel title="SQL runner is disabled" eyebrow="Guardrail">
          <p className="text-sm leading-6 text-slate-600">
            Set <code>ENABLE_DB_QUERY_RUNNER=true</code> in the API environment, redeploy, and reload this page when you intentionally need database access.
          </p>
        </AdminPanel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
          <div className="space-y-6">
            <AdminPanel
              title="Run a statement"
              eyebrow="Database access"
              actions={
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => {
                    form.reset(defaultValues);
                    setResult(null);
                  }}
                >
                  Reset form
                </button>
              }
            >
              <form className="space-y-5" onSubmit={handleSubmit}>
                <div className="grid gap-5 md:grid-cols-2">
                  <label className="space-y-2 text-sm font-medium text-slate-700">
                    <span>Mode</span>
                    <select className="admin-select" {...form.register('mode')}>
                      <option value="preview">Preview only</option>
                      <option value="execute">Execute write query</option>
                    </select>
                  </label>

                  <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
                    Allowed statements: {status.allowedStatements.join(', ')}.
                  </div>
                </div>

                <label className="block space-y-2 text-sm font-medium text-slate-700">
                  <span>SQL</span>
                  <textarea
                    rows={12}
                    spellCheck={false}
                    className="admin-textarea min-h-[18rem] font-mono text-[13px]"
                    placeholder={'select id, name from "Venue" limit 25'}
                    {...form.register('sql')}
                  />
                  {form.formState.errors.sql ? (
                    <p className="text-sm text-rose-600">{form.formState.errors.sql.message}</p>
                  ) : (
                    <p className="text-xs leading-5 text-slate-500">
                      One statement at a time. DDL, transaction control, and risky Postgres functions are blocked.
                    </p>
                  )}
                </label>

                {mode === 'execute' ? (
                  <label className="block space-y-2 text-sm font-medium text-slate-700">
                    <span>Confirmation phrase</span>
                    <input
                      className="admin-input font-mono"
                      placeholder={status.confirmationPhrase}
                      {...form.register('confirmationPhrase')}
                    />
                    <p className="text-xs leading-5 text-slate-500">
                      Write queries commit only when this field exactly matches <code>{status.confirmationPhrase}</code>.
                    </p>
                  </label>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={runMutation.isPending}
                  >
                    <AdminIcon name={mode === 'execute' ? 'alert' : 'search'} className="h-4 w-4" />
                    {runMutation.isPending
                      ? 'Running…'
                      : mode === 'execute'
                        ? 'Execute write query'
                        : 'Preview result'}
                  </button>

                  <span className="text-xs leading-5 text-slate-500">
                    Statement timeout: {status.statementTimeoutMs} ms. Preview rows capped at {status.maxPreviewRows}.
                  </span>
                </div>
              </form>
            </AdminPanel>

            <AdminPanel title="Latest result" eyebrow="Output">
              {!result ? (
                <AdminEmptyState
                  illustration="/theme/illustrations/rocket.png"
                  title="No query run yet"
                  description="Run a preview to inspect data, then switch to execute only when you intentionally need to commit a write."
                />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminStatusBadge
                      label={result.statementType === 'write' ? 'Write query' : 'Read query'}
                      tone={result.statementType === 'write' ? 'warning' : 'info'}
                    />
                    <AdminStatusBadge
                      label={result.committed ? 'Committed' : 'Not committed'}
                      tone={result.committed ? 'success' : 'default'}
                    />
                    <AdminStatusBadge label={`${result.durationMs} ms`} tone="default" />
                    {result.rowCount !== null ? (
                      <AdminStatusBadge label={`${result.rowCount} row(s)`} tone="default" />
                    ) : null}
                  </div>

                  <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
                    {result.summary}
                  </div>

                  {result.notices.length > 0 ? (
                    <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                      {result.notices.map((notice) => (
                        <p key={notice}>{notice}</p>
                      ))}
                    </div>
                  ) : null}

                  {result.columns.length === 0 ? (
                    <p className="text-sm leading-6 text-slate-500">
                      This statement returned no row payload.
                    </p>
                  ) : (
                    <AdminTableShell>
                      <thead>
                        <tr>
                          {result.columns.map((column) => (
                            <AdminTableHeadCell key={column}>{column}</AdminTableHeadCell>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((row, rowIndex) => (
                          <tr key={`${rowIndex}-${result.statementKeyword}`}>
                            {result.columns.map((column) => (
                              <AdminTableCell key={`${rowIndex}-${column}`}>
                                <code className="whitespace-pre-wrap break-all text-xs text-slate-700">
                                  {formatSqlCell(row[column])}
                                </code>
                              </AdminTableCell>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </AdminTableShell>
                  )}
                </div>
              )}
            </AdminPanel>
          </div>

          <div className="space-y-6">
            <AdminPanel title="Guardrails" eyebrow="Safety">
              <ul className="space-y-3 text-sm leading-6 text-slate-600">
                <li>Single statement only. Multi-statement batches are blocked.</li>
                <li>DDL and transaction control are not supported in this runner.</li>
                <li>Preview never commits changes. Execute only commits INSERT / UPDATE / DELETE.</li>
                <li>Risky Postgres functions such as file reads and backend termination are blocked.</li>
                <li>Audit logs record that the runner was used, but the raw SQL text is not returned in the response.</li>
              </ul>
            </AdminPanel>

            <AdminPanel title="Related tools" eyebrow="Workflow">
              <div className="space-y-3 text-sm leading-6 text-slate-600">
                <p>
                  Use preview to build a safe mapping query first, then copy the exact SQL into your deployment notes if you later need to run it outside the panel.
                </p>
                <Link to="/settings" className="admin-btn-secondary inline-flex">
                  <AdminIcon name="settings" className="h-4 w-4" />
                  Back to settings
                </Link>
              </div>
            </AdminPanel>
          </div>
        </div>
      )}
    </AdminPage>
  );
}

function formatSqlCell(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}
