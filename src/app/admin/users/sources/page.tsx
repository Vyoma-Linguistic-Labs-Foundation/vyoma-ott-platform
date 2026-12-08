import prisma from '@/lib/prisma';
import Link from 'next/link';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';

/**
 * Admin → Users → Sign-ups by Source.
 * Groups new accounts in a period by their first-touch source / medium / campaign
 * (see src/lib/attribution.ts), with how many of them bought something and the revenue.
 * Lives under /admin/users, so the admin layout already limits it to Admin / Super Admin.
 */

const PERIODS = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '12m', label: '12 months', days: 365 },
  { id: 'all', label: 'All time', days: 0 },
] as const;

const UNTRACKED = '(not tracked)';

interface SourceRow {
  source: string;
  medium: string;
  campaign: string;
  signups: number;
  buyers: number;
  revenue: number;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '–');

export default async function SignupSourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const sp = await searchParams;
  const period = PERIODS.find(p => p.id === sp.period) || PERIODS[1];
  const since = period.days > 0 ? new Date(Date.now() - period.days * 24 * 60 * 60 * 1000) : null;

  // Customer accounts created in the period (admins and staff are left out)
  const users = await prisma.user.findMany({
    where: {
      role: 'USER',
      ...(since && { createdAt: { gte: since } }),
    },
    select: { id: true, signupSource: true, signupMedium: true, signupCampaign: true },
  });

  // Paid orders (courses, bundles, subscriptions, gifts) per customer, in INR
  const revenueByUser = new Map<string, number>();
  if (users.length > 0) {
    const userIds = new Set(users.map(u => u.id));
    const orders = await getUnifiedFinancialOrders();
    for (const o of orders) {
      if (!userIds.has(o.customerId)) continue;
      if (o.paymentStatus !== 'PAID' && o.paymentStatus !== 'PARTIAL_REFUND') continue;
      revenueByUser.set(o.customerId, (revenueByUser.get(o.customerId) || 0) + (o.inrEquivalentAmount || 0));
    }
  }

  const groups = new Map<string, SourceRow>();
  for (const u of users) {
    const source = u.signupSource || UNTRACKED;
    const medium = u.signupSource ? u.signupMedium || '' : '';
    const campaign = u.signupSource ? u.signupCampaign || '' : '';
    const key = `${source}\u0000${medium}\u0000${campaign}`;
    const row = groups.get(key) || { source, medium, campaign, signups: 0, buyers: 0, revenue: 0 };
    row.signups++;
    const revenue = revenueByUser.get(u.id);
    if (revenue !== undefined) {
      row.buyers++;
      row.revenue += revenue;
    }
    groups.set(key, row);
  }

  const rows = [...groups.values()].sort(
    (a, b) => (a.source === UNTRACKED ? 1 : 0) - (b.source === UNTRACKED ? 1 : 0) || b.signups - a.signups || b.revenue - a.revenue
  );
  const totals = rows.reduce(
    (t, r) => ({ signups: t.signups + r.signups, buyers: t.buyers + r.buyers, revenue: t.revenue + r.revenue }),
    { signups: 0, buyers: 0, revenue: 0 }
  );

  const th: React.CSSProperties = { padding: '12px 15px', textAlign: 'left', color: '#aaa', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' };
  const td: React.CSSProperties = { padding: '12px 15px' };
  const num: React.CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' };

  return (
    <div>
      <Link href="/admin/users" style={{ color: 'var(--primary)', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 600 }}>
        ← Back to User & Role Management
      </Link>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', margin: '15px 0 25px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}>Sign-ups by Source</h1>
          <p style={{ color: '#aaa', marginTop: '5px', maxWidth: '720px', lineHeight: 1.5 }}>
            Where new customers first came from: the <b>utm_source</b> of their first visit, otherwise the referring
            website, otherwise <i>direct</i>. Buyers and revenue count paid orders (courses, bundles, subscriptions, gifts) from those
            customers, in INR.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {PERIODS.map(p => (
            <a
              key={p.id}
              href={`/admin/users/sources?period=${p.id}`}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.85rem',
                background: p.id === period.id ? 'var(--primary)' : '#111',
                color: '#fff',
                border: `1px solid ${p.id === period.id ? 'var(--primary)' : '#333'}`,
              }}
            >
              {p.label}
            </a>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px', marginBottom: '25px' }}>
        {[
          { label: 'New sign-ups', value: totals.signups.toLocaleString('en-IN') },
          { label: 'Became buyers', value: totals.buyers.toLocaleString('en-IN') },
          { label: 'Conversion', value: pct(totals.buyers, totals.signups) },
          { label: 'Revenue from them', value: inr(totals.revenue) },
        ].map(k => (
          <div key={k.label} style={{ background: 'var(--card-bg)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '18px' }}>
            <div style={{ color: '#888', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>{k.label}</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '6px' }}>{k.value}</div>
          </div>
        ))}
      </div>

      <div style={{ background: 'var(--card-bg)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <th style={th}>Source</th>
              <th style={th}>Medium</th>
              <th style={th}>Campaign</th>
              <th style={{ ...th, textAlign: 'right' }}>Sign-ups</th>
              <th style={{ ...th, textAlign: 'right' }}>Buyers</th>
              <th style={{ ...th, textAlign: 'right' }}>Conversion</th>
              <th style={{ ...th, textAlign: 'right' }}>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '50px', textAlign: 'center', color: '#666' }}>
                  No new customer sign-ups in this period.
                </td>
              </tr>
            ) : (
              rows.map(r => (
                <tr key={`${r.source}|${r.medium}|${r.campaign}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ ...td, fontWeight: 700, color: r.source === UNTRACKED ? '#777' : '#fff' }}>{r.source}</td>
                  <td style={{ ...td, color: '#bbb' }}>{r.medium || '–'}</td>
                  <td style={{ ...td, color: '#bbb' }}>{r.campaign || '–'}</td>
                  <td style={num}>{r.signups.toLocaleString('en-IN')}</td>
                  <td style={num}>{r.buyers.toLocaleString('en-IN')}</td>
                  <td style={num}>{pct(r.buyers, r.signups)}</td>
                  <td style={num}>{inr(r.revenue)}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr style={{ background: 'rgba(255,255,255,0.04)', fontWeight: 800 }}>
                <td style={td} colSpan={3}>Total</td>
                <td style={num}>{totals.signups.toLocaleString('en-IN')}</td>
                <td style={num}>{totals.buyers.toLocaleString('en-IN')}</td>
                <td style={num}>{pct(totals.buyers, totals.signups)}</td>
                <td style={num}>{inr(totals.revenue)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <p style={{ color: '#777', fontSize: '0.8rem', marginTop: '15px', lineHeight: 1.6 }}>
        <b>{UNTRACKED}</b> = accounts created before sign-up source tracking was added, or by admin import. Tag marketing links with
        UTM parameters to see campaigns here, e.g. <code style={{ color: '#ccc' }}>https://digitalsanskrit.com/?utm_source=instagram&amp;utm_medium=social&amp;utm_campaign=diwali</code>.
      </p>
    </div>
  );
}
