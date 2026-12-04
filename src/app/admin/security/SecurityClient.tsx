"use client";

import { useState } from 'react';
import {
  toggleMalwareEngine,
  triggerSystemAudit,
  toggleAdminTwoFactorMaster,
  beginGoogleAuthenticatorSetup,
  confirmGoogleAuthenticatorSetup,
  disableOwnTwoFactor,
  resetAdminTwoFactor,
} from '@/app/actions/security';
import {
  Shield,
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
} from 'lucide-react';

interface AdminSummary {
  id: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
  updatedAt?: any;
}

export default function SecurityClient({
  initialEngineEnabled,
  initialTwoFactorMasterEnabled,
  currentAdmin,
  adminUsers: initialAdminUsers,
}: {
  initialEngineEnabled: boolean;
  initialTwoFactorMasterEnabled: boolean;
  currentAdmin: { id: string; email: string; role: string; twoFactorEnabled: boolean };
  adminUsers: AdminSummary[];
}) {
  const [engineEnabled, setEngineEnabled] = useState(initialEngineEnabled);
  const [isToggling, setIsToggling] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // 2FA & Google Authenticator state
  const [twoFactorMaster, setTwoFactorMaster] = useState(initialTwoFactorMasterEnabled);
  const [isToggling2FA, setIsToggling2FA] = useState(false);
  const [own2FABound, setOwn2FABound] = useState(currentAdmin.twoFactorEnabled);
  const [adminUsers, setAdminUsers] = useState<AdminSummary[]>(initialAdminUsers);

  const [setupData, setSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
    setupPayload: string;
  } | null>(null);
  const [setupOtp, setSetupOtp] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [twoFactorNotice, setTwoFactorNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleToggle = async () => {
    setIsToggling(true);
    try {
      const result = await toggleMalwareEngine(!engineEnabled);
      if (result.success) {
        setEngineEnabled(result.enabled);
      }
    } catch (e) {
      console.error(e);
      alert('Failed to toggle malware engine');
    }
    setIsToggling(false);
  };

  const handleToggle2FAMaster = async () => {
    setIsToggling2FA(true);
    setTwoFactorNotice(null);
    try {
      const next = !twoFactorMaster;
      const result = await toggleAdminTwoFactorMaster(next);
      if (result.success) {
        setTwoFactorMaster(result.enabled);
        setTwoFactorNotice({
          type: 'success',
          text: result.enabled
            ? own2FABound
              ? 'Admin Orchestration Two-Factor Authentication is now ENFORCING on /admin/login.'
              : 'Admin Orchestration 2FA Switch turned ON. Add Google Authenticator on the right so your next login verifies with TOTP.'
            : 'Admin Orchestration Two-Factor Authentication switched OFF.',
        });
      }
    } catch (e: any) {
      setTwoFactorNotice({ type: 'error', text: e?.message || 'Failed to update 2FA switch.' });
    }
    setIsToggling2FA(false);
  };

  const handleStartGoogleAuth = async () => {
    setSetupBusy(true);
    setTwoFactorNotice(null);
    setSetupOtp('');
    try {
      const res: any = await beginGoogleAuthenticatorSetup();
      if (res.success) {
        setSetupData({
          qrDataUrl: res.qrDataUrl,
          manualSecret: res.manualSecret,
          setupPayload: res.setupPayload,
        });
      } else {
        setTwoFactorNotice({ type: 'error', text: res.error || 'Could not start Google Authenticator setup.' });
      }
    } catch (e: any) {
      setTwoFactorNotice({ type: 'error', text: e?.message || 'Setup failed.' });
    }
    setSetupBusy(false);
  };

  const handleConfirmGoogleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupData) return;
    setSetupBusy(true);
    setTwoFactorNotice(null);
    try {
      const res: any = await confirmGoogleAuthenticatorSetup(setupData.setupPayload, setupOtp);
      if (res.success) {
        setOwn2FABound(true);
        setAdminUsers((prev) =>
          prev.map((u) => (u.id === currentAdmin.id ? { ...u, twoFactorEnabled: true } : u))
        );
        setSetupData(null);
        setSetupOtp('');
        setTwoFactorNotice({
          type: 'success',
          text: 'Google Authenticator linked & verified! Your account is ready for 2FA verification.',
        });
      } else {
        setTwoFactorNotice({ type: 'error', text: res.error || 'Invalid verification code.' });
      }
    } catch (e: any) {
      setTwoFactorNotice({ type: 'error', text: e?.message || 'Verification error.' });
    }
    setSetupBusy(false);
  };

  const handleUnlinkOwn2FA = async () => {
    if (!confirm('Remove Google Authenticator from your admin account?')) return;
    setSetupBusy(true);
    setTwoFactorNotice(null);
    try {
      const res = await disableOwnTwoFactor();
      if (res.success) {
        setOwn2FABound(false);
        setSetupData(null);
        setAdminUsers((prev) =>
          prev.map((u) => (u.id === currentAdmin.id ? { ...u, twoFactorEnabled: false } : u))
        );
        setTwoFactorNotice({ type: 'success', text: 'Google Authenticator unlinked from your account.' });
      }
    } finally {
      setSetupBusy(false);
    }
  };

  const handleResetTarget2FA = async (target: AdminSummary) => {
    if (!confirm(`Reset 2FA binding for ${target.email}? Their active sessions will also be revoked.`)) return;
    const res = await resetAdminTwoFactor(target.id);
    if (res.success) {
      setAdminUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, twoFactorEnabled: false } : u))
      );
      if (target.id === currentAdmin.id) setOwn2FABound(false);
      setTwoFactorNotice({ type: 'success', text: `Reset Google Authenticator binding for ${target.email}.` });
    } else {
      setTwoFactorNotice({ type: 'error', text: res.error || 'Reset failed.' });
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
    }
    setIsAuditing(false);
  };

  return (
    <div className="security-dashboard-container">
      <div className="security-header" style={{ marginBottom: '26px' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '2rem', color: '#fff', margin: 0 }}>
          <Shield size={32} color="#4ade80" /> Security & Compliance Center
        </h1>
        <p style={{ color: '#888', marginTop: '6px' }}>
          Admin Orchestration Two-Factor Authenticator, Google Authenticator Provisioning & Compliance Monitor
        </p>
      </div>

      {/* ADMIN ORCHESTRATION TWO-FACTOR AUTHENTICATOR PANEL */}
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
              Toggle 2FA enforcement on <code>/admin/login</code> and bind Google Authenticator (TOTP) for your admin account.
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
            {twoFactorMaster ? '🔐 2FA SWITCH: ON' : '🔓 2FA SWITCH: OFF'}
          </span>
        </div>

        {twoFactorNotice && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '10px',
              marginBottom: '18px',
              fontSize: '0.86rem',
              fontWeight: 700,
              background: twoFactorNotice.type === 'success' ? 'rgba(74, 222, 128, 0.12)' : 'rgba(255, 77, 79, 0.12)',
              border: twoFactorNotice.type === 'success' ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid rgba(255, 77, 79, 0.35)',
              color: twoFactorNotice.type === 'success' ? '#4ade80' : '#ff6b6b',
            }}
          >
            {twoFactorNotice.type === 'success' ? '✅ ' : '⚠️ '}
            {twoFactorNotice.text}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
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
                  <strong style={{ color: '#4ade80' }}>ON:</strong> Admins with Google Authenticator linked must enter their 6-digit TOTP code after verifying credentials. Admins who have not linked Google Authenticator yet will be routed here to complete setup.
                </>
              ) : (
                <>
                  <strong style={{ color: '#fbbf24' }}>OFF:</strong> Admin Orchestration logs in using Email + Password / Master Key only. Turn ON once you have added Google Authenticator on the right.
                </>
              )}
            </div>
          </div>

          {/* RIGHT: GOOGLE AUTHENTICATOR SETUP & STATUS */}
          <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ color: '#fff', fontWeight: 800, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <KeyRound size={16} color="#ffd700" /> Google Authenticator ({currentAdmin.email})
                </div>
                <div style={{ fontSize: '0.8rem', color: own2FABound ? '#4ade80' : '#fbbf24', fontWeight: 700, marginTop: '3px' }}>
                  {own2FABound ? '✅ Google Authenticator Linked & Active' : '⚠️ Not Configured Yet'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleStartGoogleAuth}
                  disabled={setupBusy}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                    cursor: setupBusy ? 'wait' : 'pointer',
                  }}
                >
                  {own2FABound ? '🔄 Replace Google Auth' : '+ Add Google Authenticator'}
                </button>
                {own2FABound && (
                  <button
                    type="button"
                    onClick={handleUnlinkOwn2FA}
                    disabled={setupBusy}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,77,79,0.35)',
                      background: 'rgba(255,77,79,0.1)',
                      color: '#ff6b6b',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {setupData && (
              <form
                onSubmit={handleConfirmGoogleAuth}
                style={{
                  marginTop: '14px',
                  paddingTop: '14px',
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  gap: '16px',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                <img
                  src={setupData.qrDataUrl}
                  alt="Scan with Google Authenticator"
                  style={{
                    width: '150px',
                    height: '150px',
                    borderRadius: '10px',
                    background: '#fff',
                    padding: '6px',
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: '210px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                    <strong>1.</strong> Open <strong>Google Authenticator</strong> → tap <strong>+</strong> → Scan QR code (or enter setup key):
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#05080f', padding: '7px 10px', borderRadius: '6px', border: '1px solid #334155' }}>
                    <code style={{ fontSize: '0.75rem', color: '#ffd700', letterSpacing: '1px', flex: 1, wordBreak: 'break-all' }}>
                      {setupData.manualSecret}
                    </code>
                    <button
                      type="button"
                      onClick={copySecretKey}
                      style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                      title="Copy setup key"
                    >
                      {copiedSecret ? <Check size={14} color="#4ade80" /> : <Copy size={14} />}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={setupOtp}
                      onChange={(e) => setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      style={{
                        width: '130px',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        background: '#05080f',
                        border: '1px solid rgba(255,255,255,0.2)',
                        color: '#fff',
                        fontSize: '0.95rem',
                        fontWeight: 800,
                        letterSpacing: '3px',
                        textAlign: 'center',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={setupBusy || setupOtp.length !== 6}
                      style={{
                        flex: 1,
                        padding: '9px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#22c55e',
                        color: '#052e16',
                        fontWeight: 900,
                        fontSize: '0.82rem',
                        cursor: setupBusy || setupOtp.length !== 6 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {setupBusy ? 'Verifying...' : 'Verify & Activate'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="security-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', marginBottom: '40px' }}>
        {/* System Health Engine */}
        <div className="security-card" style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', padding: '20px', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', margin: 0 }}><Activity size={20} color="#60a5fa" /> System Health Status</h3>
            <span style={{ background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', padding: '4px 8px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold' }}>SECURE</span>
          </div>
          <p style={{ color: '#aaa', fontSize: '0.9rem', marginBottom: '20px' }}>Continuous vulnerability scanning is active. Node modules and dependencies are currently monitored.</p>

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
                onChange={handleToggle}
                disabled={isToggling}
                style={{ opacity: 0, width: 0, height: 0 }}
              />
              <span
                className={`slider round ${engineEnabled ? 'checked' : ''}`}
                style={{
                  position: 'absolute',
                  cursor: 'pointer',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: engineEnabled ? '#4ade80' : '#ccc',
                  transition: '.4s',
                  borderRadius: '24px',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    content: '""',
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
              <span style={{ color: '#fff', fontWeight: 'bold' }}>RFC 6238</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px' }}>
              <span style={{ color: '#888', fontSize: '0.85rem' }}>Session Revocation</span>
              <span style={{ color: '#4ade80', fontWeight: 'bold' }}>VERSIONED</span>
            </div>
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: '1.5rem', color: '#fff', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Lock size={24} color="#f59e0b" /> Privileged Access Monitor
      </h2>
      <div style={{ background: 'rgba(25, 25, 25, 0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'rgba(0,0,0,0.4)', borderBottom: '1px solid #333' }}>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Admin Email</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Role Level</th>
              <th style={{ padding: '15px', color: '#888', fontWeight: 'normal' }}>Google Authenticator 2FA</th>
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
                    {u.twoFactorEnabled ? (
                      <span style={{ color: '#4ade80', fontWeight: 700, fontSize: '0.82rem' }}>✅ Bound</span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.82rem' }}>— Not Bound</span>
                    )}
                    {currentAdmin.role === 'SUPER_ADMIN' && u.twoFactorEnabled && (
                      <button
                        type="button"
                        onClick={() => handleResetTarget2FA(u)}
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
                        <Trash2 size={12} /> Reset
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
            {adminUsers.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: '20px', textAlign: 'center', color: '#888' }}>
                  No admin users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
