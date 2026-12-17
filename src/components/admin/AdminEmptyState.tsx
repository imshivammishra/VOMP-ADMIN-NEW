// Developed by Builtify.

import type { ReactNode } from 'react';

export function AdminEmptyState({
  illustration,
  title,
  description,
  action,
}: {
  illustration: string;
  title: string;
  description: string;
  action?: ReactNode;
}): JSX.Element {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <img src={illustration} alt="" className="mb-3.5 h-24 w-auto object-contain opacity-90" />
      <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[var(--gray-500)]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
