"use client";

import { getPasswordStrength, validatePassword } from '@/lib/passwordValidation';
import { validatePhone } from '@/lib/phoneValidation';
import { COUNTRY_DIAL_CODES, composePhoneNumber } from '@/lib/country-codes';
import { checkEmailBasics } from '@/lib/email-check';
import { useState, useTransition, useEffect, useRef } from 'react';
import styles from './register.module.css';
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

  // Errors shown under the field they belong to; `error` is kept for form-level messages
  type Field = 'name' | 'email' | 'phone' | 'password' | 'confirm';
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  function fail(field: Field, message: string) {
    setFieldErrors({ [field]: message });
    setError('');
    const target = { name: nameRef, email: emailRef, phone: phoneRef, password: passwordRef, confirm: confirmRef }[field];
    target.current?.focus();
  }
  function clearField(field: Field) {
    if (fieldErrors[field]) setFieldErrors(f => ({ ...f, [field]: undefined }));
  }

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

    if (!trimmedName) return fail('name', 'Please enter your full name.');
    if (!/^[a-zA-Z]/.test(trimmedName)) return fail('name', 'Name should start with a letter.');

    const emailCheck = checkEmailBasics(trimmedEmail);
    if (!emailCheck.ok) return fail('email', emailCheck.error || 'Please enter a valid email address.');

    if (!phone.trim()) return fail('phone', 'Please enter your mobile number.');
    const phoneCheck = validatePhone(fullPhone);
    if (!phoneCheck.isValid) return fail('phone', phoneCheck.error || 'Please enter a valid mobile number.');

    const pwdCheck = validatePassword(password);
    if (!pwdCheck.isValid) return fail('password', pwdCheck.error || 'Password cannot start with a space or be blank.');
    if (!strength.isValid) return fail('password', strength.error || 'Please choose a stronger password.');

    if (password !== confirmPassword) return fail('confirm', 'Passwords do not match.');

    setFieldErrors({});
    setError('');
    const formData = new FormData(e.currentTarget);
    
    startTransition(async () => {
      const res = await registerUser(formData);
      if (res && res.error) {
        if (res.error !== 'already_registered' && /email|receive|domain|Did you mean/i.test(res.error)) {
          fail('email', res.error);
        } else {
          setError(res.error);
        }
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

  const errId = (f: Field) => (fieldErrors[f] ? `signup-${f}-error` : undefined);
  const cls = (f: Field, base: string) => `${base} ${fieldErrors[f] ? styles.invalid : ''}`;
  const submitBlocked = isPending || !password.trim() || !strength.isValid || !confirmPassword.trim() || confirmPassword !== password;

  return (
    <div className={styles.page}>
      {allowGoogle && googleClientId && (
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
      )}

      <Link href="/" className={styles.logo} aria-label="Vyoma home">
        <img src="/assets/logo-200-x-70-px.png" alt="Vyoma" />
      </Link>

      <main className={styles.card}>
        <Link href="/" className={styles.close} aria-label="Close and go to the home page">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </Link>

        <h1 className={styles.title}>Create your account</h1>
        <p className={styles.subtitle}>It&apos;s free to join.</p>

        {error === 'already_registered' ? (
          <div className={styles.alert} role="alert">
            This email is already registered. <Link href={`/login?email=${encodeURIComponent(email)}`}>Sign in</Link> instead.
          </div>
        ) : error ? (
          <div className={styles.alert} role="alert">{error}</div>
        ) : null}

        {allowPassword ? (
          <form onSubmit={onSubmit} autoComplete="off" noValidate className={styles.form}>
            <input type="hidden" name="referrerId" value={refCode} />
            {/* Honeypot for bots */}
            <input type="text" name="website_verify" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ display: 'none' }} />

            <div className={styles.field}>
              <label htmlFor="signup-name" className={styles.label}>Full name</label>
              <input
                id="signup-name" ref={nameRef} type="text" name="name" autoComplete="name"
                value={name} onChange={(e) => { setName(e.target.value); clearField('name'); }}
                placeholder="e.g. Ravi Sharma" required
                aria-invalid={Boolean(fieldErrors.name)} aria-describedby={errId('name')}
                className={cls('name', styles.input)}
              />
              {fieldErrors.name && <p id="signup-name-error" className={styles.error}>{fieldErrors.name}</p>}
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-email" className={styles.label}>Email</label>
              <input
                id="signup-email" ref={emailRef} type="email" name="email"
                // A new account: never pre-fill a saved login (e.g. the user who just logged out)
                autoComplete="off" inputMode="email"
                value={email} onChange={(e) => { setEmail(e.target.value); clearField('email'); }}
                placeholder="name@example.com" required
                aria-invalid={Boolean(fieldErrors.email)} aria-describedby={errId('email')}
                className={cls('email', styles.input)}
              />
              {fieldErrors.email && <p id="signup-email-error" className={styles.error}>{fieldErrors.email}</p>}
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-phone" className={styles.label}>Mobile number</label>
              <div className={styles.phoneRow}>
                <select
                  aria-label="Country code" value={countryIso}
                  onChange={(e) => { setCountryIso(e.target.value); clearField('phone'); }}
                  autoComplete="tel-country-code" className={styles.select}
                >
                  {COUNTRY_DIAL_CODES.map(c => (
                    <option key={c.iso} value={c.iso}>{c.dial} {c.name}</option>
                  ))}
                </select>
                <input
                  id="signup-phone" ref={phoneRef} type="tel" inputMode="tel" autoComplete="tel-national"
                  value={phone} onChange={(e) => { setPhone(e.target.value); clearField('phone'); }}
                  placeholder="98450 12345" required
                  aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={errId('phone')}
                  className={cls('phone', styles.input)}
                />
              </div>
              {/* What the server receives: country code + number */}
              <input type="hidden" name="phone" value={fullPhone} />
              {fieldErrors.phone && <p id="signup-phone-error" className={styles.error}>{fieldErrors.phone}</p>}
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-password" className={styles.label}>Password</label>
              <div className={styles.passwordWrap}>
                <input
                  id="signup-password" ref={passwordRef}
                  type={showPassword ? 'text' : 'password'} name="password" autoComplete="new-password"
                  value={password}
                  onKeyDown={(e) => {
                    if (e.key === ' ') { e.preventDefault(); setFieldErrors(f => ({ ...f, password: 'Password cannot contain spaces.' })); }
                  }}
                  onChange={(e) => { setPassword(e.target.value.replace(/\s+/g, '')); clearField('password'); }}
                  placeholder="Create a password" required
                  aria-invalid={Boolean(fieldErrors.password)} aria-describedby={errId('password') || 'signup-password-strength'}
                  className={cls('password', styles.input)}
                />
                <button type="button" className={styles.eye} onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p id="signup-password-error" className={styles.error}>{fieldErrors.password}</p>
              ) : password ? (
                <div id="signup-password-strength" className={styles.strength}>
                  <div className={styles.strengthTop} style={{ color: strength.color }}>
                    <span>Strength: {strength.label}</span>
                    {!strength.isValid && <span>Too weak</span>}
                  </div>
                  <div className={styles.strengthBar}><span style={{ width: `${strength.percent}%`, background: strength.color }} /></div>
                </div>
              ) : (
                <p id="signup-password-strength" className={styles.hint}>Use letters and numbers, no spaces.</p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-confirm" className={styles.label}>Confirm password</label>
              <div className={styles.passwordWrap}>
                <input
                  id="signup-confirm" ref={confirmRef}
                  type={showConfirmPassword ? 'text' : 'password'} name="confirmPassword" autoComplete="new-password"
                  value={confirmPassword}
                  onKeyDown={(e) => { if (e.key === ' ') e.preventDefault(); }}
                  onChange={(e) => { setConfirmPassword(e.target.value.replace(/\s+/g, '')); clearField('confirm'); }}
                  placeholder="Re-enter your password" required
                  aria-invalid={Boolean(fieldErrors.confirm)} aria-describedby={errId('confirm') || (confirmPassword ? 'signup-confirm-match' : undefined)}
                  className={cls('confirm', styles.input)}
                />
                <button type="button" className={styles.eye} onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'} aria-pressed={showConfirmPassword}>
                  {showConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {fieldErrors.confirm ? (
                <p id="signup-confirm-error" className={styles.error}>{fieldErrors.confirm}</p>
              ) : confirmPassword ? (
                <p id="signup-confirm-match" className={confirmPassword === password ? `${styles.hint} ${styles.ok}` : styles.error}>
                  {confirmPassword === password ? '✓ Passwords match' : 'Passwords do not match'}
                </p>
              ) : null}
            </div>

            <label className={styles.remember}>
              <input type="checkbox" name="rememberMe" defaultChecked /> Remember me
            </label>

            <button type="submit" className={styles.submit} disabled={submitBlocked} aria-busy={isPending}>
              {accountCreated ? 'Account created, taking you in…' : isPending ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        ) : (
          <div className={styles.disabledNote}>
            Email sign-up is turned off. Please continue with Google below.
          </div>
        )}

        {allowGoogle && googleClientId && (
          <>
            {allowPassword && <div className={styles.divider}>or</div>}
            <div className={styles.google}>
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
                   data-theme="filled_black"
                   data-text="signup_with"
                   data-size="large"
                   data-logo_alignment="left"
                   data-width="320">
              </div>
            </div>
          </>
        )}

        <p className={styles.switch}>
          Already have an account? <Link href={loginHref}>Sign in</Link>
        </p>

        <p className={styles.terms}>
          By continuing, you agree to our{' '}
          <Link href="/terms-and-conditions" target="_blank">Terms &amp; Conditions</Link> and{' '}
          <Link href="/privacy-policy" target="_blank">Privacy Policy</Link>.
        </p>
      </main>
    </div>
  );
}
