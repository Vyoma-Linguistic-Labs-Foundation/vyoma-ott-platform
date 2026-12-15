"use client";

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Settings, CheckCircle2, X, Trophy, PencilLine, ClipboardList, Coins, Loader2 } from 'lucide-react';
import AvatarUploader from '@/app/components/AvatarUploader';
import { validatePhone } from '@/lib/phoneValidation';
import { INDIAN_GST_STATES, findGstState, isValidIndianGstin, normalizeGstin } from '@/lib/invoice';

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
}

export default function ProfileDossierForm({
  user,
  uiCoinsNameReward,
  uiCoinsProfileReward,
  updateProfile
}: ProfileDossierFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [gstinError, setGstinError] = useState<string | null>(null);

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
        setStatusMsg({ type: 'success', text: 'Profile modifications saved successfully!' });
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 4000);
      } catch (err: any) {
        setStatusMsg({ type: 'error', text: err?.message || 'Failed to save modifications. Please try again.' });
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
    <div id="dossier" style={{ background: '#0d0d0d', borderRadius: '20px', border: '1px solid #1a1a1a', overflow: 'hidden' }}>
      <div style={{ borderBottom: '1px solid #1a1a1a', padding: '20px 30px', background: '#111', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}><Settings size={20} aria-hidden="true" /> Personal Dossier Settings</h3>
        {statusMsg && statusMsg.type === 'success' && (
          <span style={{ color: '#46d369', fontSize: '0.85rem', fontWeight: 800, background: 'rgba(70, 211, 105, 0.1)', padding: '4px 12px', borderRadius: '20px', border: '1px solid rgba(70, 211, 105, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={15} aria-hidden="true" /> Saved
          </span>
        )}
      </div>

      <form className="responsive-form-grid" onSubmit={handleSubmit} style={{ padding: '30px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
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
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              {statusMsg.type === 'success' && <CheckCircle2 size={16} aria-hidden="true" />}
              {statusMsg.text}
            </span>
            <button 
              type="button" 
              onClick={() => setStatusMsg(null)} 
              aria-label="Dismiss message"
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '0 5px', display: 'inline-flex', alignItems: 'center' }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        <div style={{ gridColumn: 'span 2', background: 'rgba(242, 100, 34, 0.05)', border: '1px solid rgba(242, 100, 34, 0.15)', padding: '20px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={22} color="#ffd700" aria-hidden="true" />
            <strong style={{ color: '#fff', fontSize: '0.95rem' }}>Profile Gamification Quests</strong>
          </div>
          <div className="responsive-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', fontSize: '0.8rem', marginTop: '5px' }}>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 15px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(255,255,255,0.03)' }}>
              <span style={{ color: '#aaa', display: 'inline-flex', alignItems: 'center', gap: '8px' }}><PencilLine size={15} aria-hidden="true" /> Add Display Name</span>
              <strong style={{ color: user.nameRewardGiven ? '#46d369' : '#ffd700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                {user.nameRewardGiven
                  ? <><CheckCircle2 size={15} aria-hidden="true" /> Earned +{uiCoinsNameReward}</>
                  : <><Coins size={15} aria-hidden="true" /> +{uiCoinsNameReward} Coin</>}
              </strong>
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 15px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(255,255,255,0.03)' }}>
              <span style={{ color: '#aaa', display: 'inline-flex', alignItems: 'center', gap: '8px' }}><ClipboardList size={15} aria-hidden="true" /> Complete Full Profile</span>
              <strong style={{ color: user.profileRewardGiven ? '#46d369' : '#ffd700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                {user.profileRewardGiven
                  ? <><CheckCircle2 size={15} aria-hidden="true" /> Earned +{uiCoinsProfileReward}</>
                  : <><Coins size={15} aria-hidden="true" /> +{uiCoinsProfileReward} Coins</>}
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
          <input 
            type="tel" 
            name="phone" 
            defaultValue={user.phone || ''} 
            placeholder="e.g. +91 9876543210" 
            pattern="^[\+]?[0-9\s\-\(\)]{10,18}$"
            title="Please enter a valid 10-15 digit mobile number (e.g. +91 9876543210 or 9876543210)"
            aria-invalid={phoneError ? true : undefined}
            onBlur={(e) => {
              const check = validatePhone(e.currentTarget.value);
              setPhoneError(check.isValid ? null : (check.error || 'Please enter a valid phone number.'));
            }}
            onChange={() => { if (phoneError) setPhoneError(null); }}
            style={phoneError ? { ...inputStyle, border: '1px solid #ef4444' } : inputStyle} 
          />
          {phoneError ? (
            <span role="alert" style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: '4px', display: 'block', fontWeight: 600 }}>
              {phoneError}
            </span>
          ) : (
            <span style={{ color: '#777', fontSize: '0.72rem', marginTop: '4px', display: 'block' }}>
              Must be 10–15 digits with optional country code (+91) for WhatsApp updates.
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
          <label style={labelStyle}>Customer GSTIN (Optional — For B2B Tax Invoice)</label>
          <input
            type="text"
            name="gstin"
            defaultValue={user.gstin || ''}
            maxLength={15}
            placeholder="e.g. 29AAECV2657F1Z4 (Leave blank for B2C)"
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
              Provide a valid 15-character Indian GSTIN to receive B2B GST Tax Invoices with GSTIN &amp; State Code.
            </span>
          )}
        </div>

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

        <div style={{ gridColumn: 'span 2', borderTop: '1px solid #1a1a1a', paddingTop: '20px', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '15px' }}>
          {justSaved && (
            <span style={{ color: '#46d369', fontWeight: 800, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={15} aria-hidden="true" /> Saved Successfully!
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
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              {isPending
                ? <><Loader2 size={16} className="spin-icon" aria-hidden="true" /> SAVING MODIFICATIONS...</>
                : justSaved
                  ? <><CheckCircle2 size={16} aria-hidden="true" /> SAVED SUCCESSFULLY!</>
                  : 'SAVE PROFILE MODIFICATIONS'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
