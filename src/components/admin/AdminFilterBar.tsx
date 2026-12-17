// Developed by Builtify.

import clsx from 'clsx';
import type { ReactNode } from 'react';

export function AdminFilterBar({
  children,
  footer,
  className,
}: {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section className={clsx('admin-filter-panel', className)}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{children}</div>
      {footer ? <div className="mt-3.5 flex flex-wrap items-center gap-2">{footer}</div> : null}
    </section>
  );
}

export function AdminFilterField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="admin-section-title">{label}</span>
      {children}
    </label>
  );
}
