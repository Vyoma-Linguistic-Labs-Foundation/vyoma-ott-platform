import type { CSSProperties } from 'react';
import { tierBadge } from '@/lib/tier-badge';

/**
 * The plan badge on every card (home rows, Explore, media hubs, My List, Favorites, "More like
 * this"): one size and one look everywhere (UAT9, UAT56). Small enough not to cover the artwork.
 * Pass `style` only for placement (position/top/right/left).
 */
export default function TierBadge({ level, style }: { level: string | null | undefined; style?: CSSProperties }) {
  if (!level) return null;
  const tier = tierBadge(level);
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        padding: '1px 6px',
        borderRadius: '4px',
        fontSize: '0.56rem',
        lineHeight: 1.5,
        fontWeight: 700,
        letterSpacing: '0.3px',
        whiteSpace: 'nowrap',
        background: tier.background,
        border: tier.border,
        color: tier.color,
        boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
        zIndex: 10,
        ...style,
      }}
    >
      <span aria-hidden="true" style={{ fontSize: '0.62rem' }}>{tier.icon}</span>
      <span>{tier.label}</span>
    </span>
  );
}
