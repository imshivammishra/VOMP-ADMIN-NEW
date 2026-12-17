// Developed by Builtify.

import { clsx } from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  isLoading?: boolean;
  children: ReactNode;
}

export const Button = ({
  variant = 'primary',
  isLoading = false,
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) => {
  const cls = clsx(
    {
      'btn-primary': variant === 'primary',
      'btn-secondary': variant === 'secondary',
      'btn-ghost': variant === 'ghost',
    },
    (disabled || isLoading) && 'opacity-50 cursor-not-allowed pointer-events-none',
    className,
  );
  return (
    <button className={cls} disabled={disabled || isLoading} {...rest}>
      {isLoading ? 'Please wait…' : children}
    </button>
  );
};
