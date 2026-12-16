"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  toggleSecurityShield,
  triggerSelfHealAction,
  refreshSecuritySnapshotAction,
  triggerSystemAudit,
  toggleAdminTwoFactorMaster,
  beginGoogleAuthenticatorSetup,
  confirmGoogleAuthenticatorSetup,
  removeOwnAuthenticatorDevice,
  resetAdminTwoFactor,
  type AuthenticatorDeviceSummary,
} from '@/app/actions/security';
import type { SecurityCenterSnapshot, SecurityToggleKey } from '@/lib/self-heal';
import {
  Shield,
  ShieldCheck,
  Activity,
  Lock,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Zap,
  Server,
  FileSearch,
  Smartphone,
  KeyRound,
  Copy,
  Check,
  Trash2,
  Plus,
  X,
  Sparkles,
  Gauge,
  Ban,
} from 'lucide-react';
import EmojiIcon from '@/app/components/EmojiIcon';

interface AdminSummary {
  id: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
  deviceCount: number;
  updatedAt?: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export default function SecurityClient({
  initialEngineEnabled,
  initialTwoFactorMasterEnabled,
  initialSnapshot,
  currentAdmin,
  initialDevices,
  adminUsers: initialAdminUsers,
}: {
  initialEngineEnabled: boolean;
  initialTwoFactorMasterEnabled: boolean;
  initialSnapshot: SecurityCenterSnapshot;
  currentAdmin: { id: string; email: string; role: string; twoFactorEnabled: boolean };
  initialDevices: AuthenticatorDeviceSummary[];
  adminUsers: AdminSummary[];
}) {
  const router = useRouter();
  const [engineEnabled, setEngineEnabled] = useState(initialEngineEnabled);
  const [isToggling, setIsToggling] = useState(false);
  const [snapshot, setSnapshot] = useState<SecurityCenterSnapshot>(initialSnapshot);
  const [isHealing, setIsHealing] = useState(false);
  const [healLog, setHealLog] = useState<{ steps: string[]; actionsApplied: number; durationMs: number } | null>(null);
  const [togglingKey, setTogglingKey] = useState<SecurityToggleKey | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // 2FA & Multi-Device Google Authenticator state
  const [twoFactorMaster, setTwoFactorMaster] = useState(initialTwoFactorMasterEnabled);
  const [isToggling2FA, setIsToggling2FA] = useState(false);
  const [devices, setDevices] = useState<AuthenticatorDeviceSummary[]>(initialDevices);
  const [adminUsers, setAdminUsers] = useState<AdminSummary[]>(initialAdminUsers);

  // Setup Modal State
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [setupData, setSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
    setupPayload: string;
  } | null>(null);
  const [setupOtp, setSetupOtp] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Professional Confirmation Modal & Page Toast Banner
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const own2FABound = devices.length > 0;

  const syncOwnCountInTable = (updatedList: AuthenticatorDeviceSummary[]) => {
    setDevices(updatedList);
    setAdminUsers((prev) =>
      prev.map((u) =>
        u.id === currentAdmin.id
          ? {
              ...u,
              twoFactorEnabled: updatedList.length > 0,
              deviceCount: updatedList.length,
              updatedAt: new Date().toISOString(),
            }
          : u
      )
    );
  };

  const handleToggleMalware = async () => {
    setIsToggling(true);
    try {
      await handleToggleShield('SECURITY_MALWARE_SCANNER_ENABLED', !engineEnabled, 'Malware Upload Engine');
    } finally {
      setIsToggling(false);
    }
  };

  const handleToggle2FAMaster = async () => {
    setIsToggling2FA(true);
    setNotice(null);
    try {
      const next = !twoFactorMaster;
      const result: any = await toggleAdminTwoFactorMaster(next);
      if (result?.success) {
        setTwoFactorMaster(result.enabled);
        setNotice({
          type: 'success',
          text: result.enabled
            ? own2FABound
              ? 'Admin Orchestration Two-Factor Authentication is now ENFORCING on /admin/login.'
              : '2FA Switch turned ON. Add at least one Google Authenticator device on the right.'
            : 'Admin Orchestration Two-Factor Authentication switched OFF.',
        });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: result?.error || 'Failed to update 2FA master switch.' });
      }
    } catch {
      setNotice({ type: 'error', text: 'Could not update 2FA switch. Please refresh and retry.' });
    } finally {
      setIsToggling2FA(false);
    }
  };

  const openAddDeviceModal = async () => {
    setSetupModalOpen(true);
    setModalError(null);
    setSetupOtp('');
    setSetupData(null);
    setDeviceLabel(`Authenticator #${devices.length + 1}`);
    setSetupBusy(true);
    try {
      const res: any = await beginGoogleAuthenticatorSetup(`Device ${devices.length + 1}`);
      if (res?.success) {
        setSetupData({
          qrDataUrl: res.qrDataUrl,
          manualSecret: res.manualSecret,
          setupPayload: res.setupPayload,
        });
      } else {
        setModalError(res?.error || 'Could not generate QR code.');
      }
    } catch {
      setModalError('Failed to start setup. Please refresh and retry.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleRegenerateQrWithLabel = async () => {
    setSetupBusy(true);
    setModalError(null);
    try {
      const res: any = await beginGoogleAuthenticatorSetup(deviceLabel);
      if (res?.success) {
        setSetupData({
          qrDataUrl: res.qrDataUrl,
          manualSecret: res.manualSecret,
          setupPayload: res.setupPayload,
        });
      } else {
        setModalError(res?.error || 'Failed to refresh QR code.');
      }
    } finally {
      setSetupBusy(false);
    }
  };

  const handleConfirmGoogleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupData) return;
    setSetupBusy(true);
    setModalError(null);
    try {
      const res: any = await confirmGoogleAuthenticatorSetup(
        setupData.setupPayload,
        setupOtp,
        deviceLabel
      );
      if (res?.success) {
        syncOwnCountInTable(res.devices || []);
        setSetupModalOpen(false);
        setSetupData(null);
        setSetupOtp('');
        setNotice({
          type: 'success',
          text: `Google Authenticator device "${res.addedLabel}" added and verified instantly.`,
        });
        router.refresh();
      } else {
        setModalError(res?.error || 'Invalid 6-digit verification code.');
      }
    } catch {
      setModalError('Verification failed. Please retry.');
    } finally {
      setSetupBusy(false);
    }
  };

  const requestRemoveDevice = (dev: AuthenticatorDeviceSummary) => {
    setConfirmDialog({
      title: 'Disconnect Authenticator Device',
      description: `Remove "${dev.label}" from ${currentAdmin.email}? Codes from this device will stop working immediately.`,
      confirmLabel: 'Disconnect Device',
      onConfirm: async () => {
        const res: any = await removeOwnAuthenticatorDevice(dev.id);
        if (res?.success) {
          syncOwnCountInTable(res.devices || []);
          setNotice({ type: 'success', text: `Disconnected "${dev.label}" immediately.` });
          router.refresh();
        } else {
          setNotice({ type: 'error', text: res?.error || 'Failed to disconnect device.' });
        }
      },
    });
  };

  const requestResetAdmin2FA = (target: AdminSummary) => {
    setConfirmDialog({
      title: 'Reset Admin 2FA Devices',
      description: `Unlink all ${target.deviceCount} Google Authenticator device(s) for ${target.email}? Their active sessions will also be revoked.`,
      confirmLabel: 'Reset All Devices',
      onConfirm: async () => {
        const res: any = await resetAdminTwoFactor(target.id);
        if (res?.success) {
          setAdminUsers((prev) =>
            prev.map((u) =>
              u.id === target.id
                ? { ...u, twoFactorEnabled: false, deviceCount: 0, updatedAt: new Date().toISOString() }
                : u
            )
          );
          if (target.id === currentAdmin.id) setDevices([]);
          setNotice({ type: 'success', text: `Reset all Google Authenticator devices for ${target.email}.` });
          router.refresh();
        } else {
          setNotice({ type: 'error', text: res?.error || 'Reset failed.' });
        }
      },
    });
  };

  const executeConfirmDialog = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirmDialog(null);
    }
  };

  const copySecretKey = () => {
    if (!setupData?.manualSecret) return;
    navigator.clipboard?.writeText(setupData.manualSecret.replace(/\s+/g, ''));
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const handleAudit = async () => {
    setIsAuditing(true);
    setAuditMessage(null);
    try {
      const result = await triggerSystemAudit();
      setAuditMessage(result.message);
    } catch {
      setAuditMessage('Audit failed to complete due to server error.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleToggleShield = async (key: SecurityToggleKey, nextVal: boolean, label: string) => {
    setTogglingKey(key);
    setNotice(null);
    try {
      const res: any = await toggleSecurityShield(key, nextVal);
      if (res?.success) {
        if (key === 'SECURITY_MALWARE_SCANNER_ENABLED') {
          setEngineEnabled(nextVal);
        }
        const snapRes: any = await refreshSecuritySnapshotAction();
        if (snapRes?.success && snapRes.snapshot) {
          setSnapshot(snapRes.snapshot);
        }
        setNotice({
          type: 'success',
          text: `${label} turned ${nextVal ? 'ON (Protected)' : 'OFF'}.`,
        });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || `Could not update ${label}.` });
      }
    } catch {
      setNotice({ type: 'error', text: `Failed to toggle ${label}. Please refresh and retry.` });
    } finally {
      setTogglingKey(null);
    }
  };

  const handleRunSelfHeal = async () => {
    setIsHealing(true);
    setNotice(null);
    try {
      const res: any = await triggerSelfHealAction();
      if (res?.success && res.report) {
        setSnapshot(res.report.snapshot);
        setEngineEnabled(res.report.snapshot.toggles.malwareScanner);
        setHealLog({
          steps: res.report.steps,
          actionsApplied: res.report.actionsApplied,
          durationMs: res.report.durationMs,
        });
        setNotice({
          type: 'success',
          text: `Antivirus & Self-Heal finished in ${res.report.durationMs}ms — ${res.report.actionsApplied} optimization/repair action(s) applied.`,
        });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Self-Heal failed to run.' });
      }
    } catch {
      setNotice({ type: 'error', text: 'Self-Heal encountered a server error.' });
    } finally {
      setIsHealing(false);
    }
  };

  const handleRefreshSnapshot = async () => {
    const snapRes: any = await refreshSecuritySnapshotAction();
    if (snapRes?.success && snapRes.snapshot) {
      setSnapshot(snapRes.snapshot);
      setEngineEnabled(snapRes.snapshot.toggles.malwareScanner);
    }
  };

  return (
    <div className="security-dashboard-container">
      <div className="security-header" style={{ marginBottom: '22px' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '2rem', color: '#fff', margin: 0 }}>
          <Shield size={32} color="#4ade80" /> Security &amp; Compliance Center
        </h1>
        <p style={{ color: '#888', marginTop: '6px' }}>
          Antivirus File Shield, Edge WAF, Autonomous Self-Heal &amp; Speed Auto-Balance, Spam Blocker &amp; Multi-Device 2FA
        </p>
      </div>

      {/* SITE-PROFESSIONAL GLOBAL NOTICE BANNER */}
      {notice && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '14px 18px',
            borderRadius: '12px',
            marginBottom: '22px',
            fontSize: '0.88rem',
            fontWeight: 700,
            background: notice.type === 'success' ? 'rgba(74, 222, 128, 0.12)' : 'rgba(255, 77, 79, 0.12)',
            border: notice.type === 'success' ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid rgba(255, 77, 79, 0.35)',
            color: notice.type === 'success' ? '#4ade80' : '#ff6b6b',
          }}
        >
          <span>
            <EmojiIcon char={notice.type === 'success' ? '✅' : '⚠️'} />
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex' }}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ANTIVIRUS, SELF-HEAL & AUTO-BALANCE COMMAND CONSOLE */}
      <div
        className="security-card"
        style={{
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(56, 189, 248, 0.07) 100%)',
          border: '1px solid rgba(74, 222, 128, 0.28)',
          padding: '26px',
          borderRadius: '18px',
          marginBottom: '28px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.38rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldCheck size={24} color="#4ade80" /> Antivirus &amp; Self-Heal Auto-Balance Engine
            </h2>
            <p style={{ margin: '5px 0 0 0', fontSize: '0.86rem', color: '#94a3b8' }}>
              Real-time upload malware scanner, SQLi/XSS WAF shield, spam quarantine, DB lockout cleanup &amp; ISR speed optimizer.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span
              style={{
                padding: '6px 14px',
                borderRadius: '999px',
                fontSize: '0.78rem',
                fontWeight: 800,
                background:
                  snapshot.scores.statusLabel === 'OPTIMAL'
                    ? 'rgba(74, 222, 128, 0.16)'
                    : snapshot.scores.statusLabel === 'GOOD'
                      ? 'rgba(56, 189, 248, 0.16)'
                      : 'rgba(251, 191, 36, 0.16)',
                color:
                  snapshot.scores.statusLabel === 'OPTIMAL'
                    ? '#4ade80'
                    : snapshot.scores.statusLabel === 'GOOD'
                      ? '#38bdf8'
                      : '#fbbf24',
                border: '1px solid rgba(255,255,255,0.12)',
              }}
            >
              SCORE: {snapshot.scores.overall}% • {snapshot.scores.statusLabel}
            </span>

            <button
              type="button"
              onClick={handleRefreshSnapshot}
              title="Refresh live health metrics"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 12px',
                borderRadius: '8px',
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#cbd5e1',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} /> Refresh
            </button>

            <button
              type="button"
              onClick={handleRunSelfHeal}
              disabled={isHealing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '10px',
                border: 'none',
                background: isHealing
                  ? '#334155'
                  : 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                color: isHealing ? '#cbd5e1' : '#052e16',
                fontWeight: 900,
                fontSize: '0.86rem',
                cursor: isHealing ? 'wait' : 'pointer',
                boxShadow: '0 6px 20px rgba(34, 197, 94, 0.35)',
              }}
            >
              <Sparkles size={16} />
              {isHealing ? 'Running Self-Heal...' : 'Run Antivirus Scan & Self-Heal'}
            </button>
          </div>
        </div>

        {/* 3 Real Computed Auto-Balance Pillar Bars */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '20px' }}>
          {[
            {
              title: 'Security & Anti-Hack',
              score: snapshot.scores.security,
              color: '#4ade80',
              detail: `Malware + WAF active • ${snapshot.metrics.twoFactorCoveragePct}% 2FA`,
              icon: Lock,
            },
            {
              title: 'Speed & Optimization',
              score: snapshot.scores.speed,
              color: '#38bdf8',
              detail: `DB ${snapshot.metrics.dbLatencyMs}ms • ${snapshot.metrics.expiredRateLimitKeys} expired lockouts`,
              icon: Gauge,
            },
            {
              title: 'Spam & Abuse Defense',
              score: snapshot.scores.spamDefense,
              color: '#f59e0b',
              detail: `${snapshot.metrics.flaggedSpamRecords} flagged item(s) • ${snapshot.metrics.spamBlocked7d} blocked (7d)`,
              icon: Ban,
            },
          ].map((pillar) => {
            const IconComp = pillar.icon;
            return (
              <div
                key={pillar.title}
                style={{
                  background: 'rgba(2, 6, 15, 0.55)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '12px',
                  padding: '16px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.86rem', fontWeight: 800, color: '#fff' }}>
                    <IconComp size={15} color={pillar.color} /> {pillar.title}
                  </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 900, color: pillar.color }}>{pillar.score}%</span>
                </div>
                <div style={{ width: '100%', height: '7px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: '8px' }}>
                  <div
                    style={{
                      width: `${pillar.score}%`,
                      height: '100%',
                      borderRadius: '999px',
                      background: pillar.color,
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{pillar.detail}</div>
              </div>
            );
          })}
        </div>

        {/* 4 Autonomous Protection Toggles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px', marginBottom: '18px' }}>
          {(
            [
              {
                key: 'SECURITY_MALWARE_SCANNER_ENABLED',
                label: 'Antivirus Upload Scanner',
                desc: 'Magic-byte + script/EXE payload scan',
                active: snapshot.toggles.malwareScanner,
              },
              {
                key: 'SECURITY_WAF_SHIELD_ENABLED',
                label: 'WAF & Anti-Hack Shield',
                desc: 'SQLi, XSS, path traversal & bot block',
                active: snapshot.toggles.wafShield,
              },
              {
                key: 'SECURITY_SPAM_GUARD_ENABLED',
                label: 'Spam & Abuse Filter',
                desc: 'Disposable mail, rate limit & spam block',
                active: snapshot.toggles.spamGuard,
              },
              {
                key: 'SECURITY_AUTO_OPTIMIZE_ENABLED',
                label: 'Speed & Cache Auto-Balance',
                desc: 'ISR cache health, SEO & DB cleanup',
                active: snapshot.toggles.autoOptimize,
              },
            ] as { key: SecurityToggleKey; label: string; desc: string; active: boolean }[]
          ).map((item) => {
            const busy = togglingKey === item.key;
            return (
              <div
                key={item.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'rgba(0,0,0,0.35)',
                  border: item.active ? '1px solid rgba(74, 222, 128, 0.25)' : '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff' }}>{item.label}</div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>{item.desc}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleShield(item.key, !item.active, item.label)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '999px',
                    border: 'none',
                    fontSize: '0.72rem',
                    fontWeight: 900,
                    cursor: busy ? 'wait' : 'pointer',
                    background: item.active ? 'rgba(74, 222, 128, 0.2)' : 'rgba(248, 113, 113, 0.2)',
                    color: item.active ? '#4ade80' : '#f87171',
                    flexShrink: 0,
                  }}
                >
                  {busy ? '...' : item.active ? 'ON' : 'OFF'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Live Telemetry Counters */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
          {[
            { label: 'Threats Blocked (7d)', value: snapshot.metrics.threatsBlocked7d, color: '#4ade80' },
            { label: 'Spam Blocked (7d)', value: snapshot.metrics.spamBlocked7d, color: '#f59e0b' },
            { label: 'Self-Heal Runs (7d)', value: snapshot.metrics.selfHealRuns7d, color: '#38bdf8' },
            { label: 'Active Lockout Keys', value: snapshot.metrics.activeRateLimitKeys, color: '#cbd5e1' },
            { label: 'Catalog Missing SEO', value: snapshot.metrics.coursesMissingSeo, color: snapshot.metrics.coursesMissingSeo === 0 ? '#4ade80' : '#fbbf24' },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.06)',
                borderRadius: '10px',
                padding: '10px 12px',
              }}
            >
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>{stat.label}</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 900, color: stat.color, marginTop: '2px' }}>{stat.value}</div>
            </div>
          ))}
        </div>

        {healLog && (
          <div
            style={{
              marginTop: '16px',
              background: '#020611',
              border: '1px solid rgba(74, 222, 128, 0.28)',
              borderRadius: '10px',
              padding: '14px 16px',
              fontFamily: 'monospace',
              fontSize: '0.8rem',
              color: '#4ade80',
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: '6px', color: '#fff' }}>
              <EmojiIcon char="⚡" /> Self-Heal Diagnostic Report ({healLog.durationMs}ms • {healLog.actionsApplied} repair/optimization action(s)):
            </div>
            {healLog.steps.map((s, idx) => (
              <div key={idx} style={{ lineHeight: 1.6 }}>
                <EmojiIcon char="✓" /> {s}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ADMIN ORCHESTRATION MULTI-DEVICE TWO-FACTOR AUTHENTICATOR PANEL */}
      <div
        className="security-card"
        style={{
          background: 'linear-gradient(135deg, rgba(242,100,34,0.06) 0%, rgba(15,22,36,0.85) 100%)',
          border: '1px solid rgba(242,100,34,0.28)',
          padding: '26px',
          borderRadius: '16px',
          marginBottom: '28px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            marginBottom: '20px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Smartphone size={22} color="#f26422" /> Admin Orchestration — Two-Factor Authenticator
            </h2>
            <p style={{ margin: '5px 0 0 0', fontSize: '0.86rem', color: '#94a3b8' }}>
              Toggle 2FA enforcement globally and register multiple Google Authenticator devices for redundancy.
            </p>
          </div>
          <span
            style={{
              padding: '6px 14px',
              borderRadius: '999px',
              fontSize: '0.78rem',
              fontWeight: 800,
              background: twoFactorMaster ? 'rgba(74, 222, 128, 0.14)' : 'rgba(251, 191, 36, 0.14)',
              color: twoFactorMaster ? '#4ade80' : '#fbbf24',
              border: twoFactorMaster ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid rgba(251, 191, 36, 0.35)',
            }}
          >
            {twoFactorMaster ? '2FA SWITCH: ON' : '2FA SWITCH: OFF'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
          {/* LEFT: MASTER ON / OFF SWITCH */}
          <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div style={{ color: '#fff', fontWeight: 800, fontSize: '1rem' }}>Master 2FA Enforcement Switch</div>
                <div style={{ color: '#888', fontSize: '0.8rem', marginTop: '3px' }}>
                  Applies to Admin Orchestration (<code>/admin/login</code>)
                </div>
              </div>

              <label className="switch" style={{ position: 'relative', display: 'inline-block', width: '54px', height: '28px', flexShrink: 0 }}>
                <input
                  type="checkbox"
                  checked={twoFactorMaster}
                  onChange={handleToggle2FAMaster}
                  disabled={isToggling2FA}
                  aria-label="Toggle Admin Orchestration 2FA"
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span
                  style={{
                    position: 'absolute',
                    cursor: isToggling2FA ? 'wait' : 'pointer',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: twoFactorMaster ? '#4ade80' : '#475569',
                    transition: '.3s',
                    borderRadius: '28px',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      height: '20px',
                      width: '20px',
                      left: '4px',
                      bottom: '4px',
                      backgroundColor: 'white',
                      transition: '.3s',
                      borderRadius: '50%',
                      transform: twoFactorMaster ? 'translateX(26px)' : 'translateX(0)',
                    }}
                  />
                </span>
              </label>
            </div>

            <div style={{ fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.6 }}>
              {twoFactorMaster ? (
                <>
                  <strong style={{ color: '#4ade80' }}>ON:</strong> Signing into <code>/admin/login</code> accepts a 6-digit TOTP code from <strong>any</strong> of an admin&apos;s connected Google Authenticator devices.
                </>
              ) : (
                <>
                  <strong style={{ color: '#fbbf24' }}>OFF:</strong> Admin Orchestration signs in with Email + Password / Master Key only. Turn ON after connecting at least one device.
                </>
              )}
            </div>
          </div>

          {/* RIGHT: CONNECTED GOOGLE AUTHENTICATOR DEVICES LIST */}
          <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ color: '#fff', fontWeight: 800, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <KeyRound size={16} color="#ffd700" /> Connected Google Authenticators ({devices.length})
                </div>
                <div style={{ fontSize: '0.78rem', color: own2FABound ? '#4ade80' : '#fbbf24', fontWeight: 700, marginTop: '3px' }}>
                  {own2FABound ? `${currentAdmin.email} — Multi-device 2FA ready` : `${currentAdmin.email} — No devices linked yet`}
                </div>
              </div>

              <button
                type="button"
                onClick={openAddDeviceModal}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                <Plus size={15} /> Add Device
              </button>
            </div>

            {devices.length === 0 ? (
              <div style={{ padding: '16px', borderRadius: '8px', background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.1)', color: '#94a3b8', fontSize: '0.82rem', textAlign: 'center' }}>
                Click <strong>+ Add Device</strong> to bind your primary phone, team phone, or backup authenticator app.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '210px', overflowY: 'auto' }}>
                {devices.map((dev) => (
                  <div
                    key={dev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(15,23,42,0.75)',
                      border: '1px solid rgba(255,255,255,0.07)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#fff' }}>
                        <EmojiIcon char="📱" /> {dev.label}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                        Added {new Date(dev.createdAt).toLocaleDateString()}
                        {dev.lastUsedAt ? ` • Last verified ${new Date(dev.lastUsedAt).toLocaleDateString()}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => requestRemoveDevice(dev)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: 'rgba(255,77,79,0.1)',
                        border: '1px solid rgba(255,77,79,0.28)',
                        color: '#ff6b6b',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* INFRASTRUCTURE SECURITY CARDS */}
      <div className="security-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', marginBottom: '40px' }}>
        <div className="security-card" style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', padding: '20px', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', margin: 0 }}><Activity size={20} color="#60a5fa" /> System Health Status</h3>
            <span style={{ background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', padding: '4px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold' }}>SECURE</span>
          </div>
          <p style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '20px' }}>Continuous vulnerability scanning is active. Node modules and dependencies are monitored.</p>

          <div style={{ background: '#000', padding: '15px', borderRadius: '8px', border: '1px solid #333', fontFamily: 'monospace', fontSize: '0.85rem', color: '#4ade80', marginBottom: '20px' }}>
            {isAuditing ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <RefreshCw size={14} className="spin" /> Running full system audit...
              </div>
            ) : auditMessage ? (
              <div>{auditMessage}</div>
            ) : (
              <div>Last scan: Ready<br />Click below to verify secrets, webhooks & 2FA coverage</div>
            )}
          </div>

          <button
            onClick={handleAudit}
            disabled={isAuditing}
            style={{ width: '100%', padding: '10px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: isAuditing ? 'not-allowed' : 'pointer', fontWeight: 'bold', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
          >
            {isAuditing ? 'Auditing...' : 'Run Dependency Audit'} <Zap size={16} />
          </button>
        </div>

        {/* Malware Upload Engine */}
        <div className="security-card" style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', padding: '20px', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', margin: 0 }}><FileSearch size={20} color="#f43f5e" /> Malware Upload Engine</h3>
            {engineEnabled ? (
              <span style={{ background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', padding: '4px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold' }}>ACTIVE</span>
            ) : (
              <span style={{ background: 'rgba(244, 63, 94, 0.1)', color: '#f43f5e', padding: '4px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold' }}>OFFLINE</span>
            )}
          </div>
          <p style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '20px' }}>Scans user-uploaded files (PDFs, Images, Videos) for malicious signatures before persisting to cloud storage.</p>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(0,0,0,0.3)', padding: '15px', borderRadius: '8px', border: '1px solid #333', marginBottom: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem' }}>Engine Status</span>
              <span style={{ color: '#888', fontSize: '0.8rem' }}>Toggle real-time scanning</span>
            </div>

            <label className="switch" style={{ position: 'relative', display: 'inline-block', width: '50px', height: '24px' }}>
              <input
                type="checkbox"
                checked={engineEnabled}
                onChange={handleToggleMalware}
                disabled={isToggling}
                style={{ opacity: 0, width: 0, height: 0 }}
              />
              <span
                className={`slider round ${engineEnabled ? 'checked' : ''}`}
                style={{
                  position: 'absolute',
                  cursor: isToggling ? 'wait' : 'pointer',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: engineEnabled ? '#4ade80' : '#475569',
                  transition: '.4s',
                  borderRadius: '24px',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    height: '18px',
                    width: '18px',
                    left: '3px',
                    bottom: '3px',
                    backgroundColor: 'white',
                    transition: '.4s',
                    borderRadius: '50%',
                    transform: engineEnabled ? 'translateX(26px)' : 'translateX(0)',
                  }}
                />
              </span>
            </label>
          </div>

          <div style={{ color: '#aaa', fontSize: '0.85rem', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
            <AlertTriangle size={16} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>Disabling the malware engine may expose the platform to zero-day file injection attacks. Leave enabled unless debugging.</span>
          </div>
        </div>

        {/* WAF Status */}
        <div className="security-card" style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', padding: '20px', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', margin: 0 }}><Server size={20} color="#a855f7" /> Web App Firewall</h3>
            <span style={{ background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', padding: '4px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold' }}>ENFORCING</span>
          </div>
          <p style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '20px' }}>Edge protection & DB rate-limiting shield Admin Orchestration and payment endpoints.</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px' }}>
              <span style={{ color: '#888', fontSize: '0.85rem' }}>Admin Auth Brute-Force Lock</span>
              <span style={{ color: '#4ade80', fontWeight: 'bold' }}>ACTIVE</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px' }}>
              <span style={{ color: '#888', fontSize: '0.85rem' }}>TOTP 2FA Standard</span>
              <span style={{ color: '#fff', fontWeight: 'bold' }}>Multi-Device RFC 6238</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px' }}>
              <span style={{ color: '#888', fontSize: '0.85rem' }}>Session Revocation</span>
              <span style={{ color: '#4ade80', fontWeight: 'bold' }}>VERSIONED</span>
            </div>
          </div>
        </div>
      </div>

      {/* PRIVILEGED ACCESS MONITOR TABLE */}
      <h2 style={{ fontSize: '1.5rem', color: '#fff', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Lock size={24} color="#f59e0b" /> Privileged Access Monitor
      </h2>
      <div style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.4)', borderBottom: '1px solid #333' }}>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Admin Email</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Role Level</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Google Authenticator Devices</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Last Profile Update</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {adminUsers.map((u, i) => (
              <tr key={u.id} style={{ borderBottom: i === adminUsers.length - 1 ? 'none' : '1px solid #333' }}>
                <td style={{ padding: '15px', color: '#fff', fontWeight: 'bold' }}>{u.email}</td>
                <td style={{ padding: '15px' }}>
                  <span
                    style={{
                      background: u.role === 'SUPER_ADMIN' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                      color: u.role === 'SUPER_ADMIN' ? '#f59e0b' : '#3b82f6',
                      padding: '4px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                    }}
                  >
                    {u.role}
                  </span>
                </td>
                <td style={{ padding: '15px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {u.twoFactorEnabled && u.deviceCount > 0 ? (
                      <span style={{ color: '#4ade80', fontWeight: 700, fontSize: '0.82rem' }}>
                        <EmojiIcon char="✅" /> {u.deviceCount} {u.deviceCount === 1 ? 'Device' : 'Devices'}
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.82rem' }}>— None Linked</span>
                    )}
                    {currentAdmin.role === 'SUPER_ADMIN' && u.twoFactorEnabled && (
                      <button
                        type="button"
                        onClick={() => requestResetAdmin2FA(u)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          background: 'rgba(255,77,79,0.1)',
                          border: '1px solid rgba(255,77,79,0.3)',
                          color: '#ff6b6b',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={12} /> Reset All
                      </button>
                    )}
                  </div>
                </td>
                <td style={{ padding: '15px', color: '#aaa', fontSize: '0.9rem' }}>
                  {u.updatedAt ? new Date(u.updatedAt).toLocaleString() : '—'}
                </td>
                <td style={{ padding: '15px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#4ade80', fontSize: '0.85rem' }}>
                    <CheckCircle size={14} /> Verified
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* LIVE SECURITY & SELF-HEAL TELEMETRY LOG */}
      <h2 style={{ fontSize: '1.4rem', color: '#fff', marginTop: '34px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Activity size={22} color="#38bdf8" /> Recent Security, Spam &amp; Self-Heal Log
      </h2>
      <div style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.4)', borderBottom: '1px solid #333' }}>
              <th style={{ padding: '12px 15px', color: '#888', fontWeight: 'normal', fontSize: '0.8rem' }}>Event</th>
              <th style={{ padding: '12px 15px', color: '#888', fontWeight: 'normal', fontSize: '0.8rem' }}>Summary</th>
              <th style={{ padding: '12px 15px', color: '#888', fontWeight: 'normal', fontSize: '0.8rem' }}>Time (IST)</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.recentEvents.length === 0 ? (
              <tr>
                <td colSpan={3} style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
                  No threat blocks or self-heal runs logged yet. Click &ldquo;Run Antivirus Scan &amp; Self-Heal&rdquo; above to record your first diagnostic snapshot.
                </td>
              </tr>
            ) : (
              snapshot.recentEvents.map((ev, idx) => (
                <tr key={ev.id} style={{ borderBottom: idx === snapshot.recentEvents.length - 1 ? 'none' : '1px solid #2a2a2a' }}>
                  <td style={{ padding: '12px 15px', whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: ev.eventType.includes('THREAT')
                          ? 'rgba(248, 113, 113, 0.14)'
                          : ev.eventType.includes('SPAM')
                            ? 'rgba(251, 191, 36, 0.14)'
                            : 'rgba(74, 222, 128, 0.14)',
                        color: ev.eventType.includes('THREAT')
                          ? '#f87171'
                          : ev.eventType.includes('SPAM')
                            ? '#fbbf24'
                            : '#4ade80',
                      }}
                    >
                      {ev.eventType}
                    </span>
                  </td>
                  <td style={{ padding: '12px 15px', color: '#e2e8f0', fontSize: '0.84rem' }}>{ev.summary}</td>
                  <td style={{ padding: '12px 15px', color: '#94a3b8', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                    {new Date(ev.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* SITE-PROFESSIONAL MODAL: ADD GOOGLE AUTHENTICATOR DEVICE */}
      {setupModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 15, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => !setupBusy && setSetupModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '520px',
              background: '#0d1322',
              border: '1px solid rgba(242,100,34,0.35)',
              borderRadius: '18px',
              padding: '28px',
              boxShadow: '0 24px 70px rgba(0,0,0,0.65)',
              color: '#fff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(242,100,34,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Smartphone size={20} color="#f26422" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>Add Google Authenticator Device</h3>
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Account: {currentAdmin.email}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={setupBusy}
                onClick={() => setSetupModalOpen(false)}
                style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#cbd5e1', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            {modalError && (
              <div style={{ background: 'rgba(255,77,79,0.12)', border: '1px solid rgba(255,77,79,0.35)', color: '#ff6b6b', padding: '10px 12px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '16px' }}>
                <EmojiIcon char="⚠" /> {modalError}
              </div>
            )}

            <form onSubmit={handleConfirmGoogleAuth} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', fontWeight: 800, marginBottom: '6px', textTransform: 'uppercase' }}>
                  Device Nickname
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    required
                    value={deviceLabel}
                    onChange={(e) => setDeviceLabel(e.target.value)}
                    placeholder="e.g. Primary iPhone, Backup Android"
                    style={{
                      flex: 1,
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: '#05080f',
                      border: '1px solid rgba(255,255,255,0.14)',
                      color: '#fff',
                      fontSize: '0.9rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleRegenerateQrWithLabel}
                    disabled={setupBusy}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(255,255,255,0.07)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      color: '#cbd5e1',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                    title="Update label embedded in QR"
                  >
                    Refresh QR
                  </button>
                </div>
              </div>

              {setupData ? (
                <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap', background: 'rgba(0,0,0,0.3)', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <img
                    src={setupData.qrDataUrl}
                    alt="Scan with Google Authenticator"
                    style={{ width: '150px', height: '150px', borderRadius: '10px', background: '#fff', padding: '6px', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: '210px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                      Scan this QR code in <strong>Google Authenticator</strong> or enter the setup key manually:
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#05080f', padding: '8px 10px', borderRadius: '6px', border: '1px solid #334155' }}>
                      <code style={{ fontSize: '0.74rem', color: '#ffd700', letterSpacing: '1px', flex: 1, wordBreak: 'break-all' }}>
                        {setupData.manualSecret}
                      </code>
                      <button
                        type="button"
                        onClick={copySecretKey}
                        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      >
                        {copiedSecret ? <Check size={14} color="#4ade80" /> : <Copy size={14} />}
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      autoFocus
                      required
                      value={setupOtp}
                      onChange={(e) => setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      style={{
                        width: '100%',
                        padding: '11px',
                        borderRadius: '8px',
                        background: '#05080f',
                        border: '1px solid rgba(242,100,34,0.45)',
                        color: '#ffd700',
                        fontSize: '1.15rem',
                        fontWeight: 900,
                        letterSpacing: '5px',
                        textAlign: 'center',
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div style={{ padding: '28px', textAlign: 'center', color: '#94a3b8' }}>Generating encrypted QR secret...</div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  disabled={setupBusy}
                  onClick={() => setSetupModalOpen(false)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#cbd5e1',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={setupBusy || !setupData || setupOtp.length !== 6}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                    color: '#052e16',
                    fontWeight: 900,
                    cursor: setupBusy || !setupData || setupOtp.length !== 6 ? 'not-allowed' : 'pointer',
                  }}
                >
                  {setupBusy ? 'Verifying...' : 'Verify & Add Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SITE-PROFESSIONAL CONFIRMATION POP-UP MODAL */}
      {confirmDialog && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 15, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => !confirmBusy && setConfirmDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              background: '#0d1322',
              border: '1px solid rgba(255,77,79,0.35)',
              borderRadius: '16px',
              padding: '26px',
              boxShadow: '0 24px 70px rgba(0,0,0,0.65)',
              color: '#fff',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(255,77,79,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <AlertTriangle size={20} color="#ff6b6b" />
              </div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>{confirmDialog.title}</h3>
            </div>
            <p style={{ margin: '0 0 22px 0', fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.55 }}>
              {confirmDialog.description}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                style={{
                  padding: '9px 16px',
                  borderRadius: '8px',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: '#cbd5e1',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirmDialog}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: confirmBusy ? 'wait' : 'pointer',
                }}
              >
                {confirmBusy ? 'Processing...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .spin {
          animation: spin 2s linear infinite;
        }
        @keyframes spin { 100% { transform: rotate(360deg); } }
      `,
        }}
      />
    </div>
  );
}
