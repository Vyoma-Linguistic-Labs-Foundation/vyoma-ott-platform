import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { NOT_TRACKED_PARAM, periodLabel, signupSourceWhere } from '@/lib/signup-source-filters';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

const PAGE_SIZE = 100;

type UsersSearchParams = {
  plan?: string;
  role?: string;
  q?: string;
  region?: string;
  page?: string;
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

  const filterPlan = sp.plan || '';
  const filterRole = sp.role || '';
  const searchQuery = (sp.q || '').trim();
  const filterRegion = sp.region || '';
  const currentPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const filterSource = (sp.source || '').trim();
  const filterMedium = sp.medium ?? '';
  const filterCampaign = sp.campaign ?? '';
  const filterJoined = sp.joined || '';
  const hasSourceFilter = !!(filterSource || filterMedium || filterCampaign || filterJoined);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
           <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}>User & Role Management</h1>
           <p style={{ color: '#aaa', marginTop: '5px' }}>
             View registered customers, search populations, and manage access tags.
           </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <a href="/admin/users/sources" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#111', color: '#fff', border: '1px solid #333', padding: '10px 20px', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '0.95rem' }}>
            📈 Sign-ups by Source
          </a>
          <a href="/admin/users/import" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'var(--primary)', color: '#fff', padding: '10px 20px', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '0.95rem', boxShadow: '0 4px 15px rgba(242,100,34,0.3)' }}>
            📥 Bulk Import / Ingestion
          </a>
        </div>
      </div>

      {/* Active sign-up source filter */}
      {hasSourceFilter && (() => {
        const show = (v: string) => (v === NOT_TRACKED_PARAM ? '(none)' : v);
        const clearParams = new URLSearchParams();
        if (filterPlan) clearParams.set('plan', filterPlan);
        if (filterRole) clearParams.set('role', filterRole);
        if (searchQuery) clearParams.set('q', searchQuery);
        if (filterRegion) clearParams.set('region', filterRegion);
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
              <a href={clearHref} style={{ color: '#aaa', textDecoration: 'none', fontWeight: 700 }}>Clear source filter ✕</a>
            </span>
          </div>
        );
      })()}

      {/* QUICK DISCOVERY & FILTER CONSOLE - Renders immediately */}
      <div style={{ background: 'var(--card-bg)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)', marginBottom: '25px' }}>
         <form method="GET" style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'flex-end' }}>
            
            <div style={{ flex: 1, minWidth: '250px' }}>
               <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Search User Name / Email</label>
               <input 
                 type="text" 
                 name="q" 
                 defaultValue={searchQuery} 
                 placeholder="Enter email or name keyword..." 
                 style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 15px', borderRadius: '6px', outline: 'none' }} 
               />
            </div>

            <div>
               <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Tier Filter</label>
               <select name="plan" defaultValue={filterPlan} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '130px' }}>
                  <option value="">-- All Plans --</option>
                  <option value="FREE">FREE</option>
                  <option value="GOLD">GOLD</option>
                  <option value="PLATINUM">PLATINUM</option>
               </select>
            </div>

            <div>
               <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Geographic Region</label>
               <select name="region" defaultValue={filterRegion} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '150px' }}>
                  <option value="">-- All Regions --</option>
                  <option value="DOMESTIC">🇮🇳 Domestic (India)</option>
                  <option value="ABROAD">🌍 Abroad / International</option>
               </select>
            </div>

            <div>
               <label style={{ display: 'block', color: '#aaa', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>System Role</label>
               <select name="role" defaultValue={filterRole} style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', minWidth: '140px' }}>
                  <option value="">-- All Roles --</option>
                  <option value="USER">USER</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="FINANCE">FINANCE</option>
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
                 style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '10px 12px', borderRadius: '6px', outline: 'none', width: '150px' }}
               />
               {filterMedium && <input type="hidden" name="medium" value={filterMedium} />}
               {filterCampaign && <input type="hidden" name="campaign" value={filterCampaign} />}
               {filterJoined && <input type="hidden" name="joined" value={filterJoined} />}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
               <button type="submit" style={{ background: 'var(--primary)', color: '#fff', padding: '10px 20px', borderRadius: '6px', border: 'none', fontWeight: 900, cursor: 'pointer' }}>
                  🔍 Search
               </button>
               {(filterPlan || filterRole || searchQuery || filterRegion || hasSourceFilter) && (
                  <a href="/admin/users" style={{ background: '#222', color: '#999', padding: '10px 15px', borderRadius: '6px', textDecoration: 'none', fontSize: '0.9rem', display: 'flex', alignItems: 'center' }}>
                     Clear
                  </a>
               )}
            </div>

         </form>
      </div>

      {/* STREAMED CUSTOMER TABLE */}
      <Suspense
        key={JSON.stringify(sp)}
        fallback={<TableSectionSkeleton rows={8} showKpis={false} />}
      >
        <UsersTableSection
          filterPlan={filterPlan}
          filterRole={filterRole}
          searchQuery={searchQuery}
          filterRegion={filterRegion}
          currentPage={currentPage}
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
  filterRole,
  searchQuery,
  filterRegion,
  currentPage,
  filterSource,
  filterMedium,
  filterCampaign,
  filterJoined,
}: {
  filterPlan: string;
  filterRole: string;
  searchQuery: string;
  filterRegion: string;
  currentPage: number;
  filterSource: string;
  filterMedium: string;
  filterCampaign: string;
  filterJoined: string;
}) {
  const whereClause: any = {
    ...signupSourceWhere({ source: filterSource, medium: filterMedium, campaign: filterCampaign, joined: filterJoined }),
  };

  if (filterPlan) {
    whereClause.plan = filterPlan;
  }
  if (filterRole) {
    whereClause.role = filterRole;
  }
  if (filterRegion) {
    if (filterRegion === 'DOMESTIC') {
      whereClause.country = 'IN';
    } else if (filterRegion === 'ABROAD') {
      whereClause.country = { not: 'IN' };
    }
  }
  if (searchQuery) {
    whereClause.OR = [
      { email: { contains: searchQuery, mode: 'insensitive' } },
      { name: { contains: searchQuery, mode: 'insensitive' } },
    ];
  }

  const [totalUsers, users] = await Promise.all([
    prisma.user.count({ where: whereClause }),
    prisma.user.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        plan: true,
        planInterval: true,
        country: true,
        signupSource: true,
        signupMedium: true,
        signupCampaign: true,
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));

  const buildPageHref = (pageNum: number) => {
    const params = new URLSearchParams();
    if (filterPlan) params.set('plan', filterPlan);
    if (filterRole) params.set('role', filterRole);
    if (searchQuery) params.set('q', searchQuery);
    if (filterRegion) params.set('region', filterRegion);
    if (filterSource) params.set('source', filterSource);
    if (filterMedium) params.set('medium', filterMedium);
    if (filterCampaign) params.set('campaign', filterCampaign);
    if (filterJoined) params.set('joined', filterJoined);
    params.set('page', String(pageNum));
    return `/admin/users?${params.toString()}`;
  };

  return (
    <>
      <div style={{ marginBottom: '12px', color: '#f26422', fontWeight: 700, fontSize: '0.9rem' }}>
        {totalUsers.toLocaleString('en-IN')} matching user(s)
      </div>

      {/* CUSTOMER CLUSTER TABLE */}
      <div style={{ background: 'var(--card-bg)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left' }}>
              <th style={{ padding: '15px' }}>Customer Info</th>
              <th style={{ padding: '15px' }}>Current Role</th>
              <th style={{ padding: '15px' }}>Subscription Plan</th>
              <th style={{ padding: '15px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: '60px', textAlign: 'center', color: '#555' }}>
                   🚫 No matching customer records located for the specified query.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <div style={{ fontWeight: 'bold', color: '#fff' }}>{u.name || 'Anonymous'}</div>
                        <div style={{ fontSize: '0.9rem', color: '#aaa' }}>{u.email}</div>
                        {u.signupSource && (
                          <div style={{ fontSize: '0.75rem', color: '#777', marginTop: '3px' }}>
                            Signed up via <span style={{ color: '#ccc' }}>{u.signupSource}</span>
                            {u.signupMedium && u.signupMedium !== 'none' ? ` / ${u.signupMedium}` : ''}
                            {u.signupCampaign ? ` · ${u.signupCampaign}` : ''}
                          </div>
                        )}
                      </div>
                      {u.country && u.country !== 'IN' && (
                        <span style={{ 
                          background: 'rgba(70, 211, 105, 0.1)', 
                          color: '#46d369', 
                          border: '1px solid rgba(70, 211, 105, 0.2)', 
                          padding: '2px 8px', 
                          borderRadius: '12px', 
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          🌍 Abroad ({u.country})
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '15px' }}>
                     <span style={{ 
                       background: u.role === 'ADMIN' || u.role === 'SUPER_ADMIN' ? 'rgba(229, 9, 20, 0.2)' : 'rgba(255,255,255,0.05)',
                       color: u.role === 'ADMIN' || u.role === 'SUPER_ADMIN' ? '#e50914' : 'white',
                       padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem'
                     }}>
                       {u.role}
                     </span>
                  </td>
                  <td style={{ padding: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="poster-tag" style={{ 
                        background: u.plan === 'PLATINUM' ? '#e50914' : (u.plan === 'GOLD' ? '#f26422' : '#333'),
                        padding: '4px 10px',
                        borderRadius: '3px',
                        fontWeight: 'bold'
                      }}>
                        {u.plan}
                      </span>
                      {u.planInterval && <span style={{ fontSize: '0.8rem', color: '#777' }}>({u.planInterval})</span>}
                    </div>
                  </td>
                  <td style={{ padding: '15px' }}>
                    <a href={`/admin/users/${u.id}`} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid #444', color: 'white', padding: '6px 12px', borderRadius: '4px', fontSize: '0.9rem', textDecoration: 'none', transition: 'all 0.2s' }}>
                      📊 View Customer Profile & Orders
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', color: '#aaa', fontSize: '0.9rem' }}>
          <span>
            Page <strong style={{ color: '#fff' }}>{currentPage}</strong> of <strong style={{ color: '#fff' }}>{totalPages}</strong>
          </span>
          <div style={{ display: 'flex', gap: '10px' }}>
            {currentPage > 1 && (
              <a href={buildPageHref(currentPage - 1)} style={{ padding: '8px 14px', background: '#111', border: '1px solid #333', borderRadius: '6px', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a href={buildPageHref(currentPage + 1)} style={{ padding: '8px 14px', background: '#111', border: '1px solid #333', borderRadius: '6px', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>
                Next →
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
