"use client";

import { getPasswordStrength, validatePassword } from '@/lib/passwordValidation';
import { validatePhone } from '@/lib/phoneValidation';
import { COUNTRY_DIAL_CODES, composePhoneNumber } from '@/lib/country-codes';
import { checkEmailBasics } from '@/lib/email-check';
import { useState, useTransition, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import { Eye, EyeOff } from 'lucide-react';
import { registerUser, loginWithGoogleAction } from '../actions/auth';
import { clearAuthStatusCache } from '@/lib/auth-status-cache';
import { track } from '@/lib/analytics';

function getSafeRedirectUrl(param: string | null): string {
  if (!param) return '/profile';
  if (param.startsWith('/') && !param.startsWith('//') && !param.includes('://')) {
    return param;
  }
  return '/profile';
}

interface RegisterFormClientProps {
  allowPassword: boolean;
  allowGoogle: boolean;
  googleClientId: string;
}

export default function RegisterFormClient({ allowPassword, allowGoogle, googleClientId }: RegisterFormClientProps) {
  const router = useRouter();
  // After sign-up we go to the home page, which is large; fetch it while the form is being filled
  // so the jump is quick on phones (iPhone QA: sign-up "taking time")
  const [accountCreated, setAccountCreated] = useState(false);
  useEffect(() => { router.prefetch('/'); }, [router]);
  const searchParams = useSearchParams();
  const refCode = searchParams.get('ref') || "";
  const redirectParam = searchParams.get('redirect') || searchParams.get('callbackUrl');
  const safeExplicitRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//') && !redirectParam.includes('://')
      ? redirectParam
      : null;
  const loginHref = safeExplicitRedirect ? `/login?redirect=${encodeURIComponent(safeExplicitRedirect)}` : '/login';

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [countryIso, setCountryIso] = useState('IN');
  const dialCode = COUNTRY_DIAL_CODES.find(c => c.iso === countryIso)?.dial || '+91';
  const fullPhone = composePhoneNumber(dialCode, phone);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const strength = getPasswordStrength(password);

  // Bind Google OAuth Callback to window object
  useEffect(() => {
    if (allowGoogle && typeof window !== 'undefined') {
      (window as any).handleGoogleCredential = async (response: any) => {
        const idToken = response.credential;
        startTransition(async () => {
          const referrerId = searchParams.get('ref') || undefined;
          const res = await loginWithGoogleAction(idToken, referrerId);
          if (res && res.error) {
            setError(res.error);
          } else if (res && res.success) {
            track((res as any).isNewUser === false ? 'login' : 'sign_up', { method: 'google' });
            const target = searchParams.get('redirect') || searchParams.get('callbackUrl');
            const redirectUrl = getSafeRedirectUrl(target);
            clearAuthStatusCache();
            window.location.assign(redirectUrl);
          } else {
            setError('Google Sign-up failed.');
          }
        });
      };
    }
  }, [allowGoogle, searchParams, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!allowPassword) {
      setError('Password-based registration is disabled.');
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    // 1. Full Name Validation: should not begin with numbers or special characters
    if (!trimmedName) {
      setError('Please enter your Full Name.');
      return;
    }
    if (!/^[a-zA-Z]/.test(trimmedName)) {
      setError('Full Name should not begin with numbers or special characters.');
      return;
    }

    // 2. Email / Gmail ID Validation
    const emailCheck = checkEmailBasics(trimmedEmail);
    if (!emailCheck.ok) {
      setError(emailCheck.error || 'Please enter a valid email address.');
      return;
    }

    // 3. Mobile number (required; used for WhatsApp order confirmations)
    if (!phone.trim()) {
      setError('Please enter your mobile number.');
      return;
    }
    const phoneCheck = validatePhone(fullPhone);
    if (!phoneCheck.isValid) {
      setError(phoneCheck.error || 'Please enter a valid mobile number.');
      return;
    }

    // 4. Password Validation (Must not start with space, cannot be blank or contain spaces)
    const pwdCheck = validatePassword(password);
    if (!pwdCheck.isValid) {
      setError(pwdCheck.error || 'Password cannot start with a space or be blank.');
      return;
    }
    if (!strength.isValid) {
      setError(strength.error || 'Please choose a medium or strong password.');
      return;
    }

    // 5. Confirm Password Match Validation
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please enter matching passwords.');
      return;
    }

    setError('');
    const formData = new FormData(e.currentTarget);
    
    startTransition(async () => {
      const res = await registerUser(formData);
      if (res && res.error) {
        setError(res.error);
      } else if (res && res.success) {
        track('sign_up', { method: 'email' });
        clearAuthStatusCache();
        setAccountCreated(true);
        if (safeExplicitRedirect) {
          window.location.assign(safeExplicitRedirect);
        } else {
          router.push('/?registered=true');
        }
      } else {
        setError('Something went wrong. Please try again.');
      }
    });
  }

  return (
    <div style={{ 
      minHeight: '100vh', 
      background: `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.9)), url('/assets/Balakanda-bg.webp') center/cover no-repeat`,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'inherit',
      color: 'white',
      padding: '84px 16px 32px',
      boxSizing: 'border-box',
      position: 'relative'
    }}>
      {/* Load Google SDK */}
      {allowGoogle && googleClientId && (
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
      )}

      <div style={{ position: 'absolute', top: '20px', left: '20px' }}>
         <Link href="/"><img src="/assets/logo-200-x-70-px.png" alt="Vyoma" style={{ height: '42px' }} /></Link>
      </div>
      
      <div className="auth-container" style={{ 
        position: 'relative',
        width: '100%', 
        maxWidth: '450px', 
        backgroundColor: 'rgba(0, 0, 0, 0.75)', 
        borderRadius: '10px', 
        padding: '50px 50px 40px',
        backdropFilter: 'blur(10px)',
        boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
        boxSizing: 'border-box'
      }}>
        {/* Close Icon */}
        <Link href="/" style={{ 
          position: 'absolute', right: '20px', top: '20px', 
          color: '#fff', fontSize: '1.2rem', textDecoration: 'none', 
          width: '32px', height: '32px', borderRadius: '50%', 
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(255,255,255,0.1)', cursor: 'pointer', transition: 'background 0.2s',
          fontWeight: 'bold'
        }} onMouseEnter={(e)=>e.currentTarget.style.background='rgba(255,255,255,0.2)'} onMouseLeave={(e)=>e.currentTarget.style.background='rgba(255,255,255,0.1)'}>✕</Link>

        <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '30px' }}>Sign up</h1>
        
        {/* Error Messages */}
        {error === 'already_registered' ? (
          <div style={{ 
            background: 'rgba(239, 68, 68, 0.12)', 
            border: '1px solid rgba(239, 68, 68, 0.3)', 
            borderRadius: '6px', 
            padding: '12px 16px', 
            color: '#ff6b6b', 
            fontSize: '0.9rem', 
            marginBottom: '20px',
            lineHeight: '1.4'
          }}>
            Already registered! Please <Link href={`/login?email=${encodeURIComponent(email)}`} style={{ color: '#fff', textDecoration: 'underline', fontWeight: 'bold' }}>Login</Link> and access the content.
          </div>
        ) : error ? (
          <div style={{ 
            background: 'rgba(239, 68, 68, 0.12)', 
            border: '1px solid rgba(239, 68, 68, 0.3)', 
            borderRadius: '6px', 
            padding: '12px 16px', 
            color: '#ff6b6b', 
            fontSize: '0.9rem', 
            marginBottom: '20px'
          }}>
            ⚠️ {error}
          </div>
        ) : null}

        {/* Password Registration Form */}
        {allowPassword ? (
          <form onSubmit={onSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <input type="hidden" name="referrerId" value={refCode} />
            
            <input 
              type="text" 
              name="name" 
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name" 
              required
              style={{
                padding: '16px 20px',
                backgroundColor: '#333',
                border: 'none',
                borderRadius: '4px',
                color: 'white',
                fontSize: '1rem',
                outline: 'none'
              }}
            />

            {/* Honeypot */}
            <input 
              type="text" 
              name="website_verify" 
              tabIndex={-1} 
              autoComplete="off" 
              style={{ display: 'none', opacity: 0, position: 'absolute', zIndex: -999 }} 
            />
            
            <input 
              type="email" 
              name="email" 
              // A new account: never pre-fill a saved login (e.g. the user who just logged out)
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address" 
              required
              style={{
                padding: '16px 20px',
                backgroundColor: '#333',
                border: 'none',
                borderRadius: '4px',
                color: 'white',
                fontSize: '1rem',
                outline: 'none'
              }}
            />

            {/* Mobile number (required) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <select
                  aria-label="Country code"
                  value={countryIso}
                  onChange={(e) => setCountryIso(e.target.value)}
                  autoComplete="tel-country-code"
                  style={{
                    flex: '0 0 auto',
                    maxWidth: '42%',
                    padding: '16px 10px',
                    backgroundColor: '#333',
                    border: 'none',
                    borderRadius: '4px',
                    color: 'white',
                    fontSize: '1rem',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                >
                  {COUNTRY_DIAL_CODES.map(c => (
                    <option key={c.iso} value={c.iso}>{c.dial} {c.name}</option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile number"
                  aria-label="Mobile number (WhatsApp)"
                  autoComplete="tel-national"
                  inputMode="tel"
                  required
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '16px 20px',
                    backgroundColor: '#333',
                    border: 'none',
                    borderRadius: '4px',
                    color: 'white',
                    fontSize: '1rem',
                    outline: 'none'
                  }}
                />
              </div>
              {/* What the server receives: country code + number */}
              <input type="hidden" name="phone" value={fullPhone} />
              <span style={{ color: '#8c8c8c', fontSize: '0.8rem', lineHeight: 1.4 }}>
                For order confirmations and plan reminders on WhatsApp. Pick your country code, then enter your number.
              </span>
            </div>
            
            {/* Create Password */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  name="password" 
                  autoComplete="new-password"
                  value={password}
                  onKeyDown={(e) => {
                    // Strictly prevent entering a space at starting position or when input is empty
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
                  placeholder="Create Password (no spaces)" 
                  required
                  style={{
                    padding: '16px 45px 16px 20px',
                    backgroundColor: '#333',
                    border: 'none',
                    borderRadius: '4px',
                    color: 'white',
                    fontSize: '1rem',
                    width: '100%',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#aaa',
                    cursor: 'pointer',
                    padding: '5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {/* Password strength UI */}
              {password && (
                <div style={{ marginTop: '5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: strength.color, fontWeight: 'bold', marginBottom: '4px' }}>
                    <span>Strength: {strength.label}</span>
                    {!strength.isValid && <span style={{ opacity: 0.8 }}>Not Accepted</span>}
                  </div>
                  <div style={{ width: '100%', height: '4px', background: '#222', borderRadius: '2px', overflow: 'hidden' }}>
                    <div style={{ width: `${strength.percent}%`, height: '100%', background: strength.color, transition: 'width 0.3s' }}></div>
                  </div>
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ position: 'relative' }}>
                <input 
                  type={showConfirmPassword ? 'text' : 'password'} 
                  name="confirmPassword" 
                  autoComplete="new-password"
                  value={confirmPassword}
                  onKeyDown={(e) => {
                    if (e.key === ' ' && (e.currentTarget.selectionStart === 0 || confirmPassword.length === 0)) {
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
                    setConfirmPassword(val);
                  }}
                  placeholder="Confirm Password" 
                  required
                  style={{
                    padding: '16px 45px 16px 20px',
                    backgroundColor: '#333',
                    border: 'none',
                    borderRadius: '4px',
                    color: 'white',
                    fontSize: '1rem',
                    width: '100%',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#aaa',
                    cursor: 'pointer',
                    padding: '5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {confirmPassword && (
                <div style={{ fontSize: '0.75rem', fontWeight: 'bold', marginTop: '2px' }}>
                  {confirmPassword === password ? (
                    <span style={{ color: '#22c55e' }}>✓ Passwords match</span>
                  ) : (
                    <span style={{ color: '#ef4444' }}>✕ Passwords do not match</span>
                  )}
                </div>
              )}
            </div>
            
            <button 
              type="submit" 
              className="btn btn-primary" 
              disabled={isPending || !password.trim() || !strength.isValid || !confirmPassword.trim() || confirmPassword !== password}
              style={{ 
                marginTop: '10px', 
                padding: '16px', 
                justifyContent: 'center', 
                fontSize: '1.1rem', 
                fontWeight: 700,
                cursor: (isPending || (password !== '' && !strength.isValid) || (confirmPassword !== '' && confirmPassword !== password)) ? 'not-allowed' : 'pointer',
                opacity: (isPending || (password !== '' && !strength.isValid) || (confirmPassword !== '' && confirmPassword !== password)) ? 0.7 : 1
              }}
            >
              {accountCreated ? 'Account created — taking you in…' : isPending ? 'Signing up...' : 'Sign up'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#b3b3b3' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <input type="checkbox" name="rememberMe" defaultChecked /> Remember me
              </label>
            </div>
          </form>
        ) : (
          <div style={{ textAlign: 'center', padding: '20px 0', color: '#aaa', fontSize: '0.95rem' }}>
            Credentials registration is disabled. Please create your account instantly using Google below.
          </div>
        )}

        {/* Google SSO Login */}
        {allowGoogle && googleClientId && (
          <>
            {allowPassword && (
              <div style={{ margin: '20px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ flex: 1, height: '1px', background: '#333' }}></div>
                <div style={{ color: '#666', fontSize: '0.8rem' }}>OR</div>
                <div style={{ flex: 1, height: '1px', background: '#333' }}></div>
              </div>
            )}
            
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '10px' }}>
              <div id="g_id_onload"
                   data-client_id={googleClientId}
                   data-context="signup"
                   data-ux_mode="popup"
                   data-callback="handleGoogleCredential"
                   data-auto_prompt="false">
              </div>
              <div className="g_id_signin"
                   data-type="standard"
                   data-shape="rectangular"
                   data-theme="filled_blue"
                   data-text="signup_with"
                   data-size="large"
                   data-logo_alignment="left"
                   data-width="314">
              </div>
            </div>
          </>
        )}
        
        <div style={{ marginTop: '30px', color: '#737373', fontSize: '0.95rem' }}>
          Already using Vyoma? <Link href={loginHref} style={{ color: 'white', textDecoration: 'none' }}>Sign In</Link>
        </div>
        
        <p style={{ marginTop: '20px', color: '#8c8c8c', fontSize: '0.82rem', lineHeight: '1.5', textAlign: 'center' }}>
          By continuing, you agree to our{' '}
          <Link href="/terms-and-conditions" target="_blank" style={{ color: '#fff', textDecoration: 'underline' }}>
            Terms &amp; Conditions
          </Link>{' '}
          and{' '}
          <Link href="/privacy-policy" target="_blank" style={{ color: '#fff', textDecoration: 'underline' }}>
            Privacy Policy
          </Link>.
        </p>
      </div>
    </div>
  );
}
