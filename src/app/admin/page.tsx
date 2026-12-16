import { Suspense } from 'react';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import prisma from '@/lib/prisma';
import Link from 'next/link';
import FinanceQuickMenu from './components/FinanceQuickMenu';
import { getMasterSalesAuditReport } from '@/lib/financial-ledger';
import { buildAdminOverviewFinanceSummary } from '@/lib/admin-overview';
import {
  KpiGridSkeleton,
  PanelListSkeleton,
  RecentProfilesSkeleton,
} from './components/AdminSkeletons';
import {
  Download,
  Package,
  PlusCircle,
  Layout,
  IndianRupee,
  Users,
  Eye,
  BookOpen,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import EmojiIcon from '@/app/components/EmojiIcon';

const getTotalCourseViews = unstable_cache(
  async () => {
    const agg = await prisma.course.aggregate({ _sum: { views: true } });
    return agg._sum.views || 0;
  },
  ['admin-total-course-views'],
  { tags: ['admin-dashboard', 'admin-courses'], revalidate: 120 }
);

const getCachedOverviewKpis = unstable_cache(
  async () => {
    const [totalUsers, premiumUsers, totalCourses, totalImpressions, ledgerReport] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { plan: { in: ['GOLD', 'PLATINUM'] } } }),
        prisma.course.count(),
        getTotalCourseViews(),
        getMasterSalesAuditReport(),
      ]);
    const finance = buildAdminOverviewFinanceSummary(ledgerReport.orders, totalUsers);
    return {
      totalUsers,
      premiumUsers,
      totalCourses,
      totalImpressions,
      totalRevenue: finance.totalRevenueInr,
      avgRevenuePerUser: finance.avgRevenuePerUserInr,
      paidOrdersCount: finance.paidOrdersCount,
    };
  },
  ['admin-overview-kpis-v2'],
  { tags: ['admin-dashboard', 'admin-finance', 'admin-users'], revalidate: 120 }
);

const getCachedAssetImpact = unstable_cache(
  async () => {
    const [topEngaged, totalImpressions] = await Promise.all([
      prisma.course.findMany({
        take: 5,
        orderBy: { views: 'desc' },
        select: { id: true, title: true, views: true },
      }),
      getTotalCourseViews(),
    ]);
    return { topEngaged, totalImpressions };
  },
  ['admin-asset-impact'],
  { tags: ['admin-dashboard', 'admin-courses'], revalidate: 120 }
);

const getCachedRecentTransactions = unstable_cache(
  async () => {
    const ledgerReport = await getMasterSalesAuditReport();
    return buildAdminOverviewFinanceSummary(ledgerReport.orders, 0, 5).recentTransactions;
  },
  ['admin-live-transactions-v2'],
  { tags: ['admin-dashboard', 'admin-finance'], revalidate: 120 }
);

const getCachedReferralRewardsPanel = unstable_cache(
  async () => {
    const [rewards, pendingCount] = await Promise.all([
      prisma.referralReward.findMany({
        take: 25,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.referralReward.count({ where: { status: 'PENDING' } }),
    ]);

    const rewardUserIds = Array.from(new Set(rewards.map((r) => r.userId)));
    const rewardUsers =
      rewardUserIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: rewardUserIds } },
            select: { id: true, name: true, email: true },
          })
        : [];

    return { rewards, pendingCount, rewardUsers };
  },
  ['admin-referral-rewards'],
  { tags: ['admin-dashboard', 'admin-referrals'], revalidate: 120 }
);

const getCachedRecentProfiles = unstable_cache(
  async () => {
    return prisma.user.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, plan: true, createdAt: true },
    });
  },
  ['admin-recent-profiles'],
  { tags: ['admin-dashboard', 'admin-users'], revalidate: 120 }
);

async function OverviewKpiGrid() {
  const {
    totalUsers,
    premiumUsers,
    totalCourses,
    totalImpressions,
    totalRevenue,
    avgRevenuePerUser,
    paidOrdersCount,
  } = await getCachedOverviewKpis();

  return (
    <div
      className="stats-grid"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '40px',
      }}
    >
      {/* Revenue Spotlight */}
      <div
        className="stat-card"
        style={{
          background:
            'linear-gradient(145deg, rgba(70,211,105,0.12) 0%, rgba(0,0,0,0) 100%)',
          border: '1px solid rgba(70,211,105,0.2)',
          padding: '25px',
          borderRadius: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            right: '-10px',
            bottom: '-10px',
            fontSize: '5rem',
            opacity: 0.03,
          }}
        >
          ₹
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            className="stat-title"
            style={{
              color: '#46d369',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Gross Platform Yield
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
              boxShadow:
                '0 4px 12px rgba(16, 185, 129, 0.4), inset 0 1px 1px rgba(255,255,255,0.45)',
              color: '#fff',
            }}
          >
            <IndianRupee size={18} strokeWidth={2.5} />
          </span>
        </div>
        <div
          className="stat-value"
          style={{
            fontSize: '2.4rem',
            fontWeight: 900,
            marginTop: '10px',
            color: '#fff',
            display: 'flex',
            alignItems: 'baseline',
            gap: '5px',
          }}
        >
          <span style={{ fontSize: '1.2rem', color: '#46d369' }}>₹</span>
          {totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
        </div>
        <div
          style={{
            fontSize: '0.8rem',
            color: '#777',
            marginTop: '5px',
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <span>Avg/User: ₹{avgRevenuePerUser.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span>• {paidOrdersCount.toLocaleString('en-IN')} Paid Orders</span>
        </div>
      </div>

      <div
        className="stat-card"
        style={{
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid rgba(255,255,255,0.05)',
          padding: '25px',
          borderRadius: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            className="stat-title"
            style={{
              color: '#aaa',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Active Audience
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
              boxShadow:
                '0 4px 12px rgba(59, 130, 246, 0.4), inset 0 1px 1px rgba(255,255,255,0.45)',
              color: '#fff',
            }}
          >
            <Users size={18} strokeWidth={2.5} />
          </span>
        </div>
        <div
          className="stat-value"
          style={{
            fontSize: '2.4rem',
            fontWeight: 900,
            marginTop: '10px',
            color: '#fff',
          }}
        >
          {totalUsers}
        </div>
        <div style={{ fontSize: '0.8rem', color: '#666', marginTop: '5px' }}>
          <span style={{ color: '#f26422', fontWeight: 'bold' }}>
            {premiumUsers}
          </span>{' '}
          Premium Subscriptions
        </div>
      </div>

      <div
        className="stat-card"
        style={{
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid rgba(255,255,255,0.05)',
          padding: '25px',
          borderRadius: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            className="stat-title"
            style={{
              color: '#aaa',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Platform Engagement
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #06b6d4 0%, #0284c7 100%)',
              boxShadow:
                '0 4px 12px rgba(6, 182, 212, 0.4), inset 0 1px 1px rgba(255,255,255,0.45)',
              color: '#fff',
            }}
          >
            <Eye size={18} strokeWidth={2.5} />
          </span>
        </div>
        <div
          className="stat-value"
          style={{
            fontSize: '2.4rem',
            fontWeight: 900,
            marginTop: '10px',
            color: '#38bdf8',
          }}
        >
          {totalImpressions}
        </div>
        <div style={{ fontSize: '0.8rem', color: '#666', marginTop: '5px' }}>
          Total Curriculum Node Impressions
        </div>
      </div>

      <div
        className="stat-card"
        style={{
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid rgba(255,255,255,0.05)',
          padding: '25px',
          borderRadius: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            className="stat-title"
            style={{
              color: '#aaa',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Library Density
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #a855f7 0%, #6b21a8 100%)',
              boxShadow:
                '0 4px 12px rgba(168, 85, 247, 0.4), inset 0 1px 1px rgba(255,255,255,0.45)',
              color: '#fff',
            }}
          >
            <BookOpen size={18} strokeWidth={2.5} />
          </span>
        </div>
        <div
          className="stat-value"
          style={{
            fontSize: '2.4rem',
            fontWeight: 900,
            marginTop: '10px',
            color: '#fff',
          }}
        >
          {totalCourses}
        </div>
        <div style={{ fontSize: '0.8rem', color: '#46d369', marginTop: '5px' }}>
          ● Serving Assets via Global CDN
        </div>
      </div>
    </div>
  );
}

async function AssetImpactPanel() {
  const { topEngaged, totalImpressions } = await getCachedAssetImpact();

  return (
    <div
      style={{
        backgroundColor: 'var(--card-bg)',
        padding: '30px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.05)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '25px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            <EmojiIcon char="📈" /> Asset Impact Analytics
          </h2>
          <p style={{ fontSize: '0.8rem', color: '#666', marginTop: '2px' }}>
            Curriculums ordered by raw visual extraction rate.
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {topEngaged.map((course, index) => {
          const percentage =
            totalImpressions > 0
              ? Math.floor((course.views / totalImpressions) * 100)
              : 0;
          return (
            <div
              key={course.id}
              style={{ display: 'flex', alignItems: 'center', gap: '15px' }}
            >
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: '#111',
                  borderRadius: '6px',
                  fontSize: '0.7rem',
                  fontWeight: 900,
                  color: index < 3 ? '#f26422' : '#444',
                }}
              >
                {index + 1}
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    color: '#eee',
                    marginBottom: '6px',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{course.title}</span>
                  <span style={{ fontSize: '0.75rem', color: '#555' }}>
                    {percentage}% density
                  </span>
                </div>
                <div
                  style={{
                    height: '6px',
                    background: '#111',
                    borderRadius: '3px',
                    position: 'relative',
                    width: '100%',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      background: 'linear-gradient(90deg, #f26422, #ff8c52)',
                      borderRadius: '3px',
                      width: `${Math.max(3, percentage)}%`,
                    }}
                  ></div>
                </div>
              </div>
              <div style={{ textAlign: 'right', minWidth: '60px' }}>
                <div
                  style={{
                    fontWeight: 800,
                    color: '#fff',
                    fontSize: '1.1rem',
                  }}
                >
                  {course.views}
                </div>
                <div
                  style={{
                    fontSize: '0.65rem',
                    color: '#666',
                    textTransform: 'uppercase',
                  }}
                >
                  impacts
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

async function LiveTransactionsPanel() {
  const recentTransactions = await getCachedRecentTransactions();

  return (
    <div
      style={{
        backgroundColor: 'var(--card-bg)',
        padding: '30px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.05)',
      }}
    >
      <h2
        style={{
          marginBottom: '20px',
          fontSize: '1.2rem',
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div
          style={{
            width: '8px',
            height: '8px',
            background: '#46d369',
            borderRadius: '50%',
            boxShadow: '0 0 8px #46d369',
          }}
        ></div>
        Live Financial Conduit
      </h2>
      <div style={{ width: '100%', overflowX: 'auto' }}>
      <table
        style={{ width: '100%', minWidth: '420px', textAlign: 'left', borderCollapse: 'collapse' }}
      >
        <thead>
          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <th
              style={{
                padding: '15px 0',
                color: '#555',
                fontSize: '0.75rem',
                textTransform: 'uppercase',
              }}
            >
              Entity
            </th>
            <th
              style={{
                padding: '15px 0',
                color: '#555',
                fontSize: '0.75rem',
                textTransform: 'uppercase',
              }}
            >
              Volume
            </th>
            <th
              style={{
                padding: '15px 0',
                color: '#555',
                fontSize: '0.75rem',
                textTransform: 'uppercase',
                textAlign: 'right',
              }}
            >
              Asset
            </th>
          </tr>
        </thead>
        <tbody>
          {recentTransactions.length === 0 ? (
            <tr>
              <td
                colSpan={3}
                style={{
                  padding: '40px',
                  textAlign: 'center',
                  color: '#555',
                  fontSize: '0.9rem',
                }}
              >
                No financial events buffered in memory stream.
              </td>
            </tr>
          ) : (
            recentTransactions.map((tx) => (
              <tr
                key={tx.id}
                style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}
              >
                <td style={{ padding: '15px 0' }}>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 'bold',
                      color: '#fff',
                    }}
                  >
                    {tx.customerLabel}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#666' }}>
                    {tx.orderType} • {tx.productName} • {new Date(tx.createdAtIso).toLocaleDateString()}
                  </div>
                </td>
                <td style={{ padding: '15px 0' }}>
                  <div
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: '900',
                      color: '#46d369',
                    }}
                  >
                    ₹{tx.inrEquivalentAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </div>
                  {tx.currency !== 'INR' && (
                    <div style={{ fontSize: '0.68rem', color: '#888' }}>
                      {tx.currency} {tx.amountForeign.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </div>
                  )}
                </td>
                <td style={{ padding: '15px 0', textAlign: 'right' }}>
                  <Link
                    href={tx.userId ? `/admin/users/${tx.userId}` : `/admin/orders?q=${encodeURIComponent(tx.customerLabel)}`}
                    style={{
                      color: '#888',
                      fontSize: '0.75rem',
                      textDecoration: 'none',
                      background: 'rgba(255,255,255,0.03)',
                      padding: '5px 10px',
                      borderRadius: '4px',
                      border: '1px solid rgba(255,255,255,0.05)',
                    }}
                  >
                    {tx.userId ? 'Analyze Recipient' : 'Inspect Order'}
                  </Link>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}

async function ReferralRewardsPanel() {
  const { rewards, pendingCount, rewardUsers } = await getCachedReferralRewardsPanel();

  const rewardUserMap = new Map(rewardUsers.map((u) => [u.id, u]));

  return (
    <div
      style={{
        marginTop: '35px',
        backgroundColor: 'var(--card-bg)',
        padding: '30px',
        borderRadius: '16px',
        border: '1px solid rgba(255,215,0,0.15)',
        marginBottom: '25px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '1.2rem',
              fontWeight: 800,
              color: '#ffd700',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span><EmojiIcon char="🎁" /></span> Referral Milestone Delivery Panel
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: '#666' }}>
            Track referral achievements (50, 100, 150 tiers) and fulfill gift
            dispatch notifications.
          </p>
        </div>
        <span
          style={{
            fontSize: '0.75rem',
            background: 'rgba(255,215,0,0.1)',
            color: '#ffd700',
            padding: '4px 10px',
            borderRadius: '30px',
            fontWeight: 'bold',
            border: '1px solid rgba(255,215,0,0.2)',
          }}
        >
          {pendingCount} Dispatches Pending
        </span>
      </div>

      {rewards.length === 0 ? (
        <div
          style={{
            padding: '30px',
            textAlign: 'center',
            color: '#555',
            fontSize: '0.9rem',
            border: '1px dashed rgba(255,255,255,0.05)',
            borderRadius: '8px',
          }}
        >
          No referral milestone rewards earned yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {rewards.map((reward) => {
            const u = rewardUserMap.get(reward.userId);
            const isPending = reward.status === 'PENDING';
            return (
              <div
                key={reward.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: isPending
                    ? 'rgba(255, 215, 0, 0.03)'
                    : 'rgba(255, 255, 255, 0.01)',
                  border: isPending
                    ? '1px solid rgba(255, 215, 0, 0.15)'
                    : '1px solid rgba(255,255,255,0.03)',
                  padding: '16px 20px',
                  borderRadius: '12px',
                  transition: 'all 0.2s',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      marginBottom: '4px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '1rem',
                        fontWeight: 800,
                        color: '#fff',
                      }}
                    >
                      {u?.name || u?.email?.split('@')[0] || 'Anonymous'}
                    </span>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        color: '#888',
                        fontFamily: 'monospace',
                      }}
                    >
                      ({u?.email})
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        background: '#ffd700',
                        color: '#000',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontWeight: 900,
                      }}
                    >
                      {reward.referralCount} REFERRALS REACHED!
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      color: '#ffd700',
                    }}
                  >
                    Reward: {reward.rewardName}
                  </div>
                  <div
                    style={{
                      fontSize: '0.7rem',
                      color: '#666',
                      marginTop: '4px',
                    }}
                  >
                    Earned on {new Date(reward.createdAt).toLocaleDateString()}{' '}
                    at {new Date(reward.createdAt).toLocaleTimeString()}
                  </div>
                </div>

                <div>
                  {isPending ? (
                    <form
                      action={async () => {
                        'use server';
                        const { fulfillReward } = await import(
                          '@/app/actions/referrals'
                        );
                        await fulfillReward(reward.id);
                        revalidateTag('admin-dashboard', 'max');
                        revalidatePath('/admin');
                      }}
                    >
                      <button
                        type="submit"
                        style={{
                          background: '#ffd700',
                          color: '#000',
                          border: 'none',
                          padding: '10px 20px',
                          borderRadius: '8px',
                          fontWeight: 900,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          boxShadow: '0 4px 15px rgba(255,215,0,0.2)',
                        }}
                      >
                        <EmojiIcon char="🚚" /> MARK AS DELIVERED
                      </button>
                    </form>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: '#46d369',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                      }}
                    >
                      <span><EmojiIcon char="✅" /></span> Delivered
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

async function RecentProfilesPanel() {
  const latestUsers = await getCachedRecentProfiles();

  return (
    <div
      style={{
        marginTop: '25px',
        backgroundColor: 'rgba(0,0,0,0.2)',
        padding: '25px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.03)',
      }}
    >
      <h3
        style={{
          fontWeight: 'bold',
          fontSize: '1.1rem',
          marginBottom: '15px',
        }}
      >
        Recently Propagated Profiles
      </h3>
      <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
        {latestUsers.map((u) => (
          <div
            key={u.id}
            style={{
              background: '#111',
              padding: '12px 20px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.03)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              flex: '1 1 200px',
            }}
          >
            <div
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: u.plan === 'FREE' ? '#444' : '#f26422',
              }}
            ></div>
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>
                {u.email}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#555' }}>
                Joined {new Date(u.createdAt).toLocaleDateString()}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

async function refreshDashboardCache() {
  'use server';
  const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
  invalidateFinancialLedgerCache();
  revalidateTag('admin-dashboard', 'max');
  revalidatePath('/admin');
}

export default function AdminDashboard() {
  return (
    <div style={{ paddingBottom: '60px' }}>
      <div
        className="admin-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '30px',
        }}
      >
        <div>
          <h1
            className="admin-title"
            style={{
              fontSize: '2.4rem',
              fontWeight: '900',
              letterSpacing: '-0.5px',
            }}
          >
            Operational Intelligence
          </h1>
          <p style={{ color: '#888', marginTop: '4px' }}>
            Unified console anchoring cross-platform telemetry, revenue streams,
            and audience traction.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <form action={refreshDashboardCache} style={{ margin: 0 }}>
            <button
              type="submit"
              title="Dashboard metrics are cached (120s TTL) for fast loads — click to force refresh"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                background: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#38bdf8',
                padding: '10px 16px',
                borderRadius: '8px',
                fontWeight: 'bold',
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} strokeWidth={2.5} />
              Refresh Cache
            </button>
          </form>
          <FinanceQuickMenu />
          <Link
            href="/admin/users/import"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(255, 215, 0, 0.1)',
              border: '1px solid rgba(255, 215, 0, 0.3)',
              color: '#ffd700',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                background: 'linear-gradient(135deg, #fcd34d 0%, #d97706 100%)',
                boxShadow: '0 2px 6px rgba(252,211,77,0.4)',
                color: '#fff',
              }}
            >
              <Download size={13} strokeWidth={2.4} />
            </span>
            Bulk Import Users
          </Link>
          <Link
            href="/admin/bundles"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(70,211,105,0.1)',
              border: '1px solid rgba(70,211,105,0.3)',
              color: '#46d369',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
                boxShadow: '0 2px 6px rgba(16,185,129,0.4)',
                color: '#fff',
              }}
            >
              <Package size={13} strokeWidth={2.4} />
            </span>
            Manage Bundles
          </Link>
          <Link
            href="/admin/courses/new"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#fff',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                background: 'linear-gradient(135deg, #fb7185 0%, #e11d48 100%)',
                boxShadow: '0 2px 6px rgba(251,113,133,0.4)',
                color: '#fff',
              }}
            >
              <PlusCircle size={13} strokeWidth={2.4} />
            </span>
            Create Content
          </Link>
          <Link
            href="/admin/front-slider"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(242, 100, 34, 0.14)',
              border: '1px solid rgba(242, 100, 34, 0.38)',
              color: '#fb923c',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                background: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
                boxShadow: '0 2px 6px rgba(242,100,34,0.4)',
                color: '#fff',
              }}
            >
              <Sparkles size={13} strokeWidth={2.4} />
            </span>
            Front Slider
          </Link>
          <Link
            href="/admin/layout-settings"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--primary)',
              color: '#fff',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.25)',
                color: '#fff',
              }}
            >
              <Layout size={13} strokeWidth={2.4} />
            </span>
            Manage Layout
          </Link>
        </div>
      </div>

      {/* PART 1: MACRO PERFORMANCE KPI GRIDS */}
      <Suspense fallback={<KpiGridSkeleton count={4} />}>
        <OverviewKpiGrid />
      </Suspense>

      {/* PART 2 & 3: ASSET IMPACT + LIVE FINANCIAL CONDUIT */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
          gap: '25px',
        }}
      >
        <Suspense fallback={<PanelListSkeleton rows={5} />}>
          <AssetImpactPanel />
        </Suspense>

        <Suspense fallback={<PanelListSkeleton rows={5} />}>
          <LiveTransactionsPanel />
        </Suspense>
      </div>

      {/* PART 4: REFERRAL MILESTONES */}
      <Suspense fallback={<PanelListSkeleton rows={3} titleWidth="34%" />}>
        <ReferralRewardsPanel />
      </Suspense>

      {/* PART 5: RECENTLY PROPAGATED PROFILES */}
      <Suspense fallback={<RecentProfilesSkeleton />}>
        <RecentProfilesPanel />
      </Suspense>
    </div>
  );
}
