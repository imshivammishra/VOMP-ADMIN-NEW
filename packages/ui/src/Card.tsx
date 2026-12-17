// Developed by Builtify.

import { clsx } from 'clsx';
import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export const Card = ({ className, children, ...rest }: CardProps) => (
  <div className={clsx('bg-surface border border-outline-variant', className)} {...rest}>
    {children}
  </div>
);
