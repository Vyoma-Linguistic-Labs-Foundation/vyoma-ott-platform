"use client";

import { useState, useEffect } from 'react';
import { Flame, Award, Gift, Sparkles, Trophy, ChevronRight, CheckCircle2, Crown, Medal, Sprout, BookOpen, X, KeyRound, Check } from 'lucide-react';

/** Level badge by XP (same thresholds as getBadgeIcon in actions/gamification), as an icon instead of an emoji */
function LevelBadge({ xp, size }: { xp: number; size: number }) {
  if (xp >= 500) return <Crown size={size} color="#fbbf24" aria-hidden="true" />;
  if (xp >= 250) return <Medal size={size} color="#fbbf24" aria-hidden="true" />;
  if (xp >= 100) return <Flame size={size} color="#f97316" aria-hidden="true" />;
  return <Sprout size={size} color="#22c55e" aria-hidden="true" />;
}
import { getUserGamificationStats, redeemXpForGiftVoucher } from '@/app/actions/gamification';
import FindMyPlanModal from './FindMyPlanModal';

interface SanskritStreakWidgetProps {
  isEnabled?: boolean;
}

export default function SanskritStreakWidget({ isEnabled = true }: SanskritStreakWidgetProps) {
  const [stats, setStats] = useState({
    streakDays: 0,
    xpPoints: 0,
    scholarRank: "Sanskrit Seeker",
    badgeIcon: "🌱",
    hasStudiedToday: false
  });
  const [showModal, setShowModal] = useState(false);
  const [showFindMyPlan, setShowFindMyPlan] = useState(false);
  const [redeemedCode, setRedeemedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isEnabled) {
      getUserGamificationStats().then(data => {
        if (data) setStats(data as any);
      });
    }
  }, [isEnabled]);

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
        title="View Daily Sanskrit Learning Streak & Scholar Rewards"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(242, 100, 34, 0.2))',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          padding: '6px 14px',
          borderRadius: '30px',
          cursor: 'pointer',
          color: '#fbbf24',
          fontSize: '0.85rem',
          fontWeight: 700,
          boxShadow: '0 0 12px rgba(245, 158, 11, 0.15)',
          transition: 'all 0.2s ease',
          userSelect: 'none'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-1px)';
          e.currentTarget.style.boxShadow = '0 0 18px rgba(245, 158, 11, 0.3)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.15)';
        }}
      >
        <Flame size={16} color="#f59e0b" style={{ animation: 'pulse 1.5s infinite' }} />
        <span>{stats.streakDays}-Day Streak</span>
        <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
        <span style={{ color: '#fff' }}>{stats.xpPoints} XP</span>
        <LevelBadge xp={stats.xpPoints} size={15} />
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
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Check size={11} strokeWidth={3} aria-hidden="true" /> 1 XP Earned</span>
          </span>
        )}
      </div>

      {/* GAMIFICATION & REWARDS MODAL */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(2, 6, 14, 0.85)',
          backdropFilter: 'blur(12px)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'linear-gradient(180deg, #0b1324 0%, #050b14 100%)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            borderRadius: '24px',
            width: '100%',
            maxWidth: '520px',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
            position: 'relative',
            color: '#fff',
            fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif"
          }}>
            {/* CLOSE BUTTON */}
            <button
              onClick={() => setShowModal(false)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                color: '#aaa',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontSize: '1rem'
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>

            {/* HEADER */}
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{ marginBottom: '6px', display: 'flex', justifyContent: 'center' }}><LevelBadge xp={stats.xpPoints} size={40} /></div>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#fff' }}>
                Daily Sanskrit Scholar Dashboard
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
                Rank: <strong style={{ color: '#fbbf24' }}>{stats.scholarRank}</strong>
              </p>
            </div>

            {/* DAILY STUDY RULE & STATUS NOTIFICATION */}
            <div style={{
              background: stats.hasStudiedToday ? 'rgba(34, 197, 94, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              border: `1px solid ${stats.hasStudiedToday ? 'rgba(34, 197, 94, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
              borderRadius: '14px',
              padding: '12px 16px',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <div style={{ flexShrink: 0, display: 'flex' }}>{stats.hasStudiedToday ? <CheckCircle2 size={24} color="#22c55e" aria-hidden="true" /> : <BookOpen size={24} color="#f59e0b" aria-hidden="true" />}</div>
              <div style={{ fontSize: '0.8rem', lineHeight: '1.4' }}>
                {stats.hasStudiedToday ? (
                  <span style={{ color: '#4ade80' }}>
                    <strong>Today&apos;s 1 XP Earned!</strong> You accessed study material today. Your daily streak is safe.
                  </span>
                ) : (
                  <span style={{ color: '#fcd34d' }}>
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
              padding: '16px',
              marginBottom: '18px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Flame size={16} aria-hidden="true" /> {stats.streakDays}-Day Active Study Streak
                </span>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Goal: 500 Days (500 XP)</span>
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => {
                  const isActive = idx < stats.streakDays;
                  return (
                    <div key={day} style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{
                        width: '36px',
                        height: '36px',
                        margin: '0 auto 6px',
                        borderRadius: '50%',
                        background: isActive ? 'linear-gradient(135deg, #f59e0b, #f26422)' : 'rgba(255,255,255,0.05)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontWeight: 'bold',
                        fontSize: '0.85rem',
                        boxShadow: isActive ? '0 0 10px rgba(245, 158, 11, 0.4)' : 'none'
                      }}>
                        {isActive ? <CheckCircle2 size={18} /> : (idx + 1)}
                      </div>
                      <span style={{ fontSize: '0.7rem', color: isActive ? '#fbbf24' : '#64748b' }}>{day}</span>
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
              padding: '16px',
              marginBottom: '18px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, marginBottom: '8px' }}>
                <span style={{ color: '#fff' }}>Total Scholar XP</span>
                <span style={{ color: '#38bdf8' }}>{stats.xpPoints} / 500 XP</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, (stats.xpPoints / 500) * 100)}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8, #818cf8)', borderRadius: '4px' }} />
              </div>
              <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
                {stats.xpPoints >= 500
                  ? '500 XP Milestone reached! Claim your 15 days of free Platinum access below.'
                  : `Earn ${500 - stats.xpPoints} more XP (${500 - stats.xpPoints} daily material accesses) to unlock 15 Days of FREE Platinum Access!`
                }
              </p>
            </div>

            {/* REWARDS REDEMPTION BOX */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(242, 100, 34, 0.15), rgba(168, 85, 247, 0.15))',
              border: '1px solid rgba(242, 100, 34, 0.3)',
              borderRadius: '16px',
              padding: '18px',
              textAlign: 'center'
            }}>
              <h4 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <Gift color="#f26422" size={18} /> Redeem 500 XP for 15-Day Free Platinum
              </h4>
              <p style={{ margin: '0 0 14px', fontSize: '0.8rem', color: '#cbd5e1' }}>
                Accumulate 500 XP through daily study to claim 15 days of Platinum subscription completely free!
              </p>

              {redeemError && (
                <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#f87171', padding: '8px 12px', borderRadius: '8px', fontSize: '0.75rem', marginBottom: '10px' }}>
                  {redeemError}
                </div>
              )}

              {redeemedCode ? (
                <div style={{ background: '#0f172a', border: '1px dashed #22c55e', padding: '14px', borderRadius: '12px' }}>
                  <div style={{ fontSize: '0.75rem', color: '#4ade80', fontWeight: 700 }}>15-DAY PLATINUM VOUCHER CODE:</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff', letterSpacing: '1.5px', margin: '6px 0', fontFamily: 'monospace' }}>{redeemedCode}</div>
                  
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
                        fontSize: '0.8rem'
                      }}
                    >
                      {copied ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Check size={13} aria-hidden="true" /> Copied!</span> : 'Copy Code'}
                    </button>
                    <button
                      onClick={() => {
                        setShowModal(false);
                        setShowFindMyPlan(true);
                      }}
                      style={{
                        background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                        color: '#fff',
                        border: 'none',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontSize: '0.8rem'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>Apply Code in FindMyPlan <KeyRound size={14} aria-hidden="true" /></span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={handleRedeem}
                  disabled={loading || stats.xpPoints < 500}
                  style={{
                    background: stats.xpPoints >= 500 ? 'linear-gradient(135deg, #f26422, #d55318)' : '#334155',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: '10px',
                    fontWeight: 800,
                    cursor: stats.xpPoints >= 500 ? 'pointer' : 'not-allowed',
                    fontSize: '0.85rem',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {loading ? 'Generating Code...' : stats.xpPoints < 500 ? `Need 500 XP to Unlock (${500 - stats.xpPoints} XP to go)` : 'Redeem 500 XP for 15-Day Platinum Access'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* POPUP FOR FIND MY PLAN */}
      {showFindMyPlan && (
        <FindMyPlanModal isOpen={showFindMyPlan} onClose={() => setShowFindMyPlan(false)} userPlanData={null} />
      )}
    </>
  );
}
