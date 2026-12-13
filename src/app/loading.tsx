export default function RootLoading() {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--background, #030b17)',
        paddingTop: '110px',
      }}
    >
      {/* Top streaming progress bar */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '3px',
          zIndex: 9999,
          overflow: 'hidden',
          background: 'rgba(255,255,255,0.06)',
        }}
      >
        <div
          className="admin-skeleton"
          style={{
            width: '100%',
            height: '100%',
            background:
              'linear-gradient(90deg, transparent 0%, var(--primary, #f26422) 50%, transparent 100%)',
            backgroundSize: '200% 100%',
          }}
        />
      </div>

      <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '24px' }}>
        <div
          className="admin-skeleton"
          style={{ width: '100%', height: '320px', borderRadius: '18px', marginBottom: '32px' }}
        />
        <div
          className="admin-skeleton"
          style={{ width: '220px', height: '24px', marginBottom: '18px' }}
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: '18px',
          }}
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="admin-skeleton"
              style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: '12px' }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
