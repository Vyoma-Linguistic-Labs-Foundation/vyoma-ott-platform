"use client";

import { useEffect, useState } from 'react';
import { authenticateAdmin, verifyAdminTwoFactor } from '@/app/actions/admin-auth';
import EmojiIcon from '@/app/components/EmojiIcon';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 2FA Step State
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [challengeEmail, setChallengeEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState('');

  // Clear stale error/loading/bfcache state whenever the browser restores this tab from history
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        window.location.reload();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const fd = new FormData();
    fd.set('email', email.trim());
    fd.set('password', password);

    try {
      const result: any = await authenticateAdmin(fd);
      if (result?.requiresTwoFactor && result?.challengeToken) {
        setChallengeToken(result.challengeToken);
        setChallengeEmail(result.email || '');
        setOtpCode('');
        setLoading(false);
        return;
      }

      if (result && result.success) {
        // Hard full-page navigation avoids Next.js Client Router Cache returning stale logged-out /admin redirects
        window.location.assign(result.redirectTo || '/admin');
        return;
      }

      setError(result?.message || "Access Denied. Verification failure.");
      setLoading(false);
    } catch {
      setError("Network anomaly. Verification failed.");
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setLoading(true);

    try {
      const result: any = await verifyAdminTwoFactor(challengeToken, otpCode);
      if (result && result.success) {
        window.location.assign(result.redirectTo || '/admin');
        return;
      }

      setError(result?.message || "Invalid Google Authenticator code.");
      setLoading(false);
    } catch {
      setError("Network anomaly. Two-factor verification failed.");
      setLoading(false);
    }
  };

  return (
    <div
      className="login-container"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at center, #0f1624 0%, #030b17 100%)',
      }}
    >
      <div
        className="login-box"
        style={{
          width: '100%',
          maxWidth: '420px',
          background: 'rgba(15, 22, 36, 0.8)',
          backdropFilter: 'blur(15px)',
          border: '1px solid rgba(255,255,255,0.05)',
          padding: '40px',
          borderRadius: '16px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '30px' }}>
          <img
            src="/assets/logo-200-x-70-px.png"
            alt="Vyoma Logo"
            style={{ height: '50px', objectFit: 'contain', marginBottom: '15px' }}
          />
          <h2 style={{ margin: 0, color: '#fff', fontSize: '1.5rem', fontWeight: 900, letterSpacing: '0.5px' }}>
            Admin Orchestration
          </h2>
          <p style={{ margin: '5px 0 0 0', fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1.5px' }}>
            {challengeToken ? 'Google Authenticator 2FA' : 'Secure Mainframe Access'}
          </p>
        </div>

        {error && (
          <div
            style={{
              background: 'rgba(255,77,79,0.1)',
              border: '1px solid rgba(255,77,79,0.3)',
              color: '#ff4d4f',
              padding: '12px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              marginBottom: '20px',
              textAlign: 'center',
              fontWeight: 700,
            }}
          >
            <EmojiIcon char="🚨" /> {error}
          </div>
        )}

        {!challengeToken ? (
          <form onSubmit={handleSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#8f98a9', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px' }}>
                Administrative Email
              </label>
              <input
                name="email"
                type="email"
                autoComplete="off"
                placeholder="Admin Email"
                required
                disabled={loading}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                style={{
                  width: '100%',
                  padding: '14px',
                  background: '#030b17',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '0.95rem',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#8f98a9', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px' }}>
                Global Master Key
              </label>
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="Master Password"
                required
                disabled={loading}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                style={{
                  width: '100%',
                  padding: '14px',
                  background: '#030b17',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '0.95rem',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                marginTop: '10px',
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                padding: '15px',
                borderRadius: '8px',
                border: 'none',
                fontWeight: 900,
                fontSize: '1rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 25px rgba(242,100,34,0.3)',
              }}
            >
              {loading ? 'Authenticating Vector...' : 'Enter Dashboard Vault'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ background: 'rgba(242,100,34,0.08)', border: '1px solid rgba(242,100,34,0.25)', borderRadius: '10px', padding: '12px', fontSize: '0.82rem', color: '#cbd5e1', textAlign: 'center' }}>
              Verified credentials for <strong style={{ color: '#fff' }}>{challengeEmail}</strong>.<br />
              Enter the 6-digit code from your <strong>Google Authenticator</strong> app.
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#8f98a9', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', textAlign: 'center' }}>
                6-Digit Authenticator Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                autoFocus
                required
                disabled={loading}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                style={{
                  width: '100%',
                  padding: '15px',
                  background: '#030b17',
                  border: '1px solid rgba(242,100,34,0.4)',
                  borderRadius: '10px',
                  color: '#ffd700',
                  fontSize: '1.4rem',
                  fontWeight: 900,
                  letterSpacing: '8px',
                  textAlign: 'center',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              style={{
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                padding: '15px',
                borderRadius: '8px',
                border: 'none',
                fontWeight: 900,
                fontSize: '1rem',
                cursor: loading || otpCode.length !== 6 ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 25px rgba(242,100,34,0.3)',
              }}
            >
              {loading ? 'Verifying TOTP...' : 'Verify & Enter Dashboard'}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setChallengeToken(null);
                setOtpCode('');
                setError(null);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                fontSize: '0.8rem',
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              ← Back to Credentials
            </button>
          </form>
        )}

        <div style={{ marginTop: '30px', textAlign: 'center', fontSize: '0.7rem', color: '#444' }}>
          AUTHORIZED PERSONNEL ONLY. SESSION TELEMETRY ACTIVE.
        </div>
      </div>
    </div>
  );
}
