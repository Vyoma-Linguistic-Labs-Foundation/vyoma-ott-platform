'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { MapPin } from 'lucide-react';
import { INDIAN_GST_STATES, findGstState } from '@/lib/invoice';
import { COUNTRY_DIAL_CODES } from '@/lib/country-codes';
import { saveCheckoutBillingAddress } from '@/app/actions/billing-address';

export type BillingAddressSeed = {
  country?: string | null;
  state?: string | null;
  stateCode?: string | null;
  city?: string | null;
};

type Props = {
  /** INR asks for an Indian state; USD asks for a country outside India. */
  currency: 'INR' | 'USD' | string;
  /** The customer's saved profile address, used to pre-fill the form. */
  initialAddress?: BillingAddressSeed | null;
  /** Optional location hint (e.g. browser geolocation), used only for fields the profile leaves blank. */
  geoHint?: { country?: string; state?: string; city?: string } | null;
  /** Called whenever the address becomes confirmed / unconfirmed for the current currency. */
  onConfirmedChange?: (confirmed: boolean) => void;
  /** The payment button. Rendered only after the address is confirmed. */
  children?: ReactNode;
};

const STATE_OPTIONS = INDIAN_GST_STATES.filter((st) => st.code !== '96');
const COUNTRY_OPTIONS = COUNTRY_DIAL_CODES.filter((c) => c.iso !== 'IN');

const fieldStyle = {
  padding: '12px',
  borderRadius: '10px',
  border: '1px solid rgba(255,255,255,0.15)',
  background: '#0b1324',
  color: '#fff',
  fontSize: '1rem', // 16px: stops iPhone Safari zooming into the field
  width: '100%',
} as const;

const labelStyle = { display: 'grid', gap: '6px', fontSize: '0.8rem', color: '#94a3b8' } as const;

/**
 * Mandatory billing address step shown before every payment button.
 * The invoice's GST Place of Supply is taken from the profile address this saves, so the
 * customer has to confirm (or correct) their state / country before they can pay.
 */
export default function BillingAddressGate({ currency, initialAddress, geoHint, onConfirmedChange, children }: Props) {
  const mode: 'INR' | 'USD' = String(currency).toUpperCase() === 'USD' ? 'USD' : 'INR';
  // What the customer typed/picked; null means "not touched yet", so the pre-filled value is shown.
  const [stateEdit, setStateCode] = useState<string | null>(null);
  const [countryEdit, setCountry] = useState<string | null>(null);
  const [cityEdit, setCity] = useState<string | null>(null);
  const [confirmedFor, setConfirmedFor] = useState<'INR' | 'USD' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = confirmedFor === mode;

  // Pre-fill from the profile first, then from the location hint.
  const profileState = findGstState(initialAddress?.stateCode || initialAddress?.state || '');
  const hintCountry = (geoHint?.country || '').toUpperCase();
  const hintState = !hintCountry || hintCountry === 'IN' ? findGstState(geoHint?.state || '') : null;
  const seedState = [profileState, hintState].find((st) => st && st.code !== '96')?.code || '';
  const profileCountry = (initialAddress?.country || '').toUpperCase();
  const seedCountry =
    [profileCountry, hintCountry].find((c) => c && c !== 'IN' && COUNTRY_OPTIONS.some((x) => x.iso === c)) || '';
  const seedCity = (initialAddress?.city || geoHint?.city || '').trim();

  const stateCode = stateEdit ?? seedState;
  const country = countryEdit ?? seedCountry;
  const city = cityEdit ?? seedCity;

  useEffect(() => {
    onConfirmedChange?.(confirmed);
  }, [confirmed, onConfirmedChange]);

  const handleConfirm = async () => {
    setError(null);
    if (mode === 'INR' && !stateCode) return setError('Please select your state.');
    if (mode === 'USD' && !country) return setError('Please select your country.');
    if (city.trim().length < 2) return setError('Please enter your city.');
    setSaving(true);
    try {
      const res = await saveCheckoutBillingAddress({
        country: mode === 'INR' ? 'IN' : country,
        stateCode: mode === 'INR' ? stateCode : null,
        city,
      });
      if (res.success) setConfirmedFor(mode);
      else setError(res.error);
    } catch {
      setError('Could not save your address. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const regionLabel =
    mode === 'INR'
      ? STATE_OPTIONS.find((st) => st.code === stateCode)?.name
      : COUNTRY_OPTIONS.find((c) => c.iso === country)?.name;

  return (
    <>
      <div
        style={{
          background: 'rgba(255,255,255,0.03)',
          border: confirmed ? '1px solid rgba(70,211,105,0.35)' : '1px solid rgba(242,100,34,0.35)',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '18px',
          textAlign: 'left',
          color: '#fff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.92rem', marginBottom: confirmed ? '6px' : '12px' }}>
          <MapPin size={16} color={confirmed ? '#46d369' : '#f26422'} />
          <span>
            Billing address{!confirmed && <span style={{ color: '#f87171' }}> *</span>}
          </span>
        </div>

        {confirmed ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.88rem', color: '#cbd5e1' }}>
            <span>
              {city.trim()}, {regionLabel}
            </span>
            <button
              type="button"
              onClick={() => setConfirmedFor(null)}
              style={{ background: 'none', border: 'none', color: '#f26422', fontWeight: 800, cursor: 'pointer', padding: '6px 0', fontSize: '0.85rem' }}
            >
              Change
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {mode === 'INR' ? (
                <label style={labelStyle}>
                  State / UT
                  <select
                    value={stateCode}
                    onChange={(e) => { setStateCode(e.target.value); setError(null); }}
                    required
                    autoComplete="address-level1"
                    style={fieldStyle}
                  >
                    <option value="">Select your state…</option>
                    {STATE_OPTIONS.map((st) => (
                      <option key={st.code} value={st.code}>{st.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label style={labelStyle}>
                  Country
                  <select
                    value={country}
                    onChange={(e) => { setCountry(e.target.value); setError(null); }}
                    required
                    autoComplete="country"
                    style={fieldStyle}
                  >
                    <option value="">Select your country…</option>
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.iso} value={c.iso}>{c.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <label style={labelStyle}>
                City
                <input
                  type="text"
                  value={city}
                  onChange={(e) => { setCity(e.target.value); setError(null); }}
                  placeholder={mode === 'INR' ? 'e.g. Bengaluru' : 'e.g. San Jose'}
                  maxLength={80}
                  required
                  autoComplete="address-level2"
                  style={fieldStyle}
                />
              </label>
            </div>
            {error && (
              <div role="alert" style={{ marginTop: '10px', color: '#f87171', fontSize: '0.84rem', fontWeight: 700 }}>
                {error}
              </div>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              style={{
                marginTop: '12px',
                width: '100%',
                padding: '13px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                fontWeight: 900,
                fontSize: '0.92rem',
                cursor: saving ? 'wait' : 'pointer',
              }}
            >
              {saving ? 'Saving…' : 'Confirm address & continue to payment'}
            </button>
            <div style={{ marginTop: '8px', fontSize: '0.75rem', color: '#64748b' }}>
              Used for your GST invoice. You can update it later in your profile.
            </div>
          </>
        )}
      </div>

      {confirmed && children}
    </>
  );
}
