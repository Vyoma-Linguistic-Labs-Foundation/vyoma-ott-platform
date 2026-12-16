import EmojiIcon from '@/app/components/EmojiIcon';
export function AdminCyberLoaderBanner({
  title = 'VYOMA MISSION CONTROL',
  subtitle = 'Streaming telemetry & encrypted ledger chunks in real time...',
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div className="admin-cyber-loader" role="status" aria-live="polite">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className="admin-orbit-wrap" aria-hidden="true">
            <div className="admin-orbit-outer" />
            <div className="admin-orbit-inner" />
            <div className="admin-orbit-core"><EmojiIcon char="⚡" /></div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: '0.95rem',
                  fontWeight: 900,
                  letterSpacing: '1.2px',
                  color: '#fff',
                  textTransform: 'uppercase',
                }}
              >
                {title}
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  background: 'rgba(242, 100, 34, 0.16)',
                  border: '1px solid rgba(242, 100, 34, 0.4)',
                  color: '#fb923c',
                  letterSpacing: '0.8px',
                  textTransform: 'uppercase',
                }}
              >
                ● LIVE STREAMING
              </span>
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                color: '#94a3b8',
                marginTop: '4px',
                fontFamily: 'monospace',
              }}
            >
              {subtitle}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div className="admin-eq-wrap" aria-hidden="true">
            <div className="admin-eq-bar" style={{ animationDelay: '0s' }} />
            <div className="admin-eq-bar" style={{ animationDelay: '0.15s' }} />
            <div className="admin-eq-bar" style={{ animationDelay: '0.3s' }} />
            <div className="admin-eq-bar" style={{ animationDelay: '0.45s' }} />
            <div className="admin-eq-bar" style={{ animationDelay: '0.2s' }} />
          </div>
          <span
            style={{
              fontSize: '0.72rem',
              fontFamily: 'monospace',
              fontWeight: 800,
              color: '#38bdf8',
              letterSpacing: '0.8px',
            }}
          >
            SYNCING...
          </span>
        </div>
      </div>

      <div className="admin-laser-track" aria-hidden="true">
        <div className="admin-laser-beam" />
      </div>
    </div>
  );
}

const KPI_GLOW_BORDERS = [
  'rgba(70, 211, 105, 0.25)',
  'rgba(59, 130, 246, 0.25)',
  'rgba(6, 182, 212, 0.25)',
  'rgba(168, 85, 247, 0.25)',
];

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
          className="stat-card admin-cyber-card"
          style={{
            background:
              'linear-gradient(145deg, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.2) 100%)',
            border: `1px solid ${KPI_GLOW_BORDERS[idx % KPI_GLOW_BORDERS.length]}`,
            padding: '25px',
            borderRadius: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="admin-skeleton" style={{ width: '48%', height: '14px' }} />
            <div
              className="admin-orbit-wrap"
              style={{ width: '34px', height: '34px' }}
              aria-hidden="true"
            >
              <div className="admin-orbit-outer" />
              <div className="admin-orbit-inner" style={{ inset: '5px' }} />
            </div>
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
      className="admin-cyber-card"
      style={{
        backgroundColor: 'var(--card-bg)',
        padding: '30px',
        borderRadius: '16px',
        border: '1px solid rgba(242,100,34,0.16)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '10px',
        }}
      >
        <div className="admin-skeleton" style={{ width: titleWidth, height: '22px' }} />
        <div className="admin-eq-wrap" style={{ height: '16px' }} aria-hidden="true">
          <div className="admin-eq-bar" style={{ height: '14px', animationDelay: '0s' }} />
          <div className="admin-eq-bar" style={{ height: '14px', animationDelay: '0.18s' }} />
          <div className="admin-eq-bar" style={{ height: '14px', animationDelay: '0.35s' }} />
        </div>
      </div>
      <div className="admin-skeleton" style={{ width: '64%', height: '12px', marginBottom: '26px' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              className="admin-skeleton"
              style={{ width: '28px', height: '28px', borderRadius: '6px', flexShrink: 0 }}
            />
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
      className="admin-cyber-card"
      style={{
        marginTop: '25px',
        backgroundColor: 'rgba(0,0,0,0.28)',
        padding: '25px',
        borderRadius: '16px',
        border: '1px solid rgba(56,189,248,0.16)',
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
              border: '1px solid rgba(255,255,255,0.06)',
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
      <AdminCyberLoaderBanner
        title="Loading Backend Data Stream"
        subtitle="Scanning indexed records, verifying aggregates, and streaming rows..."
      />
      {showKpis && <KpiGridSkeleton count={kpiCount} />}
      <div
        className="admin-cyber-card"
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
        className="admin-cyber-card"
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
      <AdminCyberLoaderBanner
        title="Vyoma Mission Control // Booting Console"
        subtitle="Preparing live analytics, financial streams, and operational telemetry..."
      />
      <KpiGridSkeleton count={4} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '25px' }}>
        <PanelListSkeleton rows={5} />
        <PanelListSkeleton rows={5} />
      </div>
    </div>
  );
}
