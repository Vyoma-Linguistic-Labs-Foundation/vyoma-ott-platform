export interface FinanceMenuItem {
  href: string;
  label: string;
  description: string;
  matchPrefixes: string[];
  iconKey:
    | 'orders'
    | 'settlements'
    | 'forex'
    | 'gst'
    | 'refunds'
    | 'lifecycle'
    | 'reports'
    | 'subscriptions'
    | 'vouchers'
    | 'offers'
    | 'archive';
  gradient: string;
  glow: string;
}

export const FINANCE_MENU_ITEMS: FinanceMenuItem[] = [
  {
    href: '/admin/orders',
    label: 'Master Sales & Order Report',
    description: 'Complete sales ledger, tax breakup & CSV export',
    matchPrefixes: ['/admin/orders', '/admin/invoices'],
    iconKey: 'orders',
    gradient: 'linear-gradient(135deg, #4ade80 0%, #15803d 100%)',
    glow: 'rgba(74, 222, 128, 0.4)',
  },
  {
    href: '/admin/settlements',
    label: 'Settlements & Recon',
    description: 'Razorpay payouts & gateway reconciliation',
    matchPrefixes: ['/admin/settlements'],
    iconKey: 'settlements',
    gradient: 'linear-gradient(135deg, #34d399 0%, #065f46 100%)',
    glow: 'rgba(52, 211, 153, 0.4)',
  },
  {
    href: '/admin/forex-report',
    label: 'International & Forex',
    description: 'USD / overseas zero-rated export ledger',
    matchPrefixes: ['/admin/forex-report'],
    iconKey: 'forex',
    gradient: 'linear-gradient(135deg, #38bdf8 0%, #0369a1 100%)',
    glow: 'rgba(56, 189, 248, 0.4)',
  },
  {
    href: '/admin/gst-report',
    label: 'GST & Tax Summary',
    description: 'CGST + SGST vs IGST & SAC breakup',
    matchPrefixes: ['/admin/gst-report'],
    iconKey: 'gst',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)',
    glow: 'rgba(245, 158, 11, 0.4)',
  },
  {
    href: '/admin/refunds',
    label: 'Refunds & Credit Notes',
    description: 'Automatic credit notes & GST reversals',
    matchPrefixes: ['/admin/refunds', '/admin/credit-notes'],
    iconKey: 'refunds',
    gradient: 'linear-gradient(135deg, #f87171 0%, #b91c1c 100%)',
    glow: 'rgba(248, 113, 113, 0.4)',
  },
  {
    href: '/admin/subscription-lifecycle',
    label: 'Subscription Lifecycle',
    description: 'Renewals, mandates & prorated changes',
    matchPrefixes: ['/admin/subscription-lifecycle'],
    iconKey: 'lifecycle',
    gradient: 'linear-gradient(135deg, #a78bfa 0%, #5b21b6 100%)',
    glow: 'rgba(167, 139, 250, 0.4)',
  },
  {
    href: '/admin/reports',
    label: 'Fiscal Intelligence',
    description: 'Revenue summaries & cohort utilization',
    matchPrefixes: ['/admin/reports'],
    iconKey: 'reports',
    gradient: 'linear-gradient(135deg, #2dd4bf 0%, #0f766e 100%)',
    glow: 'rgba(45, 212, 191, 0.4)',
  },
  {
    href: '/admin/subscriptions',
    label: 'Subscriptions',
    description: 'Membership tiers & plan pricing',
    matchPrefixes: ['/admin/subscriptions'],
    iconKey: 'subscriptions',
    gradient: 'linear-gradient(135deg, #c084fc 0%, #9333ea 100%)',
    glow: 'rgba(192, 132, 252, 0.4)',
  },
  {
    href: '/admin/vouchers',
    label: 'Bulk Vouchers',
    description: 'Coupon batches & redemptions',
    matchPrefixes: ['/admin/vouchers'],
    iconKey: 'vouchers',
    gradient: 'linear-gradient(135deg, #fb7185 0%, #be123c 100%)',
    glow: 'rgba(251, 113, 133, 0.4)',
  },
  {
    href: '/admin/offers',
    label: 'Offers & Coupons',
    description: 'Discount codes & festival offers on subscriptions',
    matchPrefixes: ['/admin/offers'],
    iconKey: 'offers',
    gradient: 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)',
    glow: 'rgba(251, 191, 36, 0.4)',
  },
  {
    href: '/admin/finance-old-data',
    label: 'Finance Old Data',
    description: 'Closed WordPress archive (reference only)',
    matchPrefixes: ['/admin/finance-old-data'],
    iconKey: 'archive',
    gradient: 'linear-gradient(135deg, #94a3b8 0%, #475569 100%)',
    glow: 'rgba(148, 163, 184, 0.35)',
  },
];

export function isFinanceRouteActive(pathname: string): boolean {
  return FINANCE_MENU_ITEMS.some((item) =>
    item.matchPrefixes.some((prefix) => pathname.includes(prefix))
  );
}
