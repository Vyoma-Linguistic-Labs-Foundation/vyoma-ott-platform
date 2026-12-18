"use client";

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Gift, CheckCircle2, X, Medal } from 'lucide-react';
import { getUserGamificationStats, redeemXpForGiftVoucher } from '@/app/actions/gamification';

interface GamificationStats {
  streakDays: number;
  xpPoints: number;
  scholarRank: string;
  badgeIcon: string;
  hasStudiedToday: boolean;
}

interface SanskritStreakWidgetProps {
  isEnabled?: boolean;
  initialStats?: GamificationStats;
}

export default function SanskritStreakWidget({ isEnabled = true, initialStats }: SanskritStreakWidgetProps) {
  const [stats, setStats] = useState<GamificationStats>(() => initialStats || {
    streakDays: 0,
    xpPoints: 0,
    scholarRank: "Sanskrit Seeker",
    badgeIcon: "🌱",
    hasStudiedToday: false
  });
  const [showModal, setShowModal] = useState(false);
  const [redeemedCode, setRedeemedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isEnabled && !initialStats) {
      getUserGamificationStats().then(data => {
        if (data) setStats(data as any);
      });
    }
  }, [isEnabled, initialStats]);

  useEffect(() => {
    if (!showModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModal]);

  if (!isEnabled) return null; // Turn off gracefully when disabled in Admin Dashboard

  const handleRedeem = async () => {
    setLoading(true);
    setRedeemError(null);
    try {
      const res = await redeemXpForGiftVoucher(500);
      if (res.success && res.code) {
        setRedeemedCode(res.code);
        // Refresh XP stats immediately
        getUserGamificationStats().then(data => {
          if (data) setStats(data as any);
        });
      } else {
        setRedeemError(res.error || "Redemption failed.");
      }
    } catch (e: any) {
      setRedeemError(e.message || "Redemption failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* HEADER TOP BAR PILL */}
      <div 
        onClick={() => setShowModal(true)}
        title="View your daily streak and rewards"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'linear-gradient(135deg, rgba(201, 146, 42, 0.15), rgba(242, 100, 34, 0.2))',
          border: '1px solid rgba(201, 146, 42, 0.4)',
          padding: '6px 14px',
          borderRadius: '30px',
          cursor: 'pointer',
          color: '#c9922a',
          fontSize: '0.85rem',
          fontWeight: 700,
          boxShadow: '0 0 12px rgba(201, 146, 42, 0.15)',
          transition: 'all 0.2s ease',
          userSelect: 'none'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-1px)';
          e.currentTarget.style.boxShadow = '0 0 18px rgba(201, 146, 42, 0.3)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 0 12px rgba(201, 146, 42, 0.15)';
        }}
      >
        <Medal size={16} color="#c9922a" aria-hidden="true" />
        <span>{stats.streakDays}-Day Streak</span>
        <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
        <span style={{ color: '#fff' }}>{stats.xpPoints} XP</span>
        <Medal size={15} color="#fbbf24" aria-hidden="true" />
        {stats.hasStudiedToday && (
          <span style={{
            fontSize: '0.68rem',
            background: 'rgba(34, 197, 94, 0.2)',
            border: '1px solid #22c55e',
            color: '#4ade80',
            padding: '2px 7px',
            borderRadius: '12px',
            fontWeight: 800
          }}>
            ✓ 1 XP Earned
          </span>
        )}
      </div>

      {/* GAMIFICATION & REWARDS MODAL */}
      {showModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-streak-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 14, 0.85)',
            backdropFilter: 'blur(12px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px'
          }}
        >
          <div style={{
            background: 'linear-gradient(180deg, #0b1324 0%, #050b14 100%)',
            border: '1px solid rgba(201, 146, 42, 0.35)',
            borderRadius: 'clamp(16px, 3vw, 24px)',
            width: '100%',
            maxWidth: '520px',
            maxHeight: 'calc(100dvh - 24px)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.75)',
            position: 'relative',
            color: '#fff',
            fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif"
          }}>
            {/* PINNED HEADER WITH ALWAYS-VISIBLE CLOSE BUTTON */}
            <div style={{
              flexShrink: 0,
              position: 'relative',
              textAlign: 'center',
              padding: 'clamp(16px, 3vw, 22px) 52px 12px',
              borderBottom: '1px solid rgba(255,255,255,0.06)'
            }}>
              <button
                type="button"
                aria-label="Close popup"
                title="Close"
                onClick={() => setShowModal(false)}
                style={{
                  position: 'absolute',
                  top: 'clamp(12px, 2.5vw, 16px)',
                  right: 'clamp(12px, 2.5vw, 16px)',
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  color: '#f8fafc',
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.2s ease'
                }}
              >
                <X size={18} />
              </button>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <Medal size={28} color="#fbbf24" aria-hidden="true" />
              </div>
              <h2 id="daily-streak-modal-title" style={{ margin: 0, fontSize: 'clamp(1.15rem, 3.5vw, 1.35rem)', fontWeight: 800, color: '#fff' }}>
                Your Daily Streak
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                Rank: <strong style={{ color: '#c9922a' }}>{stats.scholarRank}</strong>
              </p>
            </div>

            {/* SCROLLABLE MODAL BODY */}
            <div style={{
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              padding: '14px clamp(14px, 3.2vw, 24px) clamp(16px, 3.2vw, 22px)'
            }}>
              {/* DAILY STUDY RULE & STATUS NOTIFICATION */}
              <div style={{
                background: stats.hasStudiedToday ? 'rgba(34, 197, 94, 0.12)' : 'rgba(201, 146, 42, 0.12)',
                border: `1px solid ${stats.hasStudiedToday ? 'rgba(34, 197, 94, 0.35)' : 'rgba(201, 146, 42, 0.35)'}`,
                borderRadius: '14px',
                padding: '10px 14px',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}>
                <div style={{ fontSize: '1.35rem', flexShrink: 0 }}>{stats.hasStudiedToday ? '✅' : '📖'}</div>
                <div style={{ fontSize: '0.78rem', lineHeight: '1.4' }}>
                  {stats.hasStudiedToday ? (
                    <span style={{ color: '#4ade80' }}>
                      <strong>Today&apos;s 1 XP Earned!</strong> You accessed study material today. Your daily streak is safe.
                    </span>
                  ) : (
                    <span style={{ color: '#ddb04f' }}>
                      <strong>Daily Study Rule:</strong> Log in and open any course, video, or e-book to earn <strong>1 XP today</strong> and maintain your streak without fail!
                    </span>
                  )}
                </div>
              </div>

              {/* STREAK CALENDAR ROW */}
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '16px',
                padding: '12px 14px',
                marginBottom: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#c9922a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Medal size={15} color="#c9922a" aria-hidden="true" /> {stats.streakDays}-Day Active Study Streak
                  </span>
                  <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Goal: 500 Days (500 XP)</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '4px' }}>
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => {
                    const isActive = idx < stats.streakDays;
                    return (
                      <div key={day} style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
                        <div style={{
                          width: 'clamp(28px, 8.5vw, 36px)',
                          height: 'clamp(28px, 8.5vw, 36px)',
                          margin: '0 auto 5px',
                          borderRadius: '50%',
                          background: isActive ? 'linear-gradient(135deg, #c9922a, #f26422)' : 'rgba(255,255,255,0.05)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff',
                          fontWeight: 'bold',
                          fontSize: '0.8rem',
                          boxShadow: isActive ? '0 0 10px rgba(201, 146, 42, 0.4)' : 'none'
                        }}>
                          {isActive ? <CheckCircle2 size={16} /> : (idx + 1)}
                        </div>
                        <span style={{ fontSize: '0.68rem', color: isActive ? '#c9922a' : '#64748b' }}>{day}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* XP PROGRESS BAR */}
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '16px',
                padding: '12px 14px',
                marginBottom: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 700, marginBottom: '7px' }}>
                  <span style={{ color: '#fff' }}>Total XP</span>
                  <span style={{ color: '#38bdf8' }}>{stats.xpPoints} / 500 XP</span>
                </div>
                <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, (stats.xpPoints / 500) * 100)}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8, #818cf8)', borderRadius: '4px' }} />
                </div>
                <p style={{ margin: '7px 0 0', fontSize: '0.73rem', color: '#94a3b8' }}>
                  {stats.xpPoints >= 500
                    ? '🎉 500 XP Milestone reached! Claim your 15 days of free Platinum access below.'
                    : `Earn ${500 - stats.xpPoints} more XP (${500 - stats.xpPoints} daily material accesses) to unlock 15 Days of FREE Platinum Access!`
                  }
                </p>
              </div>

              {/* REWARDS REDEMPTION BOX */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(242, 100, 34, 0.15), rgba(168, 85, 247, 0.15))',
                border: '1px solid rgba(242, 100, 34, 0.3)',
                borderRadius: '16px',
                padding: '14px',
                textAlign: 'center'
              }}>
                <h4 style={{ margin: '0 0 5px', fontSize: 'clamp(0.9rem, 3vw, 0.98rem)', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <Gift color="#f26422" size={17} /> Redeem 500 XP for 15-Day Free Platinum
                </h4>
                <p style={{ margin: '0 0 12px', fontSize: '0.76rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                  Accumulate 500 XP through daily study to claim 15 days of Platinum subscription completely free!
                </p>

                {redeemError && (
                  <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#f87171', padding: '8px 12px', borderRadius: '8px', fontSize: '0.75rem', marginBottom: '10px' }}>
                    {redeemError}
                  </div>
                )}

                {redeemedCode ? (
                  <div style={{ background: '#0f172a', border: '1px dashed #22c55e', padding: '12px', borderRadius: '12px' }}>
                    <div style={{ fontSize: '0.73rem', color: '#4ade80', fontWeight: 700 }}>15-DAY PLATINUM VOUCHER CODE:</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fff', letterSpacing: '1.5px', margin: '5px 0', fontFamily: 'monospace', wordBreak: 'break-all' }}>{redeemedCode}</div>
                    
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(redeemedCode);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2500);
                        }}
                        style={{
                          background: copied ? '#22c55e' : 'rgba(255,255,255,0.1)',
                          color: '#fff',
                          border: '1px solid rgba(255,255,255,0.2)',
                          padding: '7px 14px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          fontSize: '0.78rem'
                        }}
                      >
                        {copied ? '✓ Copied!' : 'Copy Code'}
                      </button>
                      <Link
                        href={`/find-my-plan?voucher=1&code=${encodeURIComponent(redeemedCode)}#redeem-voucher`}
                        onClick={() => setShowModal(false)}
                        style={{
                          background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                          color: '#fff',
                          border: 'none',
                          padding: '7px 14px',
                          borderRadius: '8px',
                          fontWeight: 800,
                          textDecoration: 'none',
                          display: 'inline-block',
                          fontSize: '0.78rem'
                        }}
                      >
                        Apply Code in Find My Plan 🔑
                      </Link>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleRedeem}
                    disabled={loading || stats.xpPoints < 500}
                    style={{
                      width: '100%',
                      background: stats.xpPoints >= 500 ? 'linear-gradient(135deg, #f26422, #d55318)' : '#334155',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 16px',
                      borderRadius: '10px',
                      fontWeight: 800,
                      cursor: stats.xpPoints >= 500 ? 'pointer' : 'not-allowed',
                      fontSize: '0.82rem',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {loading ? 'Generating Code...' : stats.xpPoints < 500 ? `Need 500 XP to Unlock (${500 - stats.xpPoints} XP to go)` : 'Redeem 500 XP for 15-Day Platinum Access'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
