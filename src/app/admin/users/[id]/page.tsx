import prisma from '@/lib/prisma';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DeleteUserButton from '@/app/admin/components/DeleteUserButton';
import { getSessionIdentity } from '@/lib/auth';
import { UserPlanControls, UserAuthorityForm } from './UserControlsClient';
import { formatWatchDuration } from '@/lib/timestamps';
import { getPlanCycleSummary } from '@/lib/access';
import EmojiIcon from '@/app/components/EmojiIcon';

/* ---------- small presentational helpers (server-rendered, theme colours only) ---------- */

const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' };
const fmtDate = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric' }) : '–';
const fmtTime = (d: Date) => d.toLocaleTimeString('en-IN', { ...IST, hour: '2-digit', minute: '2-digit' });
const fmtDateTime = (d: Date | null | undefined) =>
  d
    ? d.toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '–';
const money = (amount: number, currency: string) =>
  currency === 'INR'
    ? `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `${currency === 'USD' ? '$' : `${currency} `}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const card: React.CSSProperties = {
  background: 'var(--card-bg)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '12px',
  overflow: 'hidden',
  marginBottom: '25px',
};
const cardHeader: React.CSSProperties = {
  padding: '16px 20px',
  borderBottom: '1px solid rgba(255,255,255,0.08)',
  background: 'rgba(255,255,255,0.02)',
  fontWeight: 'bold',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '10px',
};
const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: '0.7rem',
  color: '#888',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  fontWeight: 700,
  marginBottom: '3px',
};

function Pill({ children, bg, color = '#fff', border }: { children: React.ReactNode; bg: string; color?: string; border?: string }) {
  return (
    <span
      style={{
        background: bg,
        color,
        border: border || '1px solid rgba(255,255,255,0.08)',
        padding: '3px 10px',
        borderRadius: '30px',
        fontSize: '0.75rem',
        fontWeight: 800,
        letterSpacing: '0.3px',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span style={fieldLabel}>{label}</span>
      <div style={{ color: '#eee', wordBreak: 'break-word' }}>{children}</div>
    </div>
  );
}

function Kpi({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string }) {
  return (
    <div style={{ background: 'var(--card-bg)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '16px 18px' }}>
      <div style={{ ...fieldLabel, marginBottom: '6px' }}>{label}</div>
      <div style={{ fontSize: '1.45rem', fontWeight: 800, color: accent || '#fff', lineHeight: 1.2 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: '#888', marginTop: '4px' }}>{sub}</div>}
    </div>
  );
}

const planColour = (plan: string) => (plan === 'PLATINUM' ? '#e50914' : plan === 'GOLD' ? '#f26422' : '#444');
const roleColour = (role: string) => (role.includes('ADMIN') ? '#e50914' : role === 'USER' ? '#333' : '#f26422');

/* ---------------------------------------------------------------------------------------- */

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = await params;
  const userId = unwrappedParams.id;

  const [actor, user] = await Promise.all([
    getSessionIdentity(),
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        purchases: {
          include: {
            course: true
          },
          orderBy: { createdAt: 'desc' }
        },
        bundlePurchases: {
          include: {
            bundle: true
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    }),
  ]);

  if (!user) return notFound();

  // Normalize course and bundle purchases into a unified ledger list
  const normalizedPurchases = [
    ...user.purchases.map(p => ({
      id: p.id,
      createdAt: p.createdAt,
      title: p.course.title,
      type: 'COURSE',
      category: p.course.category || 'Sanskrit Course',
      amount: p.amount || 0,
      currency: p.currency || 'INR',
      refunded: p.paymentStatus === 'REFUNDED' || p.accessRevoked,
      status: p.accessRevoked && p.paymentStatus === 'PAID' ? 'REFUNDED' : p.paymentStatus || 'PAID',
      razorpayOrderId: p.razorpayOrderId,
      razorpayPaymentId: p.razorpayPaymentId
    })),
    ...user.bundlePurchases.map(bp => ({
      id: bp.id,
      createdAt: bp.createdAt,
      title: bp.bundle.title,
      type: 'BUNDLE',
      category: 'Curricular Bundle',
      amount: bp.amount || 0,
      currency: bp.currency || 'INR',
      refunded: bp.paymentStatus === 'REFUNDED' || bp.accessRevoked,
      status: bp.accessRevoked && bp.paymentStatus === 'PAID' ? 'REFUNDED' : bp.paymentStatus || 'PAID',
      razorpayOrderId: bp.razorpayOrderId,
      razorpayPaymentId: bp.razorpayPaymentId
    }))
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Paid, non-refunded spend per currency (never add USD to INR)
  const spendByCurrency = new Map<string, number>();
  for (const p of normalizedPurchases) {
    if (p.refunded || p.status !== 'PAID') continue;
    spendByCurrency.set(p.currency, (spendByCurrency.get(p.currency) || 0) + p.amount);
  }
  const inrSpend = spendByCurrency.get('INR') || 0;
  const otherSpend = [...spendByCurrency.entries()].filter(([c]) => c !== 'INR');
  const paidOrders = normalizedPurchases.filter(p => !p.refunded && p.status === 'PAID').length;
  const refundedOrders = normalizedPurchases.filter(p => p.refunded).length;

  const displayName = user.name || user.email;
  const initials =
    (user.name || user.email)
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0]!.toUpperCase())
      .join('') || '?';
  const waNumber = user.phone ? user.phone.replace(/[^\d]/g, '') : '';
  const isAbroad = !!user.country && user.country !== 'IN';
  const planSummary = getPlanCycleSummary(user);
  const planExpired = planSummary.isPaid && planSummary.expired;
  const planRemainingDays = planSummary.isPaid && planSummary.expiresAt ? planSummary.remainingDays : null;
  const hasAddress = !!(user.address || user.city || user.state || user.zipCode);

  const statusPill = (status: string) =>
    status === 'PAID' ? (
      <Pill bg="rgba(70, 211, 105, 0.1)" color="#46d369" border="1px solid rgba(70, 211, 105, 0.25)">PAID</Pill>
    ) : status === 'REFUNDED' ? (
      <Pill bg="rgba(255, 77, 79, 0.1)" color="#ff4d4f" border="1px solid rgba(255, 77, 79, 0.25)">REFUNDED</Pill>
    ) : (
      <Pill bg="rgba(255, 165, 2, 0.1)" color="#ffa502" border="1px solid rgba(255, 165, 2, 0.25)">{status}</Pill>
    );

  return (
    <div style={{ paddingBottom: '100px' }}>
      <div style={{ marginBottom: '20px' }}>
        <Link href="/admin/users" style={{ color: 'var(--primary)', textDecoration: 'none', fontSize: '0.9rem', fontWeight: '600' }}>
          ← Back to Users List
        </Link>
      </div>

      {/* ───────────── Identity header ───────────── */}
      <div style={{ ...card, padding: '22px 24px', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" style={{ width: '72px', height: '72px', borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(242,100,34,0.5)' }} />
        ) : (
          <div style={{ width: '72px', height: '72px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary) 0%, #ff8c53 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', fontWeight: 800, color: '#fff', flexShrink: 0 }}>
            {initials}
          </div>
        )}

        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <div style={{ color: '#888', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Customer Profile</div>
          <h1 style={{ fontSize: '1.9rem', fontWeight: 'bold', margin: '2px 0 8px', wordBreak: 'break-word' }}>{displayName}</h1>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Pill bg={planColour(user.plan)}>{user.plan}{user.planInterval && user.plan !== 'FREE' ? ` · ${user.planInterval}` : ''}</Pill>
            <Pill bg={roleColour(user.role)}><EmojiIcon char="🛡" /> {user.role}</Pill>
            {isAbroad && (
              <Pill bg="rgba(70, 211, 105, 0.1)" color="#46d369" border="1px solid rgba(70, 211, 105, 0.2)"><EmojiIcon char="🌍" /> Abroad ({user.country})</Pill>
            )}
            {user.twoFactorEnabled && <Pill bg="rgba(255,255,255,0.06)" color="#ccc"><EmojiIcon char="🔒" /> 2FA on</Pill>}
          </div>
          <div style={{ color: '#888', marginTop: '10px', fontSize: '0.85rem', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <span>Registered <b style={{ color: '#ccc' }}>{fmtDate(user.createdAt)}</b></span>
            {user.lastActiveDate && <span>Last active <b style={{ color: '#ccc' }}>{fmtDate(user.lastActiveDate)}</b></span>}
            <span>ID <span style={{ fontFamily: 'monospace', color: '#ccc' }}>{user.id}</span></span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '220px' }}>
          <a href={`mailto:${user.email}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '8px 14px', borderRadius: '8px', textDecoration: 'none', fontSize: '0.85rem', wordBreak: 'break-all' }}>
            <EmojiIcon char="✉" /> {user.email}
          </a>
          {user.phone ? (
            <a href={`https://wa.me/${waNumber.length === 10 ? `91${waNumber}` : waNumber}`} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(37, 211, 102, 0.08)', border: '1px solid rgba(37, 211, 102, 0.25)', color: '#25D366', padding: '8px 14px', borderRadius: '8px', textDecoration: 'none', fontSize: '0.85rem' }}>
              <EmojiIcon char="💬" /> {user.phone}
            </a>
          ) : (
            <span style={{ color: '#666', fontSize: '0.8rem', padding: '4px 2px' }}>No phone number on profile</span>
          )}
        </div>
      </div>

      {/* ───────────── Key numbers ───────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '25px' }}>
        <Kpi
          label="Course & bundle spend"
          accent="#46d369"
          value={money(inrSpend, 'INR')}
          sub={otherSpend.length > 0 ? `+ ${otherSpend.map(([c, a]) => money(a, c)).join(' + ')}` : refundedOrders > 0 ? `${refundedOrders} refunded order(s) excluded` : 'Paid, excluding refunds'}
        />
        <Kpi
          label="Orders"
          value={normalizedPurchases.length}
          sub={`${paidOrders} paid${refundedOrders ? ` · ${refundedOrders} refunded` : ''}`}
        />
        <Kpi
          label="Plan"
          value={user.plan === 'FREE' ? 'Free' : user.plan}
          accent={user.plan === 'FREE' ? '#aaa' : planColour(user.plan)}
          sub={
            user.plan === 'FREE'
              ? 'No paid plan'
              : user.planExpiresAt
                ? `${planExpired ? 'Expired' : `${planRemainingDays}d left · ends`} ${fmtDate(user.planExpiresAt)}`
                : 'No expiry date set'
          }
        />
        <Kpi
          label="Engagement"
          value={formatWatchDuration(user.totalWatchSeconds)}
          sub={`${user.streakDays || 0}-day streak · ${(user.xpPoints || 0).toLocaleString('en-IN')} XP · ${(user.coins || 0).toLocaleString('en-IN')} coins`}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '25px', alignItems: 'start' }}>
        {/* ───────────── Left column ───────────── */}
        <div style={{ minWidth: 0 }}>
          {/* Orders */}
          <div style={card}>
            <div style={cardHeader}>
              <span><EmojiIcon char="🛒" /> Order History</span>
              <span style={{ color: '#888', fontSize: '0.8rem', fontWeight: 600 }}>{normalizedPurchases.length} order(s)</span>
            </div>
            {normalizedPurchases.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
                No checkout orders found for this user.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.02)', textAlign: 'left', color: '#aaa' }}>
                      <th style={{ padding: '12px 20px', width: '120px' }}>Date</th>
                      <th style={{ padding: '12px 20px', width: '45%' }}>Item</th>
                      <th style={{ padding: '12px 20px', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '12px 20px' }}>Status</th>
                      <th style={{ padding: '12px 20px', textAlign: 'center' }}>Invoice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalizedPurchases.map((p) => (
                      <tr key={p.id} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '14px 20px', whiteSpace: 'nowrap', color: '#ccc' }}>
                          <div>{fmtDate(p.createdAt)}</div>
                          <div style={{ fontSize: '0.75rem', color: '#777' }}>{fmtTime(p.createdAt)}</div>
                        </td>
                        <td style={{ padding: '14px 20px' }}>
                          <div style={{ fontWeight: 'bold', color: '#fff' }}>{p.title}</div>
                          <div style={{ fontSize: '0.78rem', color: '#777', marginTop: '3px', display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <span style={{ background: '#222', padding: '1px 6px', borderRadius: '3px', color: 'var(--primary, #f26422)', fontSize: '0.7rem', fontWeight: 700 }}>{p.type}</span>
                            <span>{p.category}</span>
                          </div>
                          {(p.razorpayOrderId || p.razorpayPaymentId) && (
                            <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: '#666', marginTop: '4px' }}>
                              {p.razorpayOrderId && <span>ORD {p.razorpayOrderId}</span>}
                              {p.razorpayOrderId && p.razorpayPaymentId && <span> · </span>}
                              {p.razorpayPaymentId && <span>PAY {p.razorpayPaymentId}</span>}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '14px 20px', fontWeight: 'bold', textAlign: 'right', whiteSpace: 'nowrap', color: p.refunded ? '#777' : '#46d369', textDecoration: p.refunded ? 'line-through' : 'none' }}>
                          {money(p.amount, p.currency)}
                        </td>
                        <td style={{ padding: '14px 20px' }}>{statusPill(p.status)}</td>
                        <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                          <Link href={`/admin/invoices/${p.id}`} target="_blank" style={{ display: 'inline-block', background: 'rgba(70, 211, 105, 0.1)', border: '1px solid rgba(70, 211, 105, 0.2)', color: '#46d369', fontSize: '0.75rem', padding: '6px 12px', borderRadius: '6px', fontWeight: 'bold', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                            <EmojiIcon char="📄" /> Invoice
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Profile, contact & billing */}
          <div style={card}>
            <div style={cardHeader}>
              <span><EmojiIcon char="👤" /> Profile & Billing Details</span>
            </div>
            <div style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '18px 24px', fontSize: '0.9rem' }}>
              <Field label="Email">{user.email}</Field>
              <Field label="Mobile">{user.phone || <span style={{ color: '#666', fontStyle: 'italic' }}>Not provided</span>}</Field>
              <Field label="Country">{user.country === 'IN' ? 'India' : user.country || '–'}</Field>
              <Field label="Marketing emails">{user.marketingEmails ? 'Subscribed' : 'Opted out'}</Field>
              {(user.gender || user.age) && (
                <Field label="Gender / age">{[user.gender, user.age ? `${user.age} yrs` : null].filter(Boolean).join(' · ')}</Field>
              )}
              {user.gstin && <Field label="GSTIN"><span style={{ fontFamily: 'monospace' }}>{user.gstin}</span></Field>}
              <div style={{ gridColumn: '1 / -1' }}>
                <Field label="Billing address">
                  {hasAddress ? (
                    <>
                      {user.address && <>{user.address}<br /></>}
                      {[user.city, user.state, user.zipCode].filter(Boolean).join(', ')}
                    </>
                  ) : (
                    <span style={{ fontStyle: 'italic', color: '#666' }}>No billing address on profile.</span>
                  )}
                </Field>
              </div>
              {user.interests && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <Field label="Interests">{user.interests}</Field>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ───────────── Right column ───────────── */}
        <div style={{ minWidth: 0 }}>
          {/* Subscription */}
          <div style={card}>
            <div style={{ ...cardHeader, background: 'rgba(242, 100, 34, 0.05)' }}>
              <span><EmojiIcon char="💎" /> Subscription</span>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <span style={fieldLabel}>Current tier</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', flexWrap: 'wrap' }}>
                  <span style={{ background: planColour(user.plan), padding: '5px 12px', borderRadius: '4px', fontWeight: 'bold', fontSize: '1.05rem' }}>
                    {user.plan}
                  </span>
                  {user.planInterval && <span style={{ color: '#aaa' }}>({user.planInterval} billing)</span>}
                </div>
              </div>

              {user.plan !== 'FREE' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', fontSize: '0.9rem' }}>
                  <Field label="Started">{fmtDate(user.planStartedAt)}</Field>
                  <Field label={planExpired ? 'Expired' : 'Expires'}>
                    <span style={{ color: planExpired ? '#ff4d4f' : '#eee' }}>{fmtDate(user.planExpiresAt)}</span>
                  </Field>
                  <Field label="Remaining">
                    <span style={{ color: planExpired ? '#ff4d4f' : '#46d369', fontWeight: 700 }}>
                      {planRemainingDays === null ? '—' : planExpired ? 'Expired' : `${planRemainingDays} days`}
                    </span>
                  </Field>
                </div>
              )}

              <Field label="Razorpay subscription ID">
                <span style={{ fontFamily: 'monospace', fontSize: '0.85rem', color: user.razorpaySubscriptionId ? '#eee' : '#666' }}>
                  {user.razorpaySubscriptionId || 'No active gateway link'}
                </span>
              </Field>

              {user.plan !== 'FREE' && (
                <Link href={`/admin/invoices/virtual/${user.id}`} style={{ display: 'inline-block', alignSelf: 'flex-start', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', fontSize: '0.8rem', fontWeight: 'bold', padding: '7px 15px', borderRadius: '6px', textDecoration: 'none' }}>
                  <EmojiIcon char="📄" /> Subscription invoice →
                </Link>
              )}

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '15px' }}>
                <UserPlanControls userId={userId} />
              </div>
            </div>
          </div>

          {/* 🔐 Role & access (RBAC) */}
          <div style={{ ...card, border: '1px solid rgba(242, 100, 34, 0.2)' }}>
            <div style={{ ...cardHeader, background: 'rgba(242, 100, 34, 0.05)' }}>
              <span><EmojiIcon char="🔐" /> Role & Access</span>
              <Pill bg={roleColour(user.role)}>{user.role}</Pill>
            </div>
            <div style={{ padding: '20px' }}>
              <div style={{ background: 'rgba(0,0,0,0.2)', padding: '15px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.03)' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#aaa', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '10px' }}>Change role</label>
                <UserAuthorityForm
                  userId={userId}
                  currentRole={user.role}
                  actorIsSuperAdmin={actor?.role === 'SUPER_ADMIN'}
                />
              </div>
              <p style={{ fontSize: '0.7rem', color: '#666', marginTop: '10px', lineHeight: '1.4' }}>
                <EmojiIcon char="⚠" /> Role changes take effect on the user&apos;s next page load: their admin menu and access change immediately.
              </p>
            </div>
          </div>

          {/* Sign-up source (first-touch attribution) */}
          <div style={card}>
            <div style={cardHeader}>
              <span><EmojiIcon char="📈" /> Sign-up Source</span>
              {user.signupSource && (
                <a href={`/admin/users?role=USER&source=${encodeURIComponent(user.signupSource)}`} style={{ color: 'var(--primary)', fontSize: '0.75rem', textDecoration: 'none', fontWeight: 700 }}>
                  Same source →
                </a>
              )}
            </div>
            <div style={{ padding: '20px', fontSize: '0.9rem' }}>
              {user.signupSource ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  {(
                    [
                      ['Source', user.signupSource],
                      ['Medium', user.signupMedium],
                      ['Campaign', user.signupCampaign],
                      ['Term', user.signupTerm],
                      ['Content', user.signupContent],
                      ['Referring website', user.signupReferrer],
                      ['First page visited', user.signupLandingPath],
                      ['First visit', user.signupFirstSeenAt ? fmtDateTime(user.signupFirstSeenAt) : null],
                    ] as const
                  )
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <Field key={label} label={label}>{value}</Field>
                    ))}
                </div>
              ) : (
                <div style={{ fontStyle: 'italic', color: '#666' }}>Not tracked (account created before sign-up source tracking, or imported).</div>
              )}
            </div>
          </div>

          {/* 💥 DANGER ZONE: Account Revocation & Erasure */}
          <div style={{ ...card, border: '1px solid rgba(255, 77, 79, 0.3)', boxShadow: '0 4px 20px rgba(255,77,79,0.05)' }}>
            <div style={{ padding: '15px 20px', background: 'rgba(255, 77, 79, 0.08)', borderBottom: '1px solid rgba(255, 77, 79, 0.1)', fontWeight: 900, color: '#ff4d4f', fontSize: '0.85rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
              <EmojiIcon char="☢" /> Danger Zone
            </div>
            <div style={{ padding: '20px' }}>
              <p style={{ fontSize: '0.75rem', color: '#aaa', marginBottom: '15px', lineHeight: '1.4' }}>
                Deleting this account removes all active subscriptions, course progress, watch history, certificates and access. This cannot be undone.
              </p>
              {/* Master Two-Stage Confirmation Control */}
              <DeleteUserButton userId={userId} userEmail={user.email} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
