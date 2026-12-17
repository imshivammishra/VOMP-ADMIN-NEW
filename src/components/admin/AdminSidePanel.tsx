// Developed by Builtify.

import type { ReactNode } from 'react';

export function AdminSidePanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <aside className="admin-card sticky top-4 max-h-[calc(100vh-9rem)] self-start overflow-y-auto p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h2>
      {description ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--gray-500)]">{description}</p> : null}
      <div className="mt-4 flex flex-col gap-3.5">{children}</div>
    </aside>
  );
}
