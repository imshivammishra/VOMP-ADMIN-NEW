// Developed by Builtify.

import { clsx } from 'clsx';
import type { HTMLAttributes, ReactNode } from 'react';

type Tone = 'default' | 'tertiary' | 'secondary' | 'success' | 'warning' | 'error' | 'info';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  children: ReactNode;
}

const toneCls: Record<Tone, string> = {
  default: 'badge-muted',
  tertiary: 'chip-tertiary',
  secondary: 'chip-secondary',
  success: 'badge-success',
  warning: 'badge-warning',
  error: 'badge-error',
  info: 'badge-info',
};

export const Badge = ({ tone = 'default', className, children, ...rest }: BadgeProps) => (
  <span className={clsx(toneCls[tone], className)} {...rest}>
    {children}
  </span>
);
