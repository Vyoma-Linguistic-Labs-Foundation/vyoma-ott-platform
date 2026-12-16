import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { NOT_TRACKED_PARAM, periodLabel, signupSourceWhere } from '@/lib/signup-source-filters';
import { getPlanCycleSummary } from '@/lib/access';
import {
  ALLOWED_USER_PAGE_SIZES,
  buildAdminUsersWhere,
  formatUserDirectoryRow,
  normalizeUsersPageSize,
} from '@/lib/admin-users-query';
import { TableSectionSkeleton } from '../components/AdminSkeletons';
import AdminPagination from '../components/AdminPagination';
import SyncWpUsersButton from './SyncWpUsersButton';
import EmojiIcon from '@/app/components/EmojiIcon';

type UsersSearchParams = {
  plan?: string;
  planStatus?: string;
  role?: string;
  q?: string;
  region?: string;
  page?: string;
  pageSize?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  joined?: string;
};

export default async function UserManagementPage({
  searchParams,
}: {
  searchParams: Promise<UsersSearchParams>;
}) {
  const sp = await searchParams;

  const filterPlan = (sp.plan || '').trim().toUpperCase();
  const filterPlanStatus = (sp.planStatus || '').trim().toUpperCase();
  const filterRole = (sp.role || '').trim().toUpperCase();
  const searchQuery = (sp.q || '').trim();
  const filterRegion = (sp.region || '').trim().toUpperCase();
  const pageSize = normalizeUsersPageSize(sp.pageSize);
  const currentPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const filterSource = (sp.source || '').trim();
  const filterMedium = sp.medium ?? '';
  const filterCampaign = sp.campaign ?? '';
  const filterJoined = sp.joined || '';
  const hasSourceFilter = !!(filterSource || filterMedium || filterCampaign || filterJoined);

  const exportParams = new URLSearchParams();
  if (filterPlan) exportParams.set('plan', filterPlan);
  if (filterPlanStatus) exportParams.set('planStatus', filterPlanStatus);
  if (filterRole) exportParams.set('role', filterRole);
  if (searchQuery) exportParams.set('q', searchQuery);
  if (filterRegion) exportParams.set('region', filterRegion);
  if (filterSource) exportParams.set('source', filterSource);
  if (filterMedium) exportParams.set('medium', filterMedium);
  if (filterCampaign) exportParams.set('campaign', filterCampaign);
  if (filterJoined) exportParams.set('joined', filterJoined);
  const exportHref = `/api/admin/users/export${exportParams.toString() ? `?${exportParams.toString()}` : ''}`;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '26px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0 }}>Users &amp; Plan Directory</h1>
          <p style={{ color: '#aaa', marginTop: '6px', marginBottom: 0 }}>
            Browse all registered users, inspect Email IDs, active subscription tiers, plan start/end dates, and download filtered CSV lists.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <SyncWpUsersButton currentUserCount={0} variant="button" />
          <a
            href={exportHref}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#34d399',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.9rem',
            }}
          >
            <EmojiIcon char="⬇" /> Export CSV (Filtered)
          </a>
          <a
            href="/admin/users/sources"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: '#111',
              color: '#fff',
              border: '1px solid #333',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.9rem',
            }}
          >
            <EmojiIcon char="📈" /> Sign-ups by Source
          </a>
          <a
            href="/admin/users/import"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--primary)',
              color: '#fff',
              padding: '10px 18px',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.9rem',
              boxShadow: '0 4px 15px rgba(242,100,34,0.3)',
            }}
          >
            <EmojiIcon char="📥" /> Bulk Import / Ingestion
          </a>
        </div>
      </div>

      {/* Active sign-up source filter */}
      {hasSourceFilter && (() => {
        const show = (v: string) => (v === NOT_TRACKED_PARAM ? '(none)' : v);
        const clearParams = new URLSearchParams();
        if (filterPlan) clearParams.set('plan', filterPlan);
        if (filterPlanStatus) clearParams.set('planStatus', filterPlanStatus);
        if (filterRole) clearParams.set('role', filterRole);
        if (searchQuery) clearParams.set('q', searchQuery);
        if (filterRegion) clearParams.set('region', filterRegion);
        if (pageSize !== 100) clearParams.set('pageSize', String(pageSize));
        const clearHref = `/admin/users${clearParams.toString() ? `?${clearParams.toString()}` : ''}`;
        return (
          <div style={{ background: 'rgba(242,100,34,0.08)', border: '1px solid rgba(242,100,34,0.3)', borderRadius: '10px', padding: '12px 16px', marginBottom: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '0.9rem' }}>
            <span style={{ color: '#ddd' }}>
              Showing users who signed up via{' '}
              <b style={{ color: '#fff' }}>{filterSource === NOT_TRACKED_PARAM ? '(not tracked)' : filterSource || 'any source'}</b>
              {filterMedium && <> · medium <b style={{ color: '#fff' }}>{show(filterMedium)}</b></>}
              {filterCampaign && <> · campaign <b style={{ color: '#fff' }}>{show(filterCampaign)}</b></>}
              {filterJoined && periodLabel(filterJoined) && <> · joined in the last <b style={{ color: '#fff' }}>{periodLabel(filterJoined)}</b></>}
            </span>
            <span style={{ display: 'flex', gap: '12px' }}>
              <a href={`/admin/users/sources${filterJoined ? `?period=${filterJoined}` : '?period=all'}`} style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 700 }}>← Back to report</a>
              <a href={clearHref} style={{ color: '#aaa', textDecoration: 'none', fontWeight: 700 }}>Clear source filter <EmojiIcon char="✕" /></a>
            </span>
          </div>
        );
      })()}

      {/* QUICK DISCOVERY & FILTER CONSOLE */}
      <div style={{ background: 'var(--card-bg)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)', marginBottom: '22px' }}>
        <form method="GET" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 240px', minWidth: '220px' }}>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Search User Name / Email</label>
            <input
              type="text"
              name="q"
              defaultValue={searchQuery}
              placeholder="Enter email ID or customer name..."
              style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 14px', borderRadius: '6px', outline: 'none' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Plan Tier</label>
            <select name="plan" defaultValue={filterPlan} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '145px' }}>
              <option value="">-- All Plans --</option>
              <option value="PAID">Paid (Gold + Platinum)</option>
              <option value="GOLD">GOLD</option>
              <option value="PLATINUM">PLATINUM</option>
              <option value="FREE">FREE</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Plan Status</label>
            <select name="planStatus" defaultValue={filterPlanStatus} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '150px' }}>
              <option value="">-- Any Status --</option>
              <option value="ACTIVE">Active Paid</option>
              <option value="EXPIRING_SOON">Expiring in 30d</option>
              <option value="EXPIRED">Expired Paid</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Region</label>
            <select name="region" defaultValue={filterRegion} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '140px' }}>
              <option value="">-- All Regions --</option>
              <option value="DOMESTIC">🇮🇳 Domestic (IN)</option>
              <option value="ABROAD">Abroad</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Role</label>
            <select name="role" defaultValue={filterRole} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '125px' }}>
              <option value="">-- All Roles --</option>
              <option value="USER">USER</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              <option value="MANAGER">MANAGER</option>
              <option value="FINANCE">FINANCE</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Rows / Page</label>
            <select name="pageSize" defaultValue={String(pageSize)} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '95px' }}>
              {ALLOWED_USER_PAGE_SIZES.map((sz) => (
                <option key={sz} value={String(sz)}>
                  {sz} rows
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Sign-up Source</label>
            {filterSource === NOT_TRACKED_PARAM && <input type="hidden" name="source" value={NOT_TRACKED_PARAM} />}
            <input
              type="text"
              name={filterSource === NOT_TRACKED_PARAM ? undefined : 'source'}
              defaultValue={filterSource === NOT_TRACKED_PARAM ? '(not tracked)' : filterSource}
              disabled={filterSource === NOT_TRACKED_PARAM}
              placeholder="e.g. instagram"
              style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', width: '135px' }}
            />
            {filterMedium && <input type="hidden" name="medium" value={filterMedium} />}
            {filterCampaign && <input type="hidden" name="campaign" value={filterCampaign} />}
            {filterJoined && <input type="hidden" name="joined" value={filterJoined} />}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" style={{ background: 'var(--primary)', color: '#fff', padding: '10px 18px', borderRadius: '6px', border: 'none', fontWeight: 900, cursor: 'pointer' }}>
              <EmojiIcon char="🔍" /> Search
            </button>
            {(filterPlan || filterPlanStatus || filterRole || searchQuery || filterRegion || hasSourceFilter || pageSize !== 100) && (
              <a href="/admin/users" style={{ background: '#222', color: '#bbb', padding: '10px 14px', borderRadius: '6px', textDecoration: 'none', fontSize: '0.9rem', display: 'flex', alignItems: 'center' }}>
                Clear
              </a>
            )}
          </div>
        </form>
      </div>

      {/* STREAMED CUSTOMER TABLE */}
      <Suspense
        key={JSON.stringify(sp)}
        fallback={<TableSectionSkeleton rows={10} showKpis={true} />}
      >
        <UsersTableSection
          filterPlan={filterPlan}
          filterPlanStatus={filterPlanStatus}
          filterRole={filterRole}
          searchQuery={searchQuery}
          filterRegion={filterRegion}
          currentPage={currentPage}
          pageSize={pageSize}
          filterSource={filterSource}
          filterMedium={filterMedium}
          filterCampaign={filterCampaign}
          filterJoined={filterJoined}
        />
      </Suspense>
    </div>
  );
}

async function UsersTableSection({
  filterPlan,
  filterPlanStatus,
  filterRole,
  searchQuery,
  filterRegion,
  currentPage,
  pageSize,
  filterSource,
  filterMedium,
  filterCampaign,
  filterJoined,
}: {
  filterPlan: string;
  filterPlanStatus: string;
  filterRole: string;
  searchQuery: string;
  filterRegion: string;
  currentPage: number;
  pageSize: number;
  filterSource: string;
  filterMedium: string;
  filterCampaign: string;
  filterJoined: string;
}) {
  const now = new Date();
  const whereClause = buildAdminUsersWhere(
    {
      plan: filterPlan,
      planStatus: filterPlanStatus,
      role: filterRole,
      q: searchQuery,
      region: filterRegion,
      sourceWhere: signupSourceWhere({
        source: filterSource,
        medium: filterMedium,
        campaign: filterCampaign,
        joined: filterJoined,
      }),
    },
    now
  );

  const [
    totalAllUsers,
    activePaidUsers,
    goldUsers,
    platinumUsers,
    freeUsers,
    matchingUsersCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: {
        plan: { in: ['GOLD', 'PLATINUM'] },
        OR: [{ planExpiresAt: null }, { planExpiresAt: { gt: now } }],
      },
    }),
    prisma.user.count({ where: { plan: 'GOLD' } }),
    prisma.user.count({ where: { plan: 'PLATINUM' } }),
    prisma.user.count({ where: { plan: 'FREE' } }),
    prisma.user.count({ where: whereClause }),
  ]);

  const totalPages = Math.max(1, Math.ceil(matchingUsersCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const skip = (safePage - 1) * pageSize;

  const users = await prisma.user.findMany({
    where: whereClause,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take: pageSize,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      plan: true,
      planInterval: true,
      planStartedAt: true,
      planExpiresAt: true,
      createdAt: true,
      country: true,
      signupSource: true,
      signupMedium: true,
      signupCampaign: true,
    },
  });

  const buildPageHref = (pageNum: number) => {
    const params = new URLSearchParams();
    if (filterPlan) params.set('plan', filterPlan);
    if (filterPlanStatus) params.set('planStatus', filterPlanStatus);
    if (filterRole) params.set('role', filterRole);
    if (searchQuery) params.set('q', searchQuery);
    if (filterRegion) params.set('region', filterRegion);
    if (filterSource) params.set('source', filterSource);
    if (filterMedium) params.set('medium', filterMedium);
    if (filterCampaign) params.set('campaign', filterCampaign);
    if (filterJoined) params.set('joined', filterJoined);
    if (pageSize !== 100) params.set('pageSize', String(pageSize));
    params.set('page', String(pageNum));
    return `/admin/users?${params.toString()}`;
  };

  const startIndex = matchingUsersCount === 0 ? 0 : skip + 1;
  const endIndex = Math.min(skip + users.length, matchingUsersCount);

  return (
    <>
      {totalAllUsers < 2000 && (
        <SyncWpUsersButton currentUserCount={totalAllUsers} variant="banner" />
      )}

      {/* DIRECTORY SUMMARY KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '12px', marginBottom: '18px' }}>
        <a
          href="/admin/users"
          style={{
            background: !filterPlan && !filterPlanStatus ? 'rgba(242,100,34,0.12)' : 'var(--card-bg)',
            border: `1px solid ${!filterPlan && !filterPlanStatus ? 'rgba(242,100,34,0.4)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '10px',
            padding: '14px 16px',
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Total Users</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#fff', marginTop: '4px' }}>{totalAllUsers.toLocaleString('en-IN')}</div>
        </a>

        <a
          href="/admin/users?planStatus=ACTIVE"
          style={{
            background: filterPlanStatus === 'ACTIVE' ? 'rgba(16,185,129,0.14)' : 'var(--card-bg)',
            border: `1px solid ${filterPlanStatus === 'ACTIVE' ? 'rgba(16,185,129,0.45)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '10px',
            padding: '14px 16px',
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Active Paid Plans</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#34d399', marginTop: '4px' }}>{activePaidUsers.toLocaleString('en-IN')}</div>
        </a>

        <a
          href="/admin/users?plan=PLATINUM"
          style={{
            background: filterPlan === 'PLATINUM' ? 'rgba(229,9,20,0.14)' : 'var(--card-bg)',
            border: `1px solid ${filterPlan === 'PLATINUM' ? 'rgba(229,9,20,0.45)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '10px',
            padding: '14px 16px',
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Platinum Users</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f87171', marginTop: '4px' }}>{platinumUsers.toLocaleString('en-IN')}</div>
        </a>

        <a
          href="/admin/users?plan=GOLD"
          style={{
            background: filterPlan === 'GOLD' ? 'rgba(251,191,36,0.14)' : 'var(--card-bg)',
            border: `1px solid ${filterPlan === 'GOLD' ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '10px',
            padding: '14px 16px',
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Gold Users</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#fbbf24', marginTop: '4px' }}>{goldUsers.toLocaleString('en-IN')}</div>
        </a>

        <a
          href="/admin/users?plan=FREE"
          style={{
            background: filterPlan === 'FREE' ? 'rgba(148,163,184,0.14)' : 'var(--card-bg)',
            border: `1px solid ${filterPlan === 'FREE' ? 'rgba(148,163,184,0.45)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '10px',
            padding: '14px 16px',
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Free Users</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#cbd5e1', marginTop: '4px' }}>{freeUsers.toLocaleString('en-IN')}</div>
        </a>
      </div>

      <div style={{ marginBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ color: '#f26422', fontWeight: 700, fontSize: '0.9rem' }}>
          Showing {startIndex.toLocaleString('en-IN')}–{endIndex.toLocaleString('en-IN')} of {matchingUsersCount.toLocaleString('en-IN')} matching user(s)
        </div>
        <div style={{ color: '#888', fontSize: '0.78rem' }}>
          Dates shown in IST (UTC+05:30)
        </div>
      </div>

      {/* CUSTOMER DIRECTORY TABLE */}
      <div style={{ background: 'var(--card-bg)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: '940px', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8' }}>
              <th style={{ padding: '14px 12px', width: '56px' }}>#</th>
              <th style={{ padding: '14px 12px' }}>User Name</th>
              <th style={{ padding: '14px 12px' }}>Email ID</th>
              <th style={{ padding: '14px 12px' }}>Current Plan</th>
              <th style={{ padding: '14px 12px' }}>Plan Start Date</th>
              <th style={{ padding: '14px 12px' }}>Plan End Date</th>
              <th style={{ padding: '14px 12px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '60px', textAlign: 'center', color: '#555' }}>
                  <EmojiIcon char="🚫" /> No matching customer records located for the specified query.
                </td>
              </tr>
            ) : (
              users.map((u, idx) => {
                const row = formatUserDirectoryRow(u, getPlanCycleSummary(u, now));
                const rowNumber = skip + idx + 1;
                return (
                  <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '14px 12px', color: '#64748b', fontSize: '0.82rem', fontFamily: 'monospace' }}>
                      {rowNumber.toLocaleString('en-IN')}
                    </td>

                    <td style={{ padding: '14px 12px' }}>
                      <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.95rem' }}>{row.name}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px', alignItems: 'center' }}>
                        <span
                          style={{
                            background: row.role === 'ADMIN' || row.role === 'SUPER_ADMIN' ? 'rgba(229, 9, 20, 0.2)' : 'rgba(255,255,255,0.06)',
                            color: row.role === 'ADMIN' || row.role === 'SUPER_ADMIN' ? '#fca5a5' : '#94a3b8',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                          }}
                        >
                          {row.role}
                        </span>
                        {row.country !== 'IN' && (
                          <span
                            style={{
                              background: 'rgba(70, 211, 105, 0.1)',
                              color: '#46d369',
                              border: '1px solid rgba(70, 211, 105, 0.25)',
                              padding: '1px 7px',
                              borderRadius: '10px',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                            }}
                          >
                            <EmojiIcon char="🌍" /> {row.country}
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '14px 12px' }}>
                      <div style={{ color: '#e2e8f0', fontSize: '0.9rem', wordBreak: 'break-word' }}>{row.email}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px' }}>
                        Joined {row.joinedDateLabel}
                        {row.signupSource && (
                          <>
                            {' · '}via <span style={{ color: '#94a3b8' }}>{row.signupSource}</span>
                            {row.signupMedium && row.signupMedium !== 'none' ? `/${row.signupMedium}` : ''}
                            {row.signupCampaign ? ` · ${row.signupCampaign}` : ''}
                          </>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '14px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                        <span
                          className="poster-tag"
                          style={{
                            background: row.plan === 'PLATINUM' ? '#e50914' : row.plan === 'GOLD' ? '#f26422' : '#262b36',
                            color: '#fff',
                            padding: '4px 10px',
                            borderRadius: '4px',
                            fontWeight: 800,
                            fontSize: '0.76rem',
                          }}
                        >
                          {row.plan}
                        </span>
                        {row.interval && (
                          <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 600 }}>
                            {row.interval}
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '14px 12px', fontSize: '0.86rem', color: row.isPaid ? '#e2e8f0' : '#64748b', whiteSpace: 'nowrap' }}>
                      {row.startDateLabel}
                    </td>

                    <td style={{ padding: '14px 12px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: '0.86rem', color: row.isPaid ? (row.expired ? '#f87171' : '#e2e8f0') : '#64748b', fontWeight: row.isPaid ? 600 : 400 }}>
                        {row.endDateLabel}
                      </div>
                      {row.isPaid && (
                        <div
                          style={{
                            fontSize: '0.7rem',
                            marginTop: '3px',
                            fontWeight: 700,
                            color: row.expired ? '#f87171' : row.remainingDays <= 30 ? '#fbbf24' : '#34d399',
                          }}
                        >
                          {row.statusLabel}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '14px 12px', whiteSpace: 'nowrap' }}>
                      <a
                        href={`/admin/users/${u.id}`}
                        style={{
                          background: 'rgba(255,255,255,0.08)',
                          border: '1px solid #3f3f46',
                          color: 'white',
                          padding: '7px 12px',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          textDecoration: 'none',
                          display: 'inline-block',
                        }}
                      >
                        <EmojiIcon char="📊" /> Profile &amp; Orders
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AdminPagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={matchingUsersCount}
        startIndex={startIndex}
        endIndex={endIndex}
        itemLabel="users"
        buildPageHref={buildPageHref}
      />
    </>
  );
}
