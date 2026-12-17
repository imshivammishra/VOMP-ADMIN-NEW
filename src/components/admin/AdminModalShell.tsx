// Developed by Builtify.

import type { ReactNode } from 'react';

import { AdminIcon } from './AdminIcon';

export function AdminModalShell({
  title,
  eyebrow,
  subtitle,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}): JSX.Element {
  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
      <div className={['admin-modal-panel pop-in max-h-[90vh] overflow-y-auto', wide ? 'max-w-5xl' : ''].join(' ')}>
        <div className="flex items-start justify-between gap-4 border-b border-[var(--gray-150)] px-5 py-4">
          <div className="min-w-0">
            {eyebrow ? <p className="admin-section-title">{eyebrow}</p> : null}
            <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">{title}</h2>
            {subtitle ? <div className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--gray-500)]">{subtitle}</div> : null}
          </div>
          <button type="button" onClick={onClose} className="admin-icon-btn !h-8 !w-8" aria-label="Close dialog">
            <AdminIcon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--gray-150)] bg-[var(--gray-25)] px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
