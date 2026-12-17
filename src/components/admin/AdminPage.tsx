// Developed by Builtify.

import clsx from 'clsx';
import type { ReactNode } from 'react';

export function AdminPage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return <div className={clsx('admin-page-stack', className)}>{children}</div>;
}
