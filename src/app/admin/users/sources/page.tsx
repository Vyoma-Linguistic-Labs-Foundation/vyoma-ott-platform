import prisma from '@/lib/prisma';
import Link from 'next/link';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import { SIGNUP_PERIODS, NOT_TRACKED_PARAM, periodStart, sourceListHref } from '@/lib/signup-source-filters';

/**
 * Admin → Users → Sign-ups by Source.
 * Groups new accounts in a period by their first-touch source / medium / campaign
 * (see src/lib/attribution.ts), with how many of them bought something and the revenue.
 * Lives under /admin/users, so the admin layout already limits it to Admin / Super Admin.
 *
 * Built to stay fast as the user base grows:
 *  - sign-ups are counted in the database (groupBy), not loaded into the app;
 *  - only orders placed since the period start are loaded (a customer who signed up in the
 *    period cannot have ordered before it), and only paying customers are looked up;
 *  - the table shows the top MAX_ROWS groups, with the rest folded into one "Other" row.
 * Each row links to User & Role Management filtered to those users (paginated there).
 */

const MAX_ROWS = 50;
const UNTRACKED_LABEL = '(not tracked)';
const ID_CHUNK = 5000; // keeps each IN (...) list well under the database parameter limit

interface SourceRow {
  source: string | null; // null = not tracked
  medium: string | null;
  campaign: string | null;
  signups: number;
  buyers: number;
  revenue: number;
  isOther?: boolean;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '–');
const keyOf = (s: string | null, m: string | null, c: string | null) => `${s ?? ''}\u0000${m ?? ''}\u0000${c ?? ''}`;

export default async function SignupSourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const sp = await searchParams;
  const period = SIGNUP_PERIODS.find(p => p.id === sp.period) || SIGNUP_PERIODS[1];
  const since = periodStart(period.id);

  // Customer accounts created in the period (admins and staff are left out)
  const cohortWhere = {
    role: 'USER',
    ...(since && { createdAt: { gte: since } }),
  };

  // 1. Sign-ups per source / medium / campaign, counted by the database
  const grouped = await prisma.user.groupBy({
    by: ['signupSource', 'signupMedium', 'signupCampaign'],
    where: cohortWhere,
    _count: { _all: true },
  });

  const rowsByKey = new Map<string, SourceRow>();
  for (const g of grouped) {
    // Untracked accounts are one row regardless of medium / campaign
    const source = g.signupSource || null;
    const medium = source ? g.signupMedium || null : null;
    const campaign = source ? g.signupCampaign || null : null;
    const key = keyOf(source, medium, campaign);
    const row = rowsByKey.get(key) || { source, medium, campaign, signups: 0, buyers: 0, revenue: 0 };
    row.signups += g._count._all;
    rowsByKey.set(key, row);
  }

  // 2. Paid orders (courses, bundles, subscriptions, gifts) since the period start, per customer, in INR
  const revenueByUser = new Map<string, number>();
  if (rowsByKey.size > 0) {
    const orders = await getUnifiedFinancialOrders({ since });
    for (const o of orders) {
      if (o.paymentStatus !== 'PAID' && o.paymentStatus !== 'PARTIAL_REFUND') continue;
      if (!o.customerId || o.customerId === 'GUEST') continue;
      revenueByUser.set(o.customerId, (revenueByUser.get(o.customerId) || 0) + (o.inrEquivalentAmount || 0));
    }
  }

  // 3. Which of those paying customers belong to the cohort, and under which source
  const payingIds = [...revenueByUser.keys()];
  for (let i = 0; i < payingIds.length; i += ID_CHUNK) {
    const buyers = await prisma.user.findMany({
      where: { ...cohortWhere, id: { in: payingIds.slice(i, i + ID_CHUNK) } },
      select: { id: true, signupSource: true, signupMedium: true, signupCampaign: true },
    });
    for (const b of buyers) {
      const source = b.signupSource || null;
      const key = keyOf(source, source ? b.signupMedium || null : null, source ? b.signupCampaign || null : null);
      const row = rowsByKey.get(key);
      if (!row) continue;
      row.buyers++;
      row.revenue += revenueByUser.get(b.id) || 0;
    }
  }

  // 4. Sort (tracked sources by size, "not tracked" last) and fold the long tail into "Other"
  const all = [...rowsByKey.values()];
  const untracked = all.find(r => r.source === null);
  const tracked = all.filter(r => r.source !== null).sort((a, b) => b.signups - a.signups || b.revenue - a.revenue);

  const rows: SourceRow[] = tracked.slice(0, MAX_ROWS);
  const tail = tracked.slice(MAX_ROWS);
  if (tail.length > 0) {
    rows.push(
      tail.reduce<SourceRow>(
        (o, r) => ({ ...o, signups: o.signups + r.signups, buyers: o.buyers + r.buyers, revenue: o.revenue + r.revenue }),
        { source: `Other (${tail.length} more)`, medium: null, campaign: null, signups: 0, buyers: 0, revenue: 0, isOther: true }
      )
    );
  }
  if (untracked) rows.push(untracked);

  const totals = all.reduce(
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
            customers, in INR. Click a row to see its users.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {SIGNUP_PERIODS.map(p => (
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
              rows.map(r => {
                const href = r.isOther
                  ? null
                  : sourceListHref({
                      source: r.source ?? NOT_TRACKED_PARAM,
                      medium: r.medium,
                      campaign: r.campaign,
                      period: period.id,
                    });
                const label = r.source === null ? UNTRACKED_LABEL : r.source;
                return (
                  <tr key={keyOf(r.source, r.medium, r.campaign) + (r.isOther ? 'other' : '')} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ ...td, fontWeight: 700 }}>
                      {href ? (
                        <a href={href} style={{ color: r.source === null ? '#888' : '#fff', textDecoration: 'none', borderBottom: '1px dashed #555' }} title="Show these users">
                          {label}
                        </a>
                      ) : (
                        <span style={{ color: '#888' }}>{label}</span>
                      )}
                    </td>
                    <td style={{ ...td, color: '#bbb' }}>{r.medium || '–'}</td>
                    <td style={{ ...td, color: '#bbb' }}>{r.campaign || '–'}</td>
                    <td style={num}>{r.signups.toLocaleString('en-IN')}</td>
                    <td style={num}>{r.buyers.toLocaleString('en-IN')}</td>
                    <td style={num}>{pct(r.buyers, r.signups)}</td>
                    <td style={num}>{inr(r.revenue)}</td>
                  </tr>
                );
              })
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
        <b>{UNTRACKED_LABEL}</b> = accounts created before sign-up source tracking was added, or by admin import.
        {tracked.length > MAX_ROWS && <> Only the top {MAX_ROWS} sources are listed; the rest are combined in <b>Other</b>.</>} Tag marketing
        links with UTM parameters to see campaigns here, e.g.{' '}
        <code style={{ color: '#ccc' }}>https://digitalsanskrit.com/?utm_source=instagram&amp;utm_medium=social&amp;utm_campaign=diwali</code>.
      </p>
    </div>
  );
}
