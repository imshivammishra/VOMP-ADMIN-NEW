// Developed by Builtify.

import { clsx } from 'clsx';
import type { ReactNode } from 'react';

export interface SectionProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  className?: string;
  children?: ReactNode;
  /** Wrap inner content in standard max-width + padding. */
  contained?: boolean;
}

/** Page section primitive — keeps margins / spacing consistent across pages. */
export const Section = ({
  title,
  subtitle,
  className,
  contained = true,
  children,
}: SectionProps) => (
  <section
    className={clsx('px-margin-mobile md:px-margin-desktop py-section-gap', className)}
  >
    <div className={clsx(contained && 'max-w-[1440px] mx-auto')}>
      {(title || subtitle) && (
        <div className="text-center mb-20">
          {title && <h2 className="font-headline-lg text-headline-lg text-on-background mb-4">{title}</h2>}
          {subtitle && <p className="font-body-md text-body-md text-on-surface-variant">{subtitle}</p>}
        </div>
      )}
      {children}
    </div>
  </section>
);
