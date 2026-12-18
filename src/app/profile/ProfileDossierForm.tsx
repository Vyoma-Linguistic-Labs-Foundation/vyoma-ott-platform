"use client";

import { useState, useTransition } from 'react';
import { setProfileEditOpen } from './ProfileEditToggle';
import { useRouter } from 'next/navigation';
import AvatarUploader from '@/app/components/AvatarUploader';
import { validatePhone } from '@/lib/phoneValidation';
import { composePhoneNumber, splitPhoneNumber, COUNTRY_DIAL_CODES } from '@/lib/country-codes';
import CountryCodePicker from '@/app/components/CountryCodePicker';
import { INDIAN_GST_STATES, findGstState, isValidIndianGstin, normalizeGstin } from '@/lib/invoice';
import { actionErrorText } from '@/lib/stale-build';

interface ProfileDossierFormProps {
  user: {
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
    address: string | null;
    city?: string | null;
    state?: string | null;
    stateCode?: string | null;
    gstin?: string | null;
    zipCode?: string | null;
    country?: string | null;
    gender: string | null;
    age: number | null;
    interests: string | null;
    avatarUrl: string | null;
    nameRewardGiven: boolean;
    profileRewardGiven: boolean;
  };
  uiCoinsNameReward: number;
  uiCoinsProfileReward: number;
  updateProfile: (fd: FormData) => Promise<{ success: boolean; error?: string }>;
  /** Shown inside the identity card's "Edit profile" panel */
  embedded?: boolean;
}

export default function ProfileDossierForm({
  user,
  uiCoinsNameReward,
  uiCoinsProfileReward,
  updateProfile,
  embedded = false,
}: ProfileDossierFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const initialPhone = splitPhoneNumber(user.phone);
  const [countryIso, setCountryIso] = useState(initialPhone.iso);
  const [localPhone, setLocalPhone] = useState(initialPhone.local);
  const dialCode = COUNTRY_DIAL_CODES.find(c => c.iso === countryIso)?.dial || '+91';
  const fullPhone = composePhoneNumber(dialCode, localPhone);
  const [gstinError, setGstinError] = useState<string | null>(null);
  // GSTIN is only asked for when the learner wants a business (B2B) GST invoice
  const [needsGstInvoice, setNeedsGstInvoice] = useState(Boolean(user.gstin));

  const initialStateCode = findGstState(user.stateCode || user.state)?.code || '';

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatusMsg(null);

    const formData = new FormData(e.currentTarget);

    // Block dummy / malformed phone numbers before they reach the server
    const phoneCheck = validatePhone(formData.get('phone') as string);
    if (!phoneCheck.isValid) {
      setPhoneError(phoneCheck.error || 'Please enter a valid phone number.');
      setStatusMsg({ type: 'error', text: phoneCheck.error || 'Please enter a valid phone number.' });
      return;
    }
    setPhoneError(null);

    const cleanGstin = normalizeGstin(formData.get('gstin') as string);
    if (needsGstInvoice && !cleanGstin) {
      const msg = 'Enter your GSTIN, or untick the business invoice option.';
      setGstinError(msg);
      setStatusMsg({ type: 'error', text: msg });
      return;
    }
    if (cleanGstin && !isValidIndianGstin(cleanGstin)) {
      const msg = 'Invalid GSTIN format. Must be 15 characters (e.g. 29AAECV2657F1Z4).';
      setGstinError(msg);
      setStatusMsg({ type: 'error', text: msg });
      return;
    }
    setGstinError(null);
    
    startTransition(async () => {
      try {
        const result = await updateProfile(formData);
        if (!result?.success) {
          setStatusMsg({ type: 'error', text: result?.error || 'Failed to save modifications. Please try again.' });
          return;
        }
        router.refresh();
        setStatusMsg({ type: 'success', text: 'Profile saved.' });
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 4000);
        if (embedded) setTimeout(() => setProfileEditOpen(false), 1200);
      } catch (err: any) {
        setStatusMsg({ type: 'error', text: actionErrorText(err) || 'Failed to save modifications. Please try again.' });
      }
    });
  };

  const labelStyle: React.CSSProperties = {
    display: 'block', color: '#666', fontSize: '0.75rem', marginBottom: '8px', fontWeight: 'bold', textTransform: 'uppercase'
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', background: '#000', border: '1px solid #222', color: '#fff', padding: '12px', borderRadius: '8px', outline: 'none'
  };

  return (
    <div id={embedded ? undefined : 'dossier'} style={embedded ? undefined : { background: '#0d0d0d', borderRadius: '20px', border: '1px solid #1a1a1a', overflow: 'hidden' }}>
      {!embedded && (
      <div style={{ borderBottom: '1px solid #1a1a1a', padding: '20px 30px', background: '#111', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>⚙️ Personal Dossier Settings</h3>
        {statusMsg && statusMsg.type === 'success' && (
          <span style={{ color: '#46d369', fontSize: '0.85rem', fontWeight: 800, background: 'rgba(70, 211, 105, 0.1)', padding: '4px 12px', borderRadius: '20px', border: '1px solid rgba(70, 211, 105, 0.3)' }}>
            ✅ Saved
          </span>
        )}
      </div>
      )}

      <form className={`responsive-form-grid${embedded ? ' profile-edit-form' : ''}`} onSubmit={handleSubmit} style={{ padding: embedded ? '0' : '30px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        {statusMsg && (
          <div style={{
            gridColumn: 'span 2',
            background: statusMsg.type === 'success' ? 'rgba(70, 211, 105, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${statusMsg.type === 'success' ? 'rgba(70, 211, 105, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
            color: statusMsg.type === 'success' ? '#46d369' : '#ef4444',
            padding: '14px 20px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontWeight: 800,
            fontSize: '0.9rem',
            boxShadow: statusMsg.type === 'success' ? '0 4px 20px rgba(70, 211, 105, 0.15)' : 'none'
          }}>
            <span>{statusMsg.text}</span>
            <button 
              type="button" 
              onClick={() => setStatusMsg(null)} 
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1.1rem', fontWeight: 900, padding: '0 5px' }}
            >
              ✕
            </button>
          </div>
        )}

        <div style={{ gridColumn: 'span 2', background: 'rgba(242, 100, 34, 0.05)', border: '1px solid rgba(242, 100, 34, 0.15)', padding: '20px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '1.4rem' }}>🏆</span>
            <strong style={{ color: '#fff', fontSize: '0.95rem' }}>Profile Gamification Quests</strong>
          </div>
          <div className="responsive-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', fontSize: '0.8rem', marginTop: '5px' }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 15px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(255,255,255,0.03)' }}>
              <span style={{ color: '#aaa' }}>✏️ Add Display Name</span>
              <strong style={{ color: user.nameRewardGiven ? '#46d369' : '#c9922a' }}>
                {user.nameRewardGiven ? `✅ Earned +${uiCoinsNameReward}` : `💰 +${uiCoinsNameReward} Coin`}
              </strong>
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 15px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(255,255,255,0.03)' }}>
              <span style={{ color: '#aaa' }}>📋 Complete Full Profile</span>
              <strong style={{ color: user.profileRewardGiven ? '#46d369' : '#c9922a' }}>
                {user.profileRewardGiven ? `✅ Earned +${uiCoinsProfileReward}` : `💰 +${uiCoinsProfileReward} Coins`}
              </strong>
            </div>
          </div>
        </div>

        <div style={{ gridColumn: 'span 2' }}>
          <label style={labelStyle}>Personal Identity Photo</label>
          <AvatarUploader currentUrl={user.avatarUrl || ''} />
        </div>

        <div>
          <label style={labelStyle}>Display Name</label>
          <input required type="text" name="name" defaultValue={user.name || ''} style={inputStyle} />
        </div>

        <div>
          <label style={labelStyle}>Phone / Mobile Number</label>
          <div style={{ display: 'grid', gridTemplateColumns: '112px minmax(0, 1fr)', gap: '8px' }}>
            <CountryCodePicker
              value={countryIso}
              onChange={(iso) => { setCountryIso(iso); if (phoneError) setPhoneError(null); }}
              invalid={Boolean(phoneError)}
              buttonStyle={{ height: '44px', background: '#000', borderColor: phoneError ? '#ef4444' : '#222', borderRadius: '8px' }}
            />
            <input
              type="tel"
              inputMode="tel"
              aria-label="Mobile number"
              value={localPhone}
              placeholder="98450 12345"
              aria-invalid={phoneError ? true : undefined}
              onBlur={() => {
                const check = validatePhone(fullPhone);
                setPhoneError(check.isValid ? null : (check.error || 'Please enter a valid phone number.'));
              }}
              onChange={(e) => { setLocalPhone(e.target.value); if (phoneError) setPhoneError(null); }}
              style={phoneError ? { ...inputStyle, border: '1px solid #ef4444' } : inputStyle}
            />
          </div>
          {/* What the server receives: country code + number */}
          <input type="hidden" name="phone" value={fullPhone} />
          {phoneError ? (
            <span role="alert" style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: '4px', display: 'block', fontWeight: 600 }}>
              {phoneError}
            </span>
          ) : (
            <span style={{ color: '#777', fontSize: '0.72rem', marginTop: '4px', display: 'block' }}>
              Used for WhatsApp updates about your plan.
            </span>
          )}
        </div>

        <div>
          <label style={labelStyle}>Billing Street Address</label>
          <input type="text" name="address" defaultValue={user.address || ''} placeholder="House / Flat, Street / Area" style={inputStyle} />
        </div>

        <div>
          <label style={labelStyle}>Billing City</label>
          <input type="text" name="city" defaultValue={user.city || ''} placeholder="e.g. Bengaluru" style={inputStyle} />
        </div>

        <div>
          <label style={labelStyle}>Billing State / UT (Place of Supply)</label>
          <select name="stateCode" defaultValue={initialStateCode} style={inputStyle}>
            <option value="">Select State / UT...</option>
            {INDIAN_GST_STATES.map((st) => (
              <option key={st.code} value={st.code}>
                {st.name} ({st.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={labelStyle}>PIN / ZIP Code</label>
          <input type="text" name="zipCode" defaultValue={user.zipCode || ''} placeholder="e.g. 560061" style={inputStyle} />
        </div>

        <div style={{ gridColumn: 'span 2' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minHeight: '44px', cursor: 'pointer', color: '#e5e7eb', fontSize: '0.92rem' }}>
            <input
              type="checkbox"
              checked={needsGstInvoice}
              onChange={(e) => { setNeedsGstInvoice(e.target.checked); setGstinError(null); }}
              style={{ width: '18px', height: '18px', accentColor: '#f26422', cursor: 'pointer' }}
            />
            I need a GST invoice for my business (B2B)
          </label>
        </div>

        {needsGstInvoice && (
        <div style={{ gridColumn: 'span 2' }}>
          <label htmlFor="profile-gstin" style={labelStyle}>GSTIN</label>
          <input
            id="profile-gstin"
            type="text"
            name="gstin"
            defaultValue={user.gstin || ''}
            maxLength={15}
            placeholder="e.g. 29AAECV2657F1Z4"
            autoFocus
            aria-invalid={gstinError ? true : undefined}
            onBlur={(e) => {
              const clean = normalizeGstin(e.currentTarget.value);
              e.currentTarget.value = clean;
              if (clean && !isValidIndianGstin(clean)) {
                setGstinError('Invalid GSTIN format. Must be 15 characters (e.g. 29AAECV2657F1Z4).');
              } else {
                setGstinError(null);
              }
            }}
            onChange={() => { if (gstinError) setGstinError(null); }}
            style={
              gstinError
                ? { ...inputStyle, border: '1px solid #ef4444', textTransform: 'uppercase' }
                : { ...inputStyle, textTransform: 'uppercase' }
            }
          />
          {gstinError ? (
            <span role="alert" style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: '4px', display: 'block', fontWeight: 600 }}>
              {gstinError}
            </span>
          ) : (
            <span style={{ color: '#777', fontSize: '0.72rem', marginTop: '4px', display: 'block' }}>
              15-character Indian GSTIN. It is printed on your invoices with your billing state.
            </span>
          )}
        </div>
        )}

        <div>
          <label style={labelStyle}>Gender Identity</label>
          <select name="gender" defaultValue={user.gender || ''} style={inputStyle}>
            <option value="">Select...</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Prefer not to say</option>
          </select>
        </div>

        <div>
          <label style={labelStyle}>Current Age <span style={{ color: '#f26422' }}>*</span></label>
          <input required type="number" name="age" defaultValue={user.age || ''} min="1" max="120" style={inputStyle} />
        </div>

        <div style={{ gridColumn: 'span 2' }}>
          <label style={labelStyle}>Personal Interests / Focus Areas</label>
          <textarea name="interests" defaultValue={user.interests || ''} rows={2} placeholder="Veda, Sanskrit Grammar, Historical Epics..." style={{ ...inputStyle, fontFamily: 'inherit', resize: 'none' }}></textarea>
        </div>

        <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'flex-start', gap: '10px', marginTop: '10px' }}>
          <input type="checkbox" id="consent" name="consent" required style={{ width: '18px', height: '18px', cursor: 'pointer', marginTop: '2px', accentColor: '#f26422' }} />
          <label htmlFor="consent" style={{ color: '#999', fontSize: '0.85rem', cursor: 'pointer', lineHeight: '1.4' }}>
            I consent to saving my profile information and acknowledge that my details will be stored securely in accordance with the platform's terms & conditions and privacy policy.
          </label>
        </div>

        {embedded ? (
          <div className="profile-edit-actions" style={{ gridColumn: 'span 2' }}>
            <span role="status" aria-live="polite" style={{ color: '#46d369', fontWeight: 600, fontSize: '0.9rem', marginRight: 'auto' }}>
              {justSaved ? 'Saved' : ''}
            </span>
            <button type="button" className="profile-edit-btn secondary" onClick={() => setProfileEditOpen(false)} disabled={isPending}>
              Cancel
            </button>
            <button type="submit" className="profile-edit-btn primary" disabled={isPending}>
              {isPending ? 'Saving…' : justSaved ? '✓ Saved' : 'Save changes'}
            </button>
          </div>
        ) : (
          <div style={{ gridColumn: 'span 2', borderTop: '1px solid #1a1a1a', paddingTop: '20px', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '15px' }}>
            {justSaved && (
              <span style={{ color: '#46d369', fontWeight: 800, fontSize: '0.85rem' }}>
                ✅ Saved Successfully!
              </span>
            )}
            <button 
              type="submit" 
              disabled={isPending}
              style={{ 
                background: isPending ? '#333' : justSaved ? '#46d369' : '#fff', 
                color: isPending || justSaved ? '#fff' : '#000', 
                padding: '12px 30px', 
                borderRadius: '8px', 
                fontWeight: 900, 
                border: 'none', 
                cursor: isPending ? 'not-allowed' : 'pointer', 
                transition: 'all 0.3s ease', 
                boxShadow: justSaved ? '0 4px 15px rgba(70,211,105,0.4)' : '0 4px 15px rgba(255,255,255,0.1)'
              }}
            >
              {isPending ? '⏳ SAVING MODIFICATIONS...' : justSaved ? '✅ SAVED SUCCESSFULLY!' : 'SAVE PROFILE MODIFICATIONS'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
