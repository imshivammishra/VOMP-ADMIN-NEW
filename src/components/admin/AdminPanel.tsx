// Developed by Builtify.

import clsx from 'clsx';
import type { ReactNode } from 'react';

export function AdminPanel({
  title,
  eyebrow,
  actions,
  children,
  className,
}: {
  title: string;
  eyebrow?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section className={clsx('admin-card', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--gray-150)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          {eyebrow ? <p className="admin-section-title">{eyebrow}</p> : null}
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h2>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}
