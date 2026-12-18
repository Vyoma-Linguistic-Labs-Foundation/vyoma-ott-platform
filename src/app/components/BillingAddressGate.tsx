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
  address?: string | null;
  zipCode?: string | null;
};

type Props = {
  /** INR asks for an Indian state; USD asks for a country outside India. */
  currency: 'INR' | 'USD' | string;
  /** The billing address saved in the customer's profile. */
  initialAddress?: BillingAddressSeed | null;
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

const primaryButton = (busy: boolean) =>
  ({
    width: '100%',
    padding: '13px',
    borderRadius: '10px',
    border: 'none',
    background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
    color: '#fff',
    fontWeight: 900,
    fontSize: '0.92rem',
    cursor: busy ? 'wait' : 'pointer',
  }) as const;

const linkButton = {
  background: 'none',
  border: 'none',
  color: '#f26422',
  fontWeight: 800,
  cursor: 'pointer',
  padding: '6px 0',
  fontSize: '0.85rem',
} as const;

const clean = (v?: string | null) => (v || '').replace(/\s+/g, ' ').trim();

/**
 * Mandatory billing address step shown before every payment button.
 * The invoice's GST Place of Supply is taken from the profile address this saves, so the customer
 * has to confirm their saved address (or enter / correct it) before they can pay.
 * Nothing here is guessed from the IP address or device location.
 */
export default function BillingAddressGate({ currency, initialAddress, onConfirmedChange, children }: Props) {
  const mode: 'INR' | 'USD' = String(currency).toUpperCase() === 'USD' ? 'USD' : 'INR';

  // Saved profile values
  const savedState = findGstState(initialAddress?.stateCode || initialAddress?.state || '');
  const savedStateCode = savedState && savedState.code !== '96' ? savedState.code : '';
  const savedCountryRaw = clean(initialAddress?.country).toUpperCase();
  const savedCountry = COUNTRY_OPTIONS.some((c) => c.iso === savedCountryRaw) ? savedCountryRaw : '';
  const savedCity = clean(initialAddress?.city);
  const savedStreet = clean(initialAddress?.address);
  const savedZip = clean(initialAddress?.zipCode);

  // What the customer typed/picked; null means "not touched", so the saved value is used.
  const [stateEdit, setStateCode] = useState<string | null>(null);
  const [countryEdit, setCountry] = useState<string | null>(null);
  const [cityEdit, setCity] = useState<string | null>(null);
  const [streetEdit, setStreet] = useState<string | null>(null);
  const [zipEdit, setZip] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmedFor, setConfirmedFor] = useState<'INR' | 'USD' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stateCode = stateEdit ?? savedStateCode;
  const country = countryEdit ?? savedCountry;
  const city = cityEdit ?? savedCity;
  const street = streetEdit ?? savedStreet;
  const zip = zipEdit ?? savedZip;

  const confirmed = confirmedFor === mode;
  const savedIsUsable = Boolean(savedCity && (mode === 'INR' ? savedStateCode : savedCountry));
  const showSavedCard = savedIsUsable && !editing && !confirmed;

  useEffect(() => {
    onConfirmedChange?.(confirmed);
  }, [confirmed, onConfirmedChange]);

  const regionName = (code: string, iso: string) =>
    mode === 'INR'
      ? STATE_OPTIONS.find((st) => st.code === code)?.name || ''
      : COUNTRY_OPTIONS.find((c) => c.iso === iso)?.name || '';

  const formatAddress = (parts: { street: string; city: string; code: string; iso: string; zip: string }) => {
    const region = regionName(parts.code, parts.iso);
    const regionWithZip = parts.zip ? `${region} – ${parts.zip}` : region;
    return [parts.street, parts.city, regionWithZip].map((p) => clean(p)).filter(Boolean).join(', ');
  };

  const save = async (values: { stateCode: string; country: string; city: string; street: string; zip: string }) => {
    setError(null);
    if (mode === 'INR' && !values.stateCode) return setError('Please select your state.');
    if (mode === 'USD' && !values.country) return setError('Please select your country.');
    if (clean(values.city).length < 2) return setError('Please enter your city.');
    setSaving(true);
    try {
      const res = await saveCheckoutBillingAddress({
        country: mode === 'INR' ? 'IN' : values.country,
        stateCode: mode === 'INR' ? values.stateCode : null,
        city: values.city,
        address: values.street,
        zipCode: values.zip,
      });
      if (res.success) {
        setConfirmedFor(mode);
        setEditing(false);
      } else {
        setError(res.error);
        setEditing(true);
      }
    } catch {
      setError('Could not save your address. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const useSaved = () =>
    save({ stateCode: savedStateCode, country: savedCountry, city: savedCity, street: savedStreet, zip: savedZip });
  const useForm = () => save({ stateCode, country, city, street, zip });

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.92rem', marginBottom: '10px' }}>
          <MapPin size={16} color={confirmed ? '#46d369' : '#f26422'} />
          <span>
            Billing address{!confirmed && <span style={{ color: '#f87171' }}> *</span>}
          </span>
        </div>

        {confirmed ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.88rem', color: '#cbd5e1' }}>
            <span>{formatAddress({ street, city, code: stateCode, iso: country, zip })}</span>
            <button type="button" onClick={() => { setConfirmedFor(null); setEditing(true); }} style={linkButton}>
              Change
            </button>
          </div>
        ) : showSavedCard ? (
          <>
            <div style={{ fontSize: '0.92rem', color: '#e2e8f0', lineHeight: 1.5, padding: '12px', borderRadius: '10px', background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {formatAddress({ street: savedStreet, city: savedCity, code: savedStateCode, iso: savedCountry, zip: savedZip })}
            </div>
            {error && (
              <div role="alert" style={{ marginTop: '10px', color: '#f87171', fontSize: '0.84rem', fontWeight: 700 }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px', alignItems: 'center' }}>
              <button type="button" disabled={saving} onClick={useSaved} style={{ ...primaryButton(saving), flex: 1 }}>
                {saving ? 'Saving…' : 'Use this address & continue to payment'}
              </button>
              <button type="button" onClick={() => setEditing(true)} style={{ ...linkButton, padding: '6px 10px' }}>
                Edit
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>
                Street address (optional)
                <input
                  type="text"
                  value={street}
                  onChange={(e) => { setStreet(e.target.value); setError(null); }}
                  placeholder="House / Flat, Street, Area"
                  maxLength={200}
                  autoComplete="street-address"
                  style={fieldStyle}
                />
              </label>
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
                {mode === 'INR' ? 'PIN code (optional)' : 'Postal code (optional)'}
                <input
                  type="text"
                  value={zip}
                  onChange={(e) => { setZip(e.target.value); setError(null); }}
                  placeholder={mode === 'INR' ? 'e.g. 560011' : 'e.g. 95112'}
                  maxLength={12}
                  inputMode={mode === 'INR' ? 'numeric' : 'text'}
                  autoComplete="postal-code"
                  style={fieldStyle}
                />
              </label>
            </div>
            {error && (
              <div role="alert" style={{ marginTop: '10px', color: '#f87171', fontSize: '0.84rem', fontWeight: 700 }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px', alignItems: 'center' }}>
              <button type="button" disabled={saving} onClick={useForm} style={{ ...primaryButton(saving), flex: 1 }}>
                {saving ? 'Saving…' : 'Confirm address & continue to payment'}
              </button>
              {savedIsUsable && editing && (
                <button type="button" onClick={() => { setEditing(false); setError(null); }} style={{ ...linkButton, padding: '6px 10px' }}>
                  Cancel
                </button>
              )}
            </div>
            <div style={{ marginTop: '8px', fontSize: '0.75rem', color: '#64748b' }}>
              Used for your GST invoice and saved to your profile.
            </div>
          </>
        )}
      </div>

      {confirmed && children}
    </>
  );
}
