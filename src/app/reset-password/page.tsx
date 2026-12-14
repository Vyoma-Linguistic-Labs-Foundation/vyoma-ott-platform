'use client';
import { getPasswordStrength, validatePassword } from '@/lib/passwordValidation';
import { useState, useTransition, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { resetPasswordWithToken } from '@/app/actions/auth';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { track } from '@/lib/analytics';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const strength = getPasswordStrength(password);

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing password reset token.');
    }
  }, [token]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    
    const formData = new FormData(e.currentTarget);
    
    const pwdCheck = validatePassword(password);
    if (!pwdCheck.isValid) {
      setError(pwdCheck.error || 'Password cannot start with a space or be blank.');
      return;
    }
    
    if (password !== confirm) {
      setError('Passwords do not match. Please verify your confirmation password.');
      return;
    }
    
    formData.append('token', token || '');

    startTransition(async () => {
      const res = await resetPasswordWithToken(formData);
      if (res && res.error) {
        setError(res.error);
      } else {
        setSuccess(true);
        track('password_reset_completed');
        setTimeout(() => router.push('/login'), 3000);
      }
    });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(ellipse at bottom, #1B2735 0%, #090A0F 100%)', color: '#fff', padding: '20px' }}>
      <div className="auth-container" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 30px 60px rgba(0,0,0,0.4)', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '20px', background: 'linear-gradient(135deg, #fff 0%, #a5b4fc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Set New Password
        </h1>

        {success ? (
          <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)', color: '#4ade80', padding: '20px', borderRadius: '12px', marginBottom: '30px' }}>
            <strong>Success!</strong>
            <p style={{ marginTop: '10px', fontSize: '0.9rem' }}>Your password has been reset successfully. Redirecting to login...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px', textAlign: 'left' }}>
            {error && <div style={{ color: '#ef4444', background: 'rgba(239,68,68,0.1)', padding: '15px', borderRadius: '8px', fontSize: '0.9rem', textAlign: 'center' }}>{error}</div>}
            
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '0.9rem' }}>New Password</label>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  name="password" 
                  value={password}
                  onKeyDown={(e) => {
                    if (e.key === ' ' && (e.currentTarget.selectionStart === 0 || password.length === 0)) {
                      e.preventDefault();
                      setError('Password cannot start with a space or be blank.');
                    }
                  }}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (val.startsWith(' ')) {
                      val = val.replace(/^\s+/, '');
                      setError('Password cannot start with a space.');
                    } else if (val.includes(' ')) {
                      val = val.replace(/\s+/g, '');
                      setError('Password cannot contain spaces.');
                    } else if (error && (error.includes('space') || error.includes('blank'))) {
                      setError('');
                    }
                    setPassword(val);
                  }}
                  placeholder="New Password (no spaces)"
                  required
                  disabled={!token}
                  style={{ width: '100%', padding: '14px 45px 14px 14px', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff', fontSize: '1rem', outline: 'none' }} 
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#8f98a9', cursor: 'pointer', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '0.9rem' }}>Confirm New Password</label>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showConfirmPassword ? 'text' : 'password'} 
                  name="confirm" 
                  value={confirm}
                  onKeyDown={(e) => {
                    if (e.key === ' ' && (e.currentTarget.selectionStart === 0 || confirm.length === 0)) {
                      e.preventDefault();
                      setError('Confirm password cannot start with a space.');
                    }
                  }}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (val.startsWith(' ')) {
                      val = val.replace(/^\s+/, '');
                      setError('Confirm password cannot start with a space.');
                    } else if (val.includes(' ')) {
                      val = val.replace(/\s+/g, '');
                      setError('Confirm password cannot contain spaces.');
                    } else if (error && (error.includes('space') || error.includes('blank'))) {
                      setError('');
                    }
                    setConfirm(val);
                  }}
                  placeholder="Confirm New Password"
                  required
                  disabled={!token}
                  style={{ width: '100%', padding: '14px 45px 14px 14px', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff', fontSize: '1rem', outline: 'none' }} 
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={{
                    position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#8f98a9', cursor: 'pointer', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>
            
            <button 
              type="submit" 
              disabled={isPending || !token || !password.trim() || !confirm.trim() || password !== confirm}
              style={{ width: '100%', padding: '16px', background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', border: 'none', borderRadius: '12px', color: '#fff', fontWeight: 'bold', fontSize: '1.05rem', cursor: (isPending || !token) ? 'not-allowed' : 'pointer', opacity: (isPending || !token) ? 0.7 : 1, transition: 'all 0.3s ease', marginTop: '10px' }}
            >
              {isPending ? 'Updating...' : 'Set Password'}
            </button>
          </form>
        )}
        
        <div style={{ marginTop: '30px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px' }}>
          <Link href="/login" style={{ color: '#8f98a9', textDecoration: 'none', fontSize: '0.95rem' }}>
            ← Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', background: '#090A0F', color: '#fff' }}>Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
