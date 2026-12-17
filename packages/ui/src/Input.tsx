// Developed by Builtify.

import { clsx } from 'clsx';
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  variant?: 'line' | 'box';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, variant = 'box', className, id, ...rest }, ref) => {
    const inputId = id ?? rest.name;
    return (
      <div className="flex flex-col gap-2">
        {label && (
          <label
            htmlFor={inputId}
            className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={clsx(
            variant === 'line' ? 'input-line' : 'input-box',
            error && 'border-error focus:border-error',
            className,
          )}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-err` : undefined}
          {...rest}
        />
        {error ? (
          <span id={`${inputId}-err`} className="text-xs text-error font-body-md">
            {error}
          </span>
        ) : hint ? (
          <span className="text-xs text-on-surface-variant font-body-md">{hint}</span>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';
