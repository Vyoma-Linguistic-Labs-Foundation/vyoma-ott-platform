'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { actionErrorText } from '@/lib/stale-build';

interface SyncWpUsersButtonProps {
  currentUserCount: number;
  variant?: 'banner' | 'button';
}

export default function SyncWpUsersButton({
  currentUserCount,
  variant = 'button',
}: SyncWpUsersButtonProps) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setErrorText(null);
    setStatusText('Connecting to WordPress user archive...');

    let totalUsersAdded = 0;
    let totalPlansApplied = 0;

    try {
      // Phase 1: Sync all 7,672+ WordPress users
      let nextUserPage: number | null = 1;
      while (nextUserPage !== null) {
        const res: Response = await fetch('/api/admin/users/sync-wp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'users', startPage: nextUserPage, pageCount: 10 }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `User sync failed (HTTP ${res.status})`);
        }
        totalUsersAdded += Number(data.insertedCount || 0);
        const totalWp = Number(data.totalWpItems || 0);
        const scanned = Math.min(totalWp, Number(data.endPage || 0) * 250);
        setStatusText(
          `Stage 1/2 Users: pages ${data.startPage}–${data.endPage} of ${data.totalPages} (${scanned.toLocaleString('en-IN')} / ${totalWp.toLocaleString('en-IN')} scanned, +${totalUsersAdded.toLocaleString('en-IN')} added)...`
        );
        nextUserPage = data.nextPage ?? null;
      }

      // Phase 2: Restore paid plans, start dates, and end dates from WooCommerce orders
      let nextPlanPage: number | null = 1;
      while (nextPlanPage !== null) {
        const res: Response = await fetch('/api/admin/users/sync-wp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'plans', startPage: nextPlanPage, pageCount: 15 }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Plan sync failed (HTTP ${res.status})`);
        }
        totalPlansApplied += Number(data.updatedPlansCount || 0);
        const totalOrders = Number(data.totalWpItems || 0);
        const scanned = Math.min(totalOrders, Number(data.endPage || 0) * 250);
        setStatusText(
          `Stage 2/2 Plans: orders pages ${data.startPage}–${data.endPage} of ${data.totalPages} (${scanned.toLocaleString('en-IN')} / ${totalOrders.toLocaleString('en-IN')} scanned, ${totalPlansApplied.toLocaleString('en-IN')} plans synced)...`
        );
        nextPlanPage = data.nextPage ?? null;
      }

      setStatusText(
        `Completed! +${totalUsersAdded.toLocaleString('en-IN')} users imported & ${totalPlansApplied.toLocaleString('en-IN')} subscription plans synchronized.`
      );
      router.refresh();
    } catch (err: any) {
      setErrorText(actionErrorText(err) || 'Failed to sync WordPress users.');
    } finally {
      setSyncing(false);
    }
  };

  if (variant === 'banner') {
    return (
      <div
        style={{
          background: 'rgba(245, 158, 11, 0.1)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '18px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#fbbf24' }}>
            WordPress User Archive Not Yet Synced in This Environment ({currentUserCount.toLocaleString('en-IN')} users loaded)
          </div>
          <div style={{ fontSize: '0.8rem', color: '#d1d5db', marginTop: '3px' }}>
            {errorText ? (
              <span style={{ color: '#f87171' }}>{errorText}</span>
            ) : statusText ? (
              <span style={{ color: '#46d369', fontWeight: 600 }}>{statusText}</span>
            ) : (
              'Import all 7,672 migrated WordPress users with their Email IDs, Plan Tiers, Start Dates, and End Dates into this database.'
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          style={{
            background: syncing ? '#374151' : '#f59e0b',
            color: syncing ? '#d1d5db' : '#000',
            border: 'none',
            padding: '10px 18px',
            borderRadius: '8px',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: syncing ? 'not-allowed' : 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {syncing ? 'Syncing WordPress Users...' : '👥 Sync 7,672 WordPress Users & Plans'}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={handleSync}
        disabled={syncing}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: 'rgba(245, 158, 11, 0.14)',
          color: '#fbbf24',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          padding: '10px 16px',
          borderRadius: '8px',
          fontWeight: 700,
          fontSize: '0.9rem',
          cursor: syncing ? 'wait' : 'pointer',
        }}
      >
        {syncing ? 'Syncing WP Users...' : '🔄 Sync WP Users'}
      </button>
      {(errorText || statusText) && (
        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: errorText ? '#f87171' : '#46d369' }}>
          {errorText || statusText}
        </span>
      )}
    </div>
  );
}
