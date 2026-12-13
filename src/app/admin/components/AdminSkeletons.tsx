export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="stats-grid"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '36px',
      }}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="stat-card"
          style={{
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid rgba(255,255,255,0.06)',
            padding: '25px',
            borderRadius: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="admin-skeleton" style={{ width: '48%', height: '14px' }} />
            <div className="admin-skeleton" style={{ width: '38px', height: '38px', borderRadius: '10px' }} />
          </div>
          <div className="admin-skeleton" style={{ width: '62%', height: '36px', marginTop: '14px' }} />
          <div className="admin-skeleton" style={{ width: '75%', height: '12px', marginTop: '12px' }} />
        </div>
      ))}
    </div>
  );
}

export function PanelListSkeleton({
  rows = 5,
  titleWidth = '42%',
}: {
  rows?: number;
  titleWidth?: string;
}) {
  return (
    <div
      style={{
        backgroundColor: 'var(--card-bg)',
        padding: '30px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.05)',
      }}
    >
      <div className="admin-skeleton" style={{ width: titleWidth, height: '22px', marginBottom: '10px' }} />
      <div className="admin-skeleton" style={{ width: '64%', height: '12px', marginBottom: '26px' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div className="admin-skeleton" style={{ width: '28px', height: '28px', borderRadius: '6px', flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div className="admin-skeleton" style={{ width: '70%', height: '14px', marginBottom: '8px' }} />
              <div className="admin-skeleton" style={{ width: '100%', height: '6px', borderRadius: '3px' }} />
            </div>
            <div className="admin-skeleton" style={{ width: '56px', height: '24px', flexShrink: 0 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RecentProfilesSkeleton() {
  return (
    <div
      style={{
        marginTop: '25px',
        backgroundColor: 'rgba(0,0,0,0.2)',
        padding: '25px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.04)',
      }}
    >
      <div className="admin-skeleton" style={{ width: '240px', height: '20px', marginBottom: '16px' }} />
      <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              background: '#111',
              padding: '14px 20px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.04)',
              flex: '1 1 200px',
            }}
          >
            <div className="admin-skeleton" style={{ width: '80%', height: '14px', marginBottom: '8px' }} />
            <div className="admin-skeleton" style={{ width: '50%', height: '11px' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSectionSkeleton({
  rows = 8,
  showKpis = true,
  kpiCount = 4,
}: {
  rows?: number;
  showKpis?: boolean;
  kpiCount?: number;
}) {
  return (
    <div>
      {showKpis && <KpiGridSkeleton count={kpiCount} />}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.07)',
          borderRadius: '14px',
          padding: '20px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <div className="admin-skeleton" style={{ flex: '1 1 200px', height: '38px' }} />
          <div className="admin-skeleton" style={{ width: '160px', height: '38px' }} />
          <div className="admin-skeleton" style={{ width: '160px', height: '38px' }} />
          <div className="admin-skeleton" style={{ width: '120px', height: '38px' }} />
        </div>
      </div>
      <div
        style={{
          background: '#0d0f13',
          border: '1px solid rgba(255,255,255,0.07)',
          borderRadius: '14px',
          padding: '20px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-skeleton" style={{ width: '100%', height: '34px' }} />
          {Array.from({ length: rows }).map((_, idx) => (
            <div
              key={idx}
              className="admin-skeleton"
              style={{ width: '100%', height: '42px', opacity: Math.max(0.35, 1 - idx * 0.08) }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function DashboardPageSkeleton() {
  return (
    <div style={{ paddingBottom: '60px' }}>
      <div
        className="admin-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '30px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ minWidth: '240px', flex: '1 1 320px' }}>
          <div className="admin-skeleton" style={{ width: '280px', height: '36px', marginBottom: '10px' }} />
          <div className="admin-skeleton" style={{ width: '380px', maxWidth: '100%', height: '14px' }} />
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <div className="admin-skeleton" style={{ width: '140px', height: '42px' }} />
          <div className="admin-skeleton" style={{ width: '140px', height: '42px' }} />
        </div>
      </div>
      <KpiGridSkeleton count={4} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '25px' }}>
        <PanelListSkeleton rows={5} />
        <PanelListSkeleton rows={5} />
      </div>
    </div>
  );
}
