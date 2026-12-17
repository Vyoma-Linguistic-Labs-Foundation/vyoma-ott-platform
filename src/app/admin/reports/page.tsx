import { Suspense } from 'react';
import { unstable_cache } from 'next/cache';
import prisma from '@/lib/prisma';
import AdminPagination from '../components/AdminPagination';
import {
  PanelListSkeleton,
  TableSectionSkeleton,
} from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

async function ReportsFiscalSection({
  startDateStr,
  endDateStr,
  selectedPlan,
  q,
  requestedPage,
}: {
  startDateStr: string;
  endDateStr: string;
  selectedPlan: string;
  q: string;
  requestedPage: number;
}) {
  const whereClause: any = {};
  if (startDateStr || endDateStr) {
    whereClause.createdAt = {};
    if (startDateStr) {
      whereClause.createdAt.gte = new Date(`${startDateStr}T00:00:00Z`);
    }
    if (endDateStr) {
      whereClause.createdAt.lte = new Date(`${endDateStr}T23:59:59Z`);
    }
  }
  if (selectedPlan) {
    whereClause.course = {
      ...(whereClause.course || {}),
      accessLevel: selectedPlan,
    };
  }
  if (q) {
    whereClause.OR = [
      { id: { contains: q, mode: 'insensitive' } },
      { invoiceNumber: { contains: q, mode: 'insensitive' } },
      { razorpayPaymentId: { contains: q, mode: 'insensitive' } },
      { user: { email: { contains: q, mode: 'insensitive' } } },
      { user: { name: { contains: q, mode: 'insensitive' } } },
      { course: { title: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const pageSize = 50;
  const [revenueAgg, totalOrderCount] = await Promise.all([
    prisma.purchase.aggregate({
      where: whereClause,
      _sum: { amount: true },
    }),
    prisma.purchase.count({ where: whereClause }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalOrderCount / pageSize));
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));
  const skip = (currentPage - 1) * pageSize;

  const transactions = await prisma.purchase.findMany({
    where: whereClause,
    skip,
    take: pageSize,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      invoiceNumber: true,
      createdAt: true,
      amount: true,
      user: { select: { email: true } },
      course: { select: { title: true } },
    },
  });

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (startDateStr) qs.set('start', startDateStr);
    if (endDateStr) qs.set('end', endDateStr);
    if (selectedPlan) qs.set('plan', selectedPlan);
    if (q) qs.set('q', q);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/reports?${str}` : '/admin/reports';
  };

  const totalRevenue = revenueAgg._sum.amount || 0;
  const count = totalOrderCount;

  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginBottom: '16px',
        }}
      >
        <a
          href={`data:text/csv;charset=utf-8,ID,Date,Client,Plan,Amount\n${transactions
            .map(
              (t) =>
                `"${t.id}","${new Date(t.createdAt).toLocaleDateString()}","${
                  t.user.email
                }","${t.course.title}",${t.amount || 0}`
            )
            .join('\n')}`}
          download="Vyoma_Fiscal_Report.csv"
          style={{
            background: '#fff',
            color: '#000',
            padding: '10px 20px',
            borderRadius: '8px',
            textDecoration: 'none',
            fontWeight: 800,
            fontSize: '0.85rem',
            boxShadow: '0 10px 30px rgba(255,255,255,0.1)',
          }}
        >
          ⬇️ EXPORT FISCAL CSV ({transactions.length} rows)
        </a>
      </div>

      {/* FISCAL RIBBONS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '20px',
          marginBottom: '40px',
        }}
      >
        <div
          style={{
            background: 'var(--card-bg)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div
            style={{
              color: '#666',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
            }}
          >
            Total Processed Revenue
          </div>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: 900,
              marginTop: '5px',
              color: '#46d369',
            }}
          >
            ₹{totalRevenue.toFixed(2)}
          </div>
        </div>
        <div
          style={{
            background: 'var(--card-bg)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div
            style={{
              color: '#666',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
            }}
          >
            Aggregate Order Volume
          </div>
          <div style={{ fontSize: '2.5rem', fontWeight: 900, marginTop: '5px' }}>
            {count}
          </div>
        </div>
        <div
          style={{
            background: 'var(--card-bg)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <div
            style={{
              color: '#666',
              fontSize: '0.8rem',
              fontWeight: 800,
              textTransform: 'uppercase',
            }}
          >
            Average Transaction Net
          </div>
          <div style={{ fontSize: '2.5rem', fontWeight: 900, marginTop: '5px' }}>
            ₹{(totalRevenue / (count || 1)).toFixed(2)}
          </div>
        </div>
      </div>

      {/* DETAILED TRANSACTION LOG */}
      <div
        style={{
          background: 'var(--card-bg)',
          padding: '30px',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.05)',
          marginBottom: '50px',
        }}
      >
        <h3 style={{ marginBottom: '20px', fontWeight: 800 }}>
          📝 Recent Transactions
        </h3>

        <div style={{ width: '100%', overflowX: 'auto' }}>
        <table
          style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', fontSize: '0.9rem' }}
        >
          <thead>
            <tr
              style={{
                borderBottom: '1px solid #333',
                color: '#777',
                textAlign: 'left',
              }}
            >
              <th style={{ padding: '12px' }}>TRANSACTION ID</th>
              <th style={{ padding: '12px' }}>DATE</th>
              <th style={{ padding: '12px' }}>USER ACCOUNT</th>
              <th style={{ padding: '12px' }}>ACTIVATED ITEM</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>GROSS TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr
                key={t.id}
                style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}
              >
                <td
                  style={{
                    padding: '15px 12px',
                    fontFamily: 'monospace',
                    fontSize: '0.75rem',
                    color: '#aaa',
                  }}
                >
                  {t.id}
                </td>
                <td style={{ padding: '15px 12px' }}>
                  {new Date(t.createdAt).toLocaleDateString()}
                </td>
                <td style={{ padding: '15px 12px', fontWeight: 600 }}>
                  {t.user.email}
                </td>
                <td style={{ padding: '15px 12px' }}>{t.course.title}</td>
                <td
                  style={{
                    padding: '15px 12px',
                    textAlign: 'right',
                    fontWeight: 900,
                  }}
                >
                  ₹{t.amount || 0}
                </td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  style={{ padding: '40px', textAlign: 'center', color: '#555' }}
                >
                  No relational transactions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <AdminPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalOrderCount}
        startIndex={totalOrderCount === 0 ? 0 : skip + 1}
        endIndex={Math.min(skip + transactions.length, totalOrderCount)}
        itemLabel="transactions"
        buildPageHref={buildPageHref}
      />
    </>
  );
}

const getCachedEngagementIntelligence = unstable_cache(
  async () => {
    const [posAgg, globalCompletions, userGroups] = await Promise.all([
      prisma.progress.aggregate({ _sum: { position: true } }),
      prisma.progress.count({ where: { completed: true } }),
      prisma.progress.groupBy({
        by: ['userId'],
        _sum: { position: true },
        orderBy: { _sum: { position: 'desc' } },
      }),
    ]);

    const totalSecondsStreamed = posAgg._sum.position || 0;
    const totalHoursStreamed = (totalSecondsStreamed / 3600).toFixed(1);
    const activeUsersCount = userGroups.length;
    const top10Groups = userGroups.slice(0, 10);
    const topIds = top10Groups.map((g) => g.userId);

    const [topUsers, topProgressRows] =
      topIds.length > 0
        ? await Promise.all([
            prisma.user.findMany({
              where: { id: { in: topIds } },
              select: { id: true, email: true, name: true, plan: true },
            }),
            prisma.progress.findMany({
              where: { userId: { in: topIds } },
              select: { userId: true, completed: true, episode: { select: { courseId: true } } },
            }),
          ])
        : [[], []];

    const userMap = new Map(topUsers.map((u) => [u.id, u]));
    const statsByUser = new Map<string, { completedCount: number; distinctCourses: Set<string> }>();
    for (const row of topProgressRows) {
      const entry = statsByUser.get(row.userId) || {
        completedCount: 0,
        distinctCourses: new Set<string>(),
      };
      if (row.completed) entry.completedCount++;
      if (row.episode?.courseId) entry.distinctCourses.add(row.episode.courseId);
      statsByUser.set(row.userId, entry);
    }

    const sortedLeaderboard = top10Groups
      .map((g) => {
        const u = userMap.get(g.userId);
        if (!u) return null;
        const seconds = g._sum.position || 0;
        const stats = statsByUser.get(g.userId);
        return {
          email: u.email,
          name: u.name || 'Learner',
          plan: u.plan || 'FREE',
          hours: (seconds / 3600).toFixed(1),
          rawHours: seconds / 3600,
          completed: stats?.completedCount || 0,
          courses: stats?.distinctCourses.size || 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      totalHoursStreamed,
      globalCompletions,
      activeUsersCount,
      sortedLeaderboard,
    };
  },
  ['admin-reports-engagement-v1'],
  { tags: ['admin-dashboard', 'admin-reports'], revalidate: 120 }
);

async function ReportsEngagementSection() {
  const {
    totalHoursStreamed,
    globalCompletions,
    activeUsersCount,
    sortedLeaderboard,
  } = await getCachedEngagementIntelligence();

  const cohortMaxHours = Math.max(
    ...sortedLeaderboard.map((u) => u.rawHours),
    0.1
  );

  return (
    <div
      style={{
        borderTop: '2px dashed rgba(255,255,255,0.1)',
        paddingTop: '40px',
      }}
    >
      <div style={{ marginBottom: '30px' }}>
        <h2
          style={{
            fontSize: '1.8rem',
            fontWeight: 900,
            color: '#ffd700',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>🧠</span> Platform Engagement &amp; Playtime Intelligence
        </h2>
        <p style={{ color: '#888', marginTop: '5px' }}>
          Audit who is fully active, which users stream the most content, and
          absolute cumulative learning hours.
        </p>
      </div>

      {/* ENGAGEMENT KPI DASHES */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '20px',
          marginBottom: '40px',
        }}
      >
        <div
          style={{
            background: 'linear-gradient(135deg, #111, #0b140c)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(70,211,105,0.1)',
          }}
        >
          <div
            style={{
              color: '#777',
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Total Platform Stream Time
          </div>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: 900,
              marginTop: '5px',
              color: '#46d369',
            }}
          >
            {totalHoursStreamed}{' '}
            <span style={{ fontSize: '1.2rem', color: '#777' }}>Hrs</span>
          </div>
        </div>
        <div
          style={{
            background: 'linear-gradient(135deg, #111, #18120c)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(255,140,0,0.1)',
          }}
        >
          <div
            style={{
              color: '#777',
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Modules Fully Completed
          </div>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: 900,
              marginTop: '5px',
              color: '#ffa500',
            }}
          >
            {globalCompletions}{' '}
            <span style={{ fontSize: '1.2rem', color: '#777' }}>Assets</span>
          </div>
        </div>
        <div
          style={{
            background: 'linear-gradient(135deg, #111, #0c1014)',
            padding: '25px',
            borderRadius: '12px',
            border: '1px solid rgba(30,144,255,0.1)',
          }}
        >
          <div
            style={{
              color: '#777',
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}
          >
            Engagement Density Index
          </div>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: 900,
              marginTop: '5px',
              color: '#1e90ff',
            }}
          >
            {activeUsersCount}{' '}
            <span style={{ fontSize: '1.2rem', color: '#777' }}>
              Active users
            </span>
          </div>
        </div>
      </div>

      {/* STUDENT ENGAGEMENT LEADERBOARD */}
      <div
        style={{
          background: '#0d0f12',
          border: '1px solid #1f232c',
          padding: '35px',
          borderRadius: '20px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.4)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '25px',
          }}
        >
          <div>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 900, margin: 0 }}>
              🏆 Top 10 Super-Scholars (Activity Leaderboard)
            </h3>
            <p style={{ color: '#555', fontSize: '0.85rem', marginTop: '4px' }}>
              Ranked strictly by cumulative active study hours tracked via media
              timeline heartbeats.
            </p>
          </div>
          <div
            style={{
              background: 'rgba(255,215,0,0.1)',
              color: '#ffd700',
              fontSize: '0.7rem',
              fontWeight: 900,
              padding: '5px 12px',
              borderRadius: '30px',
            }}
          >
            LIVE TELEMETRY FEED
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {sortedLeaderboard.map((student, index) => {
            const rawPct = (student.rawHours / cohortMaxHours) * 100;
            const pct = Math.max(3, isNaN(rawPct) ? 0 : rawPct);

            return (
              <div
                key={student.email}
                style={{
                  background: '#15181f',
                  border: '1px solid #22262f',
                  borderRadius: '12px',
                  padding: '15px 20px',
                  display: 'grid',
                  gridTemplateColumns: '40px 2.5fr 1.2fr 1.5fr',
                  alignItems: 'center',
                  gap: '20px',
                }}
              >
                <div
                  style={{
                    fontSize: '1.2rem',
                    fontWeight: 900,
                    color: index < 3 ? '#ffd700' : '#444',
                    textAlign: 'center',
                    fontStyle: 'italic',
                  }}
                >
                  #{index + 1}
                </div>

                <div>
                  <div
                    style={{
                      fontWeight: 800,
                      color: '#fff',
                      fontSize: '0.95rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    {student.name}
                    <span
                      style={{
                        fontSize: '0.65rem',
                        background: '#000',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        color:
                          student.plan === 'PLATINUM'
                            ? '#e50914'
                            : student.plan === 'GOLD'
                              ? '#ffa500'
                              : '#666',
                      }}
                    >
                      {student.plan}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: '#555',
                      marginTop: '2px',
                    }}
                  >
                    {student.email}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.75rem', color: '#777' }}>
                    Tracks Mastered
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      color: '#fff',
                      fontSize: '0.95rem',
                      marginTop: '2px',
                    }}
                  >
                    🔥 {student.completed}{' '}
                    <span style={{ color: '#444', fontWeight: 400 }}>
                      / {student.courses} Courses
                    </span>
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                      marginBottom: '6px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.7rem',
                        color: '#555',
                        fontWeight: 800,
                      }}
                    >
                      CUMULATIVE PLATFORM TIME
                    </span>
                    <span
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 900,
                        color: '#ffd700',
                      }}
                    >
                      {student.hours} Hrs
                    </span>
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: '8px',
                      background: '#000',
                      borderRadius: '4px',
                      overflow: 'hidden',
                      border: '1px solid #222',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #ffd700, #ff8c00)',
                        boxShadow: '0 0 10px rgba(255,215,0,0.3)',
                        transition: 'width 1s cubic-bezier(0.1, 0.8, 0.2, 1)',
                      }}
                    ></div>
                  </div>
                </div>
              </div>
            );
          })}

          {sortedLeaderboard.length === 0 && (
            <div
              style={{
                padding: '50px',
                textAlign: 'center',
                border: '1px dashed #333',
                borderRadius: '12px',
                color: '#555',
              }}
            >
              Waiting for students to commence streaming to populate telemetry
              leaderboard...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; end?: string; plan?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const startDateStr = sp.start || '';
  const endDateStr = sp.end || '';
  const selectedPlan = sp.plan || '';
  const q = (sp.q || '').trim();
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);

  return (
    <div
      style={{
        fontFamily: 'system-ui, sans-serif',
        color: '#fff',
        paddingBottom: '100px',
      }}
    >
      {/* HEADER PANEL - Renders immediately */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '24px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2.2rem', fontWeight: 900 }}>
            Intelligence Command Center
          </h1>
          <p style={{ color: '#888', marginTop: '5px' }}>
            Correlate financial penetrations against real-time user engagement
            analytics.
          </p>
        </div>
      </div>

      {/* FILTERS - Renders immediately */}
      <div
        style={{
          background: 'var(--card-bg)',
          padding: '20px 30px',
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.08)',
          marginBottom: '24px',
        }}
      >
        <form
          method="GET"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '20px',
            alignItems: 'flex-end',
          }}
        >
          <div>
            <label
              style={{
                display: 'block',
                color: '#aaa',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '6px',
              }}
            >
              From Date
            </label>
            <input
              type="date"
              name="start"
              defaultValue={startDateStr}
              style={{
                background: '#000',
                border: '1px solid #333',
                color: '#fff',
                padding: '10px',
                borderRadius: '6px',
                outline: 'none',
              }}
            />
          </div>
          <div>
            <label
              style={{
                display: 'block',
                color: '#aaa',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '6px',
              }}
            >
              To Date
            </label>
            <input
              type="date"
              name="end"
              defaultValue={endDateStr}
              style={{
                background: '#000',
                border: '1px solid #333',
                color: '#fff',
                padding: '10px',
                borderRadius: '6px',
                outline: 'none',
              }}
            />
          </div>
          <div>
            <label
              style={{
                display: 'block',
                color: '#aaa',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '6px',
              }}
            >
              Pricing Tier
            </label>
            <select
              name="plan"
              defaultValue={selectedPlan}
              style={{
                background: '#000',
                border: '1px solid #333',
                color: '#fff',
                padding: '10px 15px',
                borderRadius: '6px',
                outline: 'none',
                minWidth: '140px',
              }}
            >
              <option value="">-- All Tiers --</option>
              <option value="FREE">FREE</option>
              <option value="GOLD">GOLD</option>
              <option value="PLATINUM">PLATINUM</option>
              <option value="ABROAD">ABROAD</option>
            </select>
          </div>
          <div style={{ flex: '1 1 220px' }}>
            <label
              style={{
                display: 'block',
                color: '#aaa',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '6px',
              }}
            >
              Search Txn / Invoice / Email / Course
            </label>
            <input
              type="text"
              name="q"
              defaultValue={q}
              placeholder="Transaction ID, OTT/..., email, title..."
              style={{
                width: '100%',
                background: '#000',
                border: '1px solid #333',
                color: '#fff',
                padding: '10px',
                borderRadius: '6px',
                outline: 'none',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="submit"
              style={{
                background: 'var(--primary)',
                color: '#fff',
                padding: '10px 20px',
                borderRadius: '6px',
                border: 'none',
                fontWeight: 'bold',
                cursor: 'pointer',
              }}
            >
              🔍 Apply Filter
            </button>
            {(startDateStr || endDateStr || selectedPlan || q) && (
              <a
                href="/admin/reports"
                style={{
                  background: '#222',
                  color: '#aaa',
                  padding: '10px 15px',
                  borderRadius: '6px',
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                  display: 'inline-block',
                }}
              >
                Clear
              </a>
            )}
          </div>
        </form>
      </div>

      {/* PART 1: FISCAL TRANSACTIONS STREAM */}
      <Suspense
        key={`${startDateStr}|${endDateStr}|${selectedPlan}|${q}|${requestedPage}`}
        fallback={<TableSectionSkeleton rows={6} kpiCount={3} />}
      >
        <ReportsFiscalSection
          startDateStr={startDateStr}
          endDateStr={endDateStr}
          selectedPlan={selectedPlan}
          q={q}
          requestedPage={requestedPage}
        />
      </Suspense>

      {/* PART 2: PLAYTIME & LEADERBOARD STREAM */}
      <Suspense fallback={<PanelListSkeleton rows={6} titleWidth="38%" />}>
        <ReportsEngagementSection />
      </Suspense>
    </div>
  );
}
