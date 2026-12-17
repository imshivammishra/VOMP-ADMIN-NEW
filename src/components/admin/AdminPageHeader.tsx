// Developed by Builtify.

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AdminIcon } from './AdminIcon';

export interface AdminPageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
  meta?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
  backTo,
  backLabel,
  meta,
  onRefresh,
  refreshing,
}: AdminPageHeaderProps): JSX.Element {
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {backTo && backLabel ? (
          <Link
            to={backTo}
            className="mb-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--gray-500)] transition-colors hover:text-[var(--ink)]"
          >
            <AdminIcon name="arrowLeft" className="h-3.5 w-3.5" />
            {backLabel}
          </Link>
        ) : null}
        {eyebrow ? <p className="admin-section-title">{eyebrow}</p> : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
          <h1 className="truncate text-[24px] font-semibold leading-tight tracking-[-0.028em] text-[var(--ink)] sm:text-[28px]">
            {title}
          </h1>
          {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
        </div>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[var(--gray-500)]">{description}</p>
        ) : null}
      </div>

      {actions || onRefresh ? (
        <div className={clsx('flex flex-wrap items-center gap-2 lg:justify-end')}>
          {onRefresh ? (
            <button type="button" className="admin-btn-secondary" onClick={onRefresh} disabled={refreshing}>
              <AdminIcon name="refresh" className={clsx('h-4 w-4', refreshing && 'animate-spin')} />
              {refreshing ? 'Refreshing' : 'Refresh'}
            </button>
          ) : null}
          {actions}
        </div>
      ) : null}
    </header>
  );
}
