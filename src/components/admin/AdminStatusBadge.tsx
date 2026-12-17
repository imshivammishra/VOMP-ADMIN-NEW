// Developed by Builtify.

import clsx from 'clsx';

export type AdminStatusTone = 'default' | 'success' | 'warning' | 'error' | 'info';

const toneClass: Record<AdminStatusTone, string> = {
  default: 'badge-muted',
  success: 'badge-success',
  warning: 'badge-warning',
  error: 'badge-error',
  info: 'badge-info',
};

export function AdminStatusBadge({
  label,
  tone = 'default',
  className,
}: {
  label: string;
  tone?: AdminStatusTone;
  className?: string;
}): JSX.Element {
  return <span className={clsx(toneClass[tone], className)}>{label}</span>;
}
