// Developed by Builtify.

import type { ReactNode } from 'react';

import { AdminPanel } from './AdminPanel';

export function AdminFormSection({
  title,
  eyebrow,
  description,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <AdminPanel title={title} eyebrow={eyebrow}>
      {description ? <p className="mb-4 max-w-3xl text-[12.5px] leading-relaxed text-[var(--gray-500)]">{description}</p> : null}
      <div className="grid gap-4">{children}</div>
    </AdminPanel>
  );
}

export function AdminField({
  label,
  error,
  hint,
  className,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  required?: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <label className={className ?? 'flex flex-col gap-1.5'}>
      <span className="admin-section-title">
        {label}
        {required ? <span aria-hidden="true" className="ml-0.5 text-rose-500">*</span> : null}
      </span>
      {children}
      {error ? <span className="text-[11.5px] font-medium text-rose-600">{error}</span> : null}
      {!error && hint ? <span className="text-[11.5px] leading-relaxed text-[var(--gray-500)]">{hint}</span> : null}
    </label>
  );
}
