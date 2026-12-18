'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { actionErrorText } from '@/lib/stale-build';

interface SyncWpOrdersButtonProps {
  currentOrderCount: number;
  variant?: 'banner' | 'button';
}

export default function SyncWpOrdersButton({
  currentOrderCount,
  variant = 'button',
}: SyncWpOrdersButtonProps) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setErrorText(null);
    setStatusText('Connecting to WordPress WooCommerce archive...');

    let nextPage: number | null = 1;
    let totalInserted = 0;

    try {
      while (nextPage !== null) {
        const res: Response = await fetch('/api/admin/orders/sync-wp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ startPage: nextPage, pageCount: 12 }),
        });
        const data: {
          error?: string;
          insertedCount?: number;
          totalWpOrders?: number;
          startPage?: number;
          endPage?: number;
          totalPages?: number;
          nextPage?: number | null;
        } = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Sync failed (HTTP ${res.status})`);
        }
        totalInserted += Number(data.insertedCount || 0);
        const totalWp = Number(data.totalWpOrders || 0);
        const processed = Math.min(totalWp, Number(data.endPage || 0) * 250);
        setStatusText(
          `Synced pages ${data.startPage}–${data.endPage} of ${data.totalPages} (${processed.toLocaleString('en-IN')} / ${totalWp.toLocaleString('en-IN')} scanned, +${totalInserted.toLocaleString('en-IN')} added)...`
        );
        nextPage = data.nextPage ?? null;
      }
      setStatusText(`Completed! +${totalInserted.toLocaleString('en-IN')} historical WordPress orders synced.`);
      router.refresh();
    } catch (err: any) {
      setErrorText(actionErrorText(err) || 'Failed to sync WordPress orders.');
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
            Historical WordPress Archive Not Yet Synced in This Database ({currentOrderCount.toLocaleString('en-IN')} orders loaded)
          </div>
          <div style={{ fontSize: '0.8rem', color: '#d1d5db', marginTop: '3px' }}>
            {errorText ? (
              <span style={{ color: '#f87171' }}>{errorText}</span>
            ) : statusText ? (
              <span style={{ color: '#46d369', fontWeight: 600 }}>{statusText}</span>
            ) : (
              'Import all 26,849 WooCommerce orders directly into this environment’s Master Sales Ledger.'
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSync}
          disabled={syncing}
          style={{
            background: syncing ? '#374151' : '#f59e0b',
            color: '#000',
            border: 'none',
            borderRadius: '8px',
            padding: '10px 18px',
            fontWeight: 900,
            fontSize: '0.84rem',
            cursor: syncing ? 'wait' : 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {syncing ? '⏳ Syncing Orders...' : '📥 Sync All 26,849 WP Orders'}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <button
        type="button"
        onClick={handleSync}
        disabled={syncing}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: '#1a1a1a',
          border: '1px solid #333',
          color: syncing ? '#fbbf24' : '#e5e7eb',
          padding: '10px 16px',
          borderRadius: '8px',
          fontWeight: 700,
          fontSize: '0.85rem',
          cursor: syncing ? 'wait' : 'pointer',
        }}
      >
        {syncing ? '⏳ Syncing WP Orders...' : '🔄 Sync WP Orders'}
      </button>
      {statusText && <span style={{ fontSize: '0.74rem', color: '#46d369' }}>{statusText}</span>}
      {errorText && <span style={{ fontSize: '0.74rem', color: '#f87171' }}>{errorText}</span>}
    </div>
  );
}
