// Developed by Builtify.

import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react';

export function AdminTableShell({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}): JSX.Element {
  return (
    <section className="admin-table-shell">
      <div className="overflow-x-auto">
        <table className="admin-table">{children}</table>
      </div>
      {footer ? <div className="admin-table-footer">{footer}</div> : null}
    </section>
  );
}

export function AdminTableHeadCell({
  children,
  className,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement>): JSX.Element {
  return (
    <th className={className} {...rest}>
      {children}
    </th>
  );
}

export function AdminTableCell({
  children,
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement>): JSX.Element {
  return (
    <td className={className} {...rest}>
      {children}
    </td>
  );
}

export function AdminPagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}): JSX.Element {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <span>
        Page {page} of {totalPages} · {total.toLocaleString('en-IN')} total
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="admin-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </>
  );
}
