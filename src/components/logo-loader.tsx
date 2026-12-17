// Developed by Builtify.

import { useState } from 'react';

interface LogoLoaderProps {
  label?: string;
  size?: number;
  className?: string;
}

export function LogoLoader({
  label = 'Loading…',
  size = 80,
  className,
}: LogoLoaderProps): JSX.Element {
  const [showFallback, setShowFallback] = useState(false);

  return (
    <div className={`flex flex-col items-center gap-3 ${className ?? ''}`} role="status" aria-live="polite">
      {showFallback ? (
        <div
          className="flex animate-spin items-center justify-center rounded-full border border-outline-variant bg-surface text-tertiary"
          style={{ width: size, height: size }}
          aria-hidden="true"
        >
          <span className="font-label-caps text-xs uppercase tracking-widest">VOMP</span>
        </div>
      ) : (
        <img
          src="/brand/loader.png"
          alt="Venue On My Plate"
          width={size}
          height={size}
          className="animate-spin rounded-full object-contain"
          style={{ animationDuration: '2.4s' }}
          onError={() => setShowFallback(true)}
        />
      )}
      <p className="font-body-md text-body-md text-on-surface-variant">{label}</p>
    </div>
  );
}
