"use client";

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { redeemVoucherCode } from '@/app/actions/gift';
import { buildVoucherAutoRenewNotice, formatVoucherExpiry } from '@/lib/voucher-grant';

interface GiftVoucherBoxProps {
  isLoggedIn: boolean;
  autoRenewActive: boolean;
  currentPlan?: string | null;
}

interface RedeemedResult {
  plan?: string;
  durationLabel?: string;
  note?: string | null;
  sponsoredBy?: string | null;
  autoRenewActive?: boolean;
  planExpiresAt?: string | null;
}

/**
 * Inline Gift Voucher / Activation Key redemption card displayed on `/subscribe` so members
 * (including active Platinum subscribers) can apply gifted codes without starting a new checkout.
 */
export default function GiftVoucherBox({
  isLoggedIn,
  autoRenewActive,
  currentPlan,
}: GiftVoucherBoxProps) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RedeemedResult | null>(null);

  const normalizedPlan = (currentPlan || 'FREE').toUpperCase();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean) return;

    if (!isLoggedIn) {
      router.push(`/login?callbackUrl=${encodeURIComponent(`/redeem?code=${clean}`)}`);
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await redeemVoucherCode(clean);
      if (res.success) {
        setResult({
          plan: res.plan,
          durationLabel: res.durationLabel,
          note: res.note,
          sponsoredBy: res.sponsoredBy,
          autoRenewActive: res.autoRenewActive,
          planExpiresAt: res.planExpiresAt,
        });
        setCode('');
        router.refresh();
      } else {
        setError(res.error || 'Could not redeem this activation code.');
      }
    } catch {
      setError('A network error occurred while validating your voucher code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="gift-voucher-redeem"
      aria-label="Redeem Gift Voucher"
      style={{
        marginTop: '10px',
        marginBottom: '65px',
        background: 'linear-gradient(135deg, rgba(15, 22, 36, 0.78) 0%, rgba(10, 14, 24, 0.92) 100%)',
        border: '1px solid rgba(242, 100, 34, 0.28)',
        borderRadius: '20px',
        padding: '28px 30px',
        boxShadow: '0 18px 45px rgba(0, 0, 0, 0.35)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          gap: '24px',
          alignItems: 'center',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '1.5px',
              textTransform: 'uppercase',
              color: '#ff8c53',
              background: 'rgba(242, 100, 34, 0.12)',
              border: '1px solid rgba(242, 100, 34, 0.25)',
              padding: '4px 12px',
              borderRadius: '999px',
              marginBottom: '10px',
            }}
          >
            Gift / Reward Key
          </span>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 700, color: '#fff', margin: '0 0 8px' }}>
            Have a Gift Voucher Code?
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: 1.55, margin: 0 }}>
            Redeem a friend&apos;s <code style={{ color: '#e2e8f0' }}>GIFT-VYOM-...</code> key right here.
            {normalizedPlan !== 'FREE'
              ? ` Same-plan vouchers extend your ${normalizedPlan} expiry date directly; other tiers automatically add equal-value days to your current ${normalizedPlan} plan.`
              : ' Your gifted membership activates immediately without entering card or UPI details.'}
          </p>

          {autoRenewActive && !result && (
            <div
              style={{
                marginTop: '12px',
                background: 'rgba(251, 191, 36, 0.09)',
                border: '1px solid rgba(251, 191, 36, 0.28)',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '0.8rem',
                color: '#fde68a',
                lineHeight: 1.5,
              }}
            >
              <strong>Auto-Renew Notice:</strong> {buildVoucherAutoRenewNotice(null)}{' '}
              <Link href="/profile" style={{ color: '#fff', textDecoration: 'underline', fontWeight: 600 }}>
                Manage Auto-Renew →
              </Link>
            </div>
          )}
        </div>

        <div>
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
              placeholder="GIFT-VYOM-XXXX-YYYY"
              aria-label="Gift voucher activation code"
              autoComplete="off"
              style={{
                flex: '1 1 220px',
                minWidth: 0,
                background: 'rgba(0, 0, 0, 0.45)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: '12px',
                padding: '13px 16px',
                color: '#fff',
                fontFamily: 'monospace',
                fontSize: '0.95rem',
                letterSpacing: '1.2px',
                fontWeight: 700,
                textTransform: 'uppercase',
              }}
            />
            <button
              type="submit"
              disabled={loading || !code.trim()}
              style={{
                padding: '13px 22px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: loading ? 'wait' : code.trim() ? 'pointer' : 'not-allowed',
                opacity: code.trim() ? 1 : 0.6,
                whiteSpace: 'nowrap',
              }}
            >
              {loading ? 'Activating...' : isLoggedIn ? 'Activate Gift Code' : 'Sign In to Redeem'}
            </button>
          </form>

          <div style={{ marginTop: '8px', fontSize: '0.78rem', color: '#64748b' }}>
            Need to check or unbox a gift card first?{' '}
            <Link href="/redeem" style={{ color: '#cbd5e1', textDecoration: 'underline' }}>
              Open Gift Unboxing Page
            </Link>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                marginTop: '12px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '0.84rem',
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          {result && (
            <div
              style={{
                marginTop: '14px',
                background: 'rgba(34, 197, 94, 0.1)',
                border: '1px solid rgba(70, 211, 105, 0.4)',
                borderRadius: '12px',
                padding: '14px 16px',
              }}
            >
              <div style={{ color: '#4ade80', fontWeight: 800, fontSize: '0.95rem' }}>
                ✓ Activated {result.durationLabel} {result.plan} Access
                {formatVoucherExpiry(result.planExpiresAt)
                  ? ` · Valid until ${formatVoucherExpiry(result.planExpiresAt)}`
                  : ''}
              </div>
              {result.note && (
                <div style={{ color: '#e2e8f0', fontSize: '0.83rem', marginTop: '6px', lineHeight: 1.45 }}>
                  {result.note}
                </div>
              )}
              {result.sponsoredBy && (
                <div style={{ color: '#86efac', fontSize: '0.8rem', marginTop: '5px', fontStyle: 'italic' }}>
                  {result.sponsoredBy}
                </div>
              )}
              {result.autoRenewActive && (
                <div
                  style={{
                    marginTop: '10px',
                    background: 'rgba(251, 191, 36, 0.12)',
                    border: '1px solid rgba(251, 191, 36, 0.35)',
                    borderRadius: '8px',
                    padding: '9px 11px',
                    fontSize: '0.8rem',
                    color: '#fde68a',
                    lineHeight: 1.45,
                  }}
                >
                  <strong>Important:</strong> {buildVoucherAutoRenewNotice(result.planExpiresAt)}{' '}
                  <Link href="/profile" style={{ color: '#fff', textDecoration: 'underline', fontWeight: 700 }}>
                    Go to Profile Auto-Renew Settings →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
