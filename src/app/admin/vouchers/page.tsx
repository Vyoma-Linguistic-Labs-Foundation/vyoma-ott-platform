import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import crypto from 'crypto';
import { voucherState, voucherDurationLabel } from '@/lib/voucher-grant';
import AdminPagination from '../components/AdminPagination';
import EmojiIcon from '@/app/components/EmojiIcon';

export default async function VoucherManager({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; page?: string }>;
}) {
  const sp = searchParams ? await searchParams : {};
  const q = (sp?.q || '').trim();
  const requestedPage = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
  const pageSize = 50;

  let vouchers: any[] = [];
  let totalVouchers = 0;
  let matchingCount = 0;
  const whereClause: any = q
    ? {
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { plan: { contains: q, mode: 'insensitive' } },
          { sponsoredBy: { contains: q, mode: 'insensitive' } },
          { usedById: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};

  try {
    const [matchedTotal, overallTotal] = await Promise.all([
      prisma.subscriptionVoucher.count({ where: whereClause }),
      prisma.subscriptionVoucher.count(),
    ]);
    matchingCount = matchedTotal;
    totalVouchers = overallTotal;

    const totalPages = Math.max(1, Math.ceil(matchingCount / pageSize));
    const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
    vouchers = await prisma.subscriptionVoucher.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    });
  } catch {}

  const totalPages = Math.max(1, Math.ceil(matchingCount / pageSize));
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
  const skip = (currentPage - 1) * pageSize;

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/vouchers?${str}` : '/admin/vouchers';
  };

  async function generateVouchers(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const count = parseInt((formData.get('count') as string) || '1', 10);
    const plan = formData.get('plan') === 'PLATINUM' ? 'PLATINUM' : 'GOLD';
    const sponsor = ((formData.get('sponsor') as string) || 'Platform Admin').slice(0, 200);
    // Duration: "d15" = 15 days, "m3" = 3 calendar months
    const duration = String(formData.get('duration') || 'm12');
    const days = duration.startsWith('d') ? Math.min(366, Math.max(1, parseInt(duration.slice(1), 10) || 15)) : null;
    const months = duration.startsWith('m') ? Math.min(36, Math.max(1, parseInt(duration.slice(1), 10) || 12)) : 0;
    // Optional last day to redeem (India time, end of that day)
    const expiryRaw = String(formData.get('expiresOn') || '');
    const expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(expiryRaw) ? new Date(`${expiryRaw}T23:59:59+05:30`) : null;

    function generateCode() {
      return 'VYOMA-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    }

    const safeCount = Math.max(1, Math.min(Number.isNaN(count) ? 1 : count, 100));
    for (let i = 0; i < safeCount; i++) {
      const id = `vc_${Date.now()}_${i}_${crypto.randomBytes(2).toString('hex')}`;
      const code = generateCode();
      try {
        await prisma.subscriptionVoucher.create({
          data: {
            id,
            code,
            plan,
            months,
            days,
            expiresAt,
            isUsed: false,
            sponsoredBy: sponsor,
          },
        });
      } catch (e) {
        console.error('Failed to generate voucher:', e);
      }
    }
    revalidatePath('/admin/vouchers');
  }

  async function disableVoucher(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const id = String(formData.get('id') || '');
    if (id) await prisma.subscriptionVoucher.updateMany({ where: { id, isUsed: false }, data: { disabled: true } });
    revalidatePath('/admin/vouchers');
  }

  return (
    <div>
      <div className="admin-header" style={{ marginBottom: '30px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Gift & Sponsor Vouchers</h1>
        <p style={{ color: '#888', marginTop: '4px' }}>
          Generate pre-paid subscription codes facilitating bulk distribution, gifting, or institutional access logic.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '30px', alignItems: 'start' }}>
        <div
          style={{
            background: 'var(--card-bg)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <h3 style={{ marginBottom: '20px', fontWeight: 800 }}>Spawn Pre-Paid Pool</h3>
          <form action={generateVouchers} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '5px' }}>
                Batch Volume (Max 100)
              </label>
              <input
                required
                type="number"
                name="count"
                defaultValue="1"
                min="1"
                max="100"
                style={{
                  width: '100%',
                  padding: '10px',
                  background: '#111',
                  border: '1px solid #333',
                  borderRadius: '6px',
                  color: '#fff',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '5px' }}>
                Designated Plan
              </label>
              <select
                required
                name="plan"
                style={{
                  width: '100%',
                  padding: '10px',
                  background: '#111',
                  border: '1px solid #333',
                  borderRadius: '6px',
                  color: '#fff',
                }}
              >
                <option value="GOLD">GOLD</option>
                <option value="PLATINUM">PLATINUM</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '5px' }}>
                Access Duration
              </label>
              <select name="duration" defaultValue="m12" style={{ width: '100%', padding: '10px', background: '#111', border: '1px solid #333', borderRadius: '6px', color: '#fff' }}>
                <option value="d7">7 days</option>
                <option value="d15">15 days</option>
                <option value="m1">1 month</option>
                <option value="m3">3 months</option>
                <option value="m6">6 months</option>
                <option value="m12">1 year</option>
                <option value="m24">2 years</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '5px' }}>
                Redeem By (optional, India time)
              </label>
              <input type="date" name="expiresOn" style={{ width: '100%', padding: '10px', background: '#111', border: '1px solid #333', borderRadius: '6px', color: '#fff', colorScheme: 'dark' }} />
              <div style={{ fontSize: '0.7rem', color: '#555', marginTop: 4 }}>Leave empty for codes that never expire.</div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#666', marginBottom: '5px' }}>
                Sponsor / Benefactor Name
              </label>
              <input
                required
                type="text"
                name="sponsor"
                placeholder="e.g. Corporate Gift Group"
                style={{
                  width: '100%',
                  padding: '10px',
                  background: '#111',
                  border: '1px solid #333',
                  borderRadius: '6px',
                  color: '#fff',
                }}
              />
            </div>
            <button
              type="submit"
              style={{
                padding: '12px',
                background: 'var(--primary)',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Inject Vouchers
            </button>
          </form>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.02)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div
            style={{
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontWeight: 800 }}>Generated Vault</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#777' }}>
                Showing {vouchers.length} of {matchingCount} matching ({totalVouchers} total minted vouchers)
              </p>
            </div>
            <form method="GET" action="/admin/vouchers" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                name="q"
                defaultValue={q}
                placeholder="Search code, plan, sponsor..."
                style={{
                  background: '#000',
                  border: '1px solid #333',
                  color: '#fff',
                  padding: '7px 11px',
                  borderRadius: '7px',
                  fontSize: '0.8rem',
                  minWidth: '200px',
                }}
              />
              <button
                type="submit"
                style={{
                  background: '#f26422',
                  color: '#fff',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '7px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Search
              </button>
              {q && (
                <a
                  href="/admin/vouchers"
                  style={{ color: '#9ca3af', fontSize: '0.78rem', textDecoration: 'underline' }}
                >
                  Reset
                </a>
              )}
            </form>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <a
                href="/api/admin/vouchers/export?scope=last50"
                download
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#fff',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <EmojiIcon char="📥" /> Export Last 50 CSV
              </a>
              <a
                href="/api/admin/vouchers/export"
                download
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  background: '#fff',
                  color: '#000',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                <EmojiIcon char="📥" /> Export All ({totalVouchers}) CSV
              </a>
            </div>
          </div>

          <div
            style={{
              maxHeight: '540px',
              overflowY: 'auto',
              overflowX: 'auto',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead style={{ position: 'sticky', top: 0, background: '#141414', zIndex: 2 }}>
                <tr style={{ textAlign: 'left', color: '#888', borderBottom: '1px solid #222' }}>
                  <th style={{ padding: '12px 10px' }}>Secure Code</th>
                  <th style={{ padding: '12px 10px' }}>Plan</th>
                  <th style={{ padding: '12px 10px' }}>Duration</th>
                  <th style={{ padding: '12px 10px' }}>State</th>
                  <th style={{ padding: '12px 10px' }}>Sponsor</th>
                  <th style={{ padding: '12px 10px' }}></th>
                </tr>
              </thead>
              <tbody>
                {vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#555' }}>
                      No minted vouchers found.
                    </td>
                  </tr>
                ) : (
                  vouchers.map((v) => (
                    <tr key={v.id} style={{ borderBottom: '1px solid #161616' }}>
                      <td
                        style={{
                          padding: '12px 10px',
                          fontFamily: 'monospace',
                          color: '#46d369',
                          fontWeight: 'bold',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {v.code}
                      </td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>{v.plan}</td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap', color: '#bbb' }}>
                        {voucherDurationLabel(v)}
                        {v.expiresAt && <div style={{ fontSize: '0.68rem', color: '#777' }}>redeem by {new Date(v.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}</div>}
                      </td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        {(() => {
                          const st = voucherState(v);
                          const color = st === 'ACTIVE' ? '#f26422' : st === 'USED' ? '#666' : '#ff6b6b';
                          return <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', background: '#111', color }}>{st === 'USED' ? 'CONSUMED' : st}</span>;
                        })()}
                      </td>
                      <td style={{ padding: '12px 10px', color: '#999' }}>{v.sponsoredBy}</td>
                      <td style={{ padding: '12px 10px' }}>
                        {voucherState(v) === 'ACTIVE' && (
                          <form action={disableVoucher}>
                            <input type="hidden" name="id" value={v.id} />
                            <button type="submit" title="Stop this code from being redeemed" style={{ background: 'none', border: '1px solid #442', color: '#ff6b6b', borderRadius: 6, padding: '4px 10px', fontSize: '0.72rem', cursor: 'pointer' }}>Disable</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <AdminPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={matchingCount}
            startIndex={matchingCount === 0 ? 0 : skip + 1}
            endIndex={Math.min(skip + vouchers.length, matchingCount)}
            itemLabel="vouchers"
            buildPageHref={buildPageHref}
          />
        </div>
      </div>
    </div>
  );
}
