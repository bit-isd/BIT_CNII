import { useState } from 'react';
import { BRAND, type BrandKey } from '@/lib/brand';
import { cn } from '@/lib/utils';

/**
 * Renders an official logo. If the approved file has not been added yet, shows the institution's
 * short name in a neutral roundel instead of a fabricated mark.
 */
export function Logo({ which, className, size = 40 }: { which: BrandKey; className?: string; size?: number }) {
  const b = BRAND[which];
  const [failed, setFailed] = useState(false);
  const circular = 'circular' in b && b.circular;
  if (failed) {
    return (
      <span
        className={cn('inline-flex shrink-0 items-center justify-center rounded-full border border-current/20 bg-muted px-1 text-center text-[10px] font-bold leading-tight text-muted-foreground', className)}
        style={{ width: size, height: size }}
        title={`${b.name} (official logo to be added)`}
        role="img"
        aria-label={b.name}
        data-logo-placeholder={which}
      >
        {b.short}
      </span>
    );
  }
  return (
    <img
      src={b.src}
      alt={b.name}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={cn('shrink-0 object-contain', circular && 'rounded-full object-cover', className)}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Logo which="ogun" size={compact ? 34 : 40} />
      <Logo which="bit" size={compact ? 34 : 40} />
      <Logo which="ncc" size={compact ? 34 : 40} />
    </div>
  );
}
