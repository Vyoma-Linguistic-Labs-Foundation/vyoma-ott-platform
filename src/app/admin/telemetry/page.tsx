import { Suspense } from 'react';
import { getTelemetryStats } from '@/app/actions/telemetry';
import TelemetryClient from './TelemetryClient';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

async function TelemetrySection() {
  const data = await getTelemetryStats();

  if (!data.success) {
    return (
      <div style={{ color: '#ef4444' }}>Failed to load telemetry stats.</div>
    );
  }

  return (
    <TelemetryClient
      totalEvents={data.totalEvents}
      byType={data.byType}
      topBanners={data.topBanners}
      recentEvents={data.recentEvents}
    />
  );
}

export default function AdminTelemetryPage() {
  return (
    <div style={{ padding: '30px' }}>
      <h1
        style={{
          fontSize: '2rem',
          fontWeight: 800,
          marginBottom: '20px',
          color: '#fff',
        }}
      >
        Telemetry Dashboard
      </h1>
      <p style={{ color: '#8f98a9', marginBottom: '30px' }}>
        Track user engagement, banner clicks, custom page views, and hotlinks
        here.
      </p>

      <Suspense fallback={<TableSectionSkeleton rows={8} kpiCount={4} />}>
        <TelemetrySection />
      </Suspense>
    </div>
  );
}
