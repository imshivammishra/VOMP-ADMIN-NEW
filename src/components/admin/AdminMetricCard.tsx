// Developed by Builtify.

import type { ReactNode } from 'react';

import { AdminIcon, type AdminIconName } from './AdminIcon';

export function AdminMetricCard({
  label,
  value,
  icon,
  tone = 'slate',
  footer,
}: {
  label: string;
  value: string;
  icon: AdminIconName;
  tone?: 'slate' | 'sky' | 'emerald' | 'amber' | 'rose';
  footer?: ReactNode;
}): JSX.Element {
  const toneClass: Record<typeof tone, string> = {
    slate: 'bg-[var(--gray-100)] text-[var(--gray-700)]',
    sky: 'bg-[var(--accent-soft)] text-[var(--accent)]',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-600',
  };

  return (
    <div className="admin-kpi-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="admin-section-title">{label}</p>
          <p className="mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--ink)]">{value}</p>
        </div>
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${toneClass[tone]}`}>
          <AdminIcon name={icon} className="h-[17px] w-[17px]" />
        </span>
      </div>
      {footer ? <div className="mt-3 text-[12px] leading-relaxed text-[var(--gray-500)]">{footer}</div> : null}
    </div>
  );
}
