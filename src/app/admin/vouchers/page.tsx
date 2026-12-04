import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import crypto from 'crypto';

export default async function VoucherManager() {
  let vouchers: any[] = [];
  let totalVouchers = 0;
  try {
    const [latest, total] = await Promise.all([
      prisma.subscriptionVoucher.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.subscriptionVoucher.count(),
    ]);
    vouchers = latest;
    totalVouchers = total;
  } catch {}

  async function generateVouchers(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const count = parseInt((formData.get('count') as string) || '1', 10);
    const plan = formData.get('plan') as string;
    const sponsor = (formData.get('sponsor') as string) || 'Platform Admin';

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
            months: 12,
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
                <option value="GOLD">GOLD Annual</option>
                <option value="PLATINUM">PLATINUM Annual</option>
              </select>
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
              <h3 style={{ margin: 0, fontWeight: 800 }}>Generated Vault (Last 50)</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#777' }}>
                Showing latest {vouchers.length} of {totalVouchers} total minted vouchers
              </p>
            </div>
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
                📥 Export Last 50 CSV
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
                📥 Export All ({totalVouchers}) CSV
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
                  <th style={{ padding: '12px 10px' }}>State</th>
                  <th style={{ padding: '12px 10px' }}>Sponsor</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '24px', textAlign: 'center', color: '#555' }}>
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
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: v.isUsed ? '#333' : '#111',
                            color: v.isUsed ? '#666' : '#f26422',
                          }}
                        >
                          {v.isUsed ? 'CONSUMED' : 'ACTIVE'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 10px', color: '#999' }}>{v.sponsoredBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
