/**
 * One look for plan badges everywhere (cards, media hubs, recommendations, plan cards):
 * Platinum 💎 silver, Gold 👑 gold, Free 🔓 green, individual purchase 🏷️.
 * No server-only imports: used by client and server components and tests.
 */
export type TierKind = 'PLATINUM' | 'GOLD' | 'FREE' | 'PAID' | 'OTHER';

export interface TierBadgeStyle {
  kind: TierKind;
  icon: string;
  /** e.g. "GOLD", "PLATINUM YEARLY" */
  label: string;
  background: string;
  border: string;
  color: string;
}

export const TIER_ICON: Record<TierKind, string> = {
  PLATINUM: '💎',
  GOLD: '👑',
  FREE: '🔓',
  PAID: '🏷️',
  OTHER: '🏷️',
};

export function tierKind(level: string | null | undefined): TierKind {
  const up = String(level || '').toUpperCase();
  if (up.startsWith('PLATINUM')) return 'PLATINUM';
  if (up.startsWith('GOLD')) return 'GOLD';
  if (up === 'FREE') return 'FREE';
  if (up === 'PAID') return 'PAID';
  return 'OTHER';
}

export function tierBadge(level: string | null | undefined): TierBadgeStyle {
  const kind = tierKind(level);
  const label = String(level || '').replace(/_/g, ' ').toUpperCase();
  switch (kind) {
    case 'PLATINUM':
      return { kind, icon: TIER_ICON.PLATINUM, label, background: 'linear-gradient(135deg, #ffffff 0%, #e5e4e2 50%, #b0b0b0 100%)', border: '1px solid rgba(255,255,255,0.6)', color: '#000' };
    case 'GOLD':
      return { kind, icon: TIER_ICON.GOLD, label, background: 'linear-gradient(135deg, #ddb04f 0%, #c9922a 50%, #9c6f1a 100%)', border: '1px solid rgba(221, 176, 79,0.6)', color: '#000' };
    case 'FREE':
      return { kind, icon: TIER_ICON.FREE, label, background: 'linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)', border: '1px solid rgba(134,239,172,0.7)', color: '#000' };
    default:
      return { kind, icon: TIER_ICON[kind], label, background: 'rgba(70, 211, 105, 0.2)', border: '1px solid rgba(70, 211, 105, 0.4)', color: '#46d369' };
  }
}
