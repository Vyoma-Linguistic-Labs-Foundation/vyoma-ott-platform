"use client";

import { useState, useTransition } from 'react';
import { OFFER_PLAN_KEYS } from '@/lib/offers';
import type { SaveOfferResult } from '@/app/actions/offers';

export interface OfferFormValues {
  id?: string;
  name: string;
  displayText: string;
  code: string;
  razorpayOfferId: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: string;
  cycles: string;
  paymentMethod: 'UPI' | 'CARD' | 'ANY';
  plans: string[];
  eligibility: 'ALL' | 'NEW' | 'FREE';
  startsAt: string; // yyyy-mm-ddThh:mm, India time
  endsAt: string;
  maxRedemptions: string;
  perUserLimit: string;
  active: boolean;
}

export const EMPTY_OFFER: OfferFormValues = {
  name: '', displayText: '', code: '', razorpayOfferId: '', discountType: 'PERCENT', discountValue: '',
  cycles: '1', paymentMethod: 'UPI', plans: [], eligibility: 'ALL', startsAt: '', endsAt: '', maxRedemptions: '', perUserLimit: '1', active: true,
};

const LABELS: Record<string, string> = {
  name: 'Name', code: 'Coupon code', razorpayOfferId: 'Razorpay offer ID', discountType: 'Discount type',
  discountValue: 'Discount', cycles: 'Discounted payments', paymentMethod: 'Payment method', plans: 'Plans', eligibility: 'Who can use it',
  startsAt: 'Starts', endsAt: 'Ends', maxRedemptions: 'Total uses', perUserLimit: 'Uses per customer',
};

const PLAN_LABEL: Record<string, string> = {
  GOLD_MONTHLY: 'Gold monthly', GOLD_YEARLY: 'Gold yearly', PLATINUM_MONTHLY: 'Platinum monthly', PLATINUM_YEARLY: 'Platinum yearly',
};

export default function OfferForm({ initial, save, onDone }: {
  initial: OfferFormValues;
  save: (fd: FormData) => Promise<SaveOfferResult>;
  onDone?: () => void;
}) {
  const [v, setV] = useState<OfferFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const set = <K extends keyof OfferFormValues>(k: K, value: OfferFormValues[K]) => {
    setV((s) => ({ ...s, [k]: value }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const fd = new FormData();
    if (v.id) fd.set('id', v.id);
    (['name', 'displayText', 'code', 'razorpayOfferId', 'discountType', 'discountValue', 'cycles', 'paymentMethod', 'eligibility', 'startsAt', 'endsAt', 'maxRedemptions', 'perUserLimit'] as const)
      .forEach((k) => fd.set(k, String(v[k])));
    v.plans.forEach((p) => fd.append('plans', p));
    if (v.active) fd.set('active', 'on');
    start(async () => {
      const res = await save(fd);
      if (res.ok) {
        setNotice({ ok: true, text: res.message });
        if (!v.id) setV(EMPTY_OFFER);
        onDone?.();
      } else {
        setErrors(res.errors || {});
        setNotice({ ok: false, text: res.message });
      }
    });
  }

  const label: React.CSSProperties = { display: 'block', color: '#aaa', fontSize: '0.78rem', marginBottom: 5 };
  const hint: React.CSSProperties = { color: '#777', fontSize: '0.72rem', marginTop: 4 };
  const input = (k: string): React.CSSProperties => ({
    width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '9px 10px', background: '#000', color: '#fff', borderRadius: 6,
    border: `1px solid ${errors[k] ? '#ff4d4f' : '#333'}`,
  });
  const err = (k: string) => errors[k] ? <div style={{ color: '#ff6b6b', fontSize: '0.75rem', marginTop: 4 }}>{errors[k]}</div> : null;
  const errorList = Object.entries(errors);

  return (
    <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {errorList.length > 0 && (
        <div role="alert" style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(255,77,79,0.1)', border: '1px solid rgba(255,77,79,0.35)', color: '#ffb3b3', fontSize: '0.85rem' }}>
          <strong>Please fix {errorList.length === 1 ? 'this field' : `these ${errorList.length} fields`}:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{errorList.map(([k, m]) => <li key={k}>{LABELS[k] || k}: {m}</li>)}</ul>
        </div>
      )}

      <div>
        <label style={label} htmlFor="offer-name">Name *</label>
        <input id="offer-name" style={input('name')} value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="Diwali 2026" />
        {err('name')}
      </div>
      <div>
        <label style={label} htmlFor="offer-display">Text shown to customers</label>
        <input id="offer-display" style={input('displayText')} value={v.displayText} onChange={(e) => set('displayText', e.target.value)} placeholder="Diwali offer: 20% off your first 3 months" />
      </div>
      <div>
        <label style={label} htmlFor="offer-code">Coupon code</label>
        <input id="offer-code" style={{ ...input('code'), textTransform: 'uppercase', fontFamily: 'monospace' }} value={v.code} onChange={(e) => set('code', e.target.value.toUpperCase().replace(/\s+/g, ''))} placeholder="DIWALI20" />
        <div style={hint}>Leave empty to apply it automatically to everyone who qualifies (e.g. a festival sale).</div>
        {err('code')}
      </div>
      <div>
        <label style={label} htmlFor="offer-rzp">Razorpay offer ID *</label>
        <input id="offer-rzp" style={{ ...input('razorpayOfferId'), fontFamily: 'monospace' }} value={v.razorpayOfferId} onChange={(e) => set('razorpayOfferId', e.target.value.trim())} placeholder="offer_..." />
        <div style={hint}>Create the offer first in Razorpay Dashboard → Offers → Offers on Subscriptions, with the <strong>same</strong> discount and number of cycles as below, then paste its ID here.</div>
        {err('razorpayOfferId')}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        <div>
          <label style={label} htmlFor="offer-type">Discount type *</label>
          <select id="offer-type" style={input('discountType')} value={v.discountType} onChange={(e) => set('discountType', e.target.value as any)}>
            <option value="PERCENT">Percentage</option>
            <option value="FLAT">Flat ₹ amount</option>
          </select>
        </div>
        <div>
          <label style={label} htmlFor="offer-value">{v.discountType === 'FLAT' ? 'Amount off (₹) *' : 'Percent off *'}</label>
          <input id="offer-value" type="number" min="0" step="0.01" style={input('discountValue')} value={v.discountValue} onChange={(e) => set('discountValue', e.target.value)} placeholder={v.discountType === 'FLAT' ? '50' : '10'} />
          {err('discountValue')}
        </div>
        <div>
          <label style={label} htmlFor="offer-cycles">Discounted payments *</label>
          <input id="offer-cycles" type="number" min="1" step="1" style={input('cycles')} value={v.cycles} onChange={(e) => set('cycles', e.target.value)} />
          {err('cycles')}
        </div>
      </div>
      <div style={{ ...hint, marginTop: -6 }}>After the discounted payments, auto-pay continues at the normal plan price. The mandate is always for the normal price.</div>

      <div>
        <label style={label} htmlFor="offer-method">Payment method (same as Razorpay&apos;s &quot;Applicable On&quot;)</label>
        <select id="offer-method" style={input('paymentMethod')} value={v.paymentMethod} onChange={(e) => set('paymentMethod', e.target.value as any)}>
          <option value="UPI">UPI only</option>
          <option value="CARD">Cards only</option>
          <option value="ANY">UPI and cards</option>
        </select>
        <div style={hint}>Customers are told which method to use. If they pay another way, Razorpay refuses the payment (when the offer is set to &quot;Do not allow&quot; on failure).</div>
        {err('paymentMethod')}
      </div>

      <fieldset style={{ border: `1px solid ${errors.plans ? '#ff4d4f' : '#333'}`, borderRadius: 6, padding: '8px 12px' }}>
        <legend style={{ ...label, padding: '0 4px', marginBottom: 0 }}>Plans (none ticked = all plans)</legend>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {OFFER_PLAN_KEYS.map((p) => (
            <label key={p} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.85rem', color: '#ddd' }}>
              <input type="checkbox" checked={v.plans.includes(p)} onChange={(e) => set('plans', e.target.checked ? [...v.plans, p] : v.plans.filter((x) => x !== p))} />
              {PLAN_LABEL[p]}
            </label>
          ))}
        </div>
        {err('plans')}
      </fieldset>

      <div>
        <label style={label} htmlFor="offer-elig">Who can use it</label>
        <select id="offer-elig" style={input('eligibility')} value={v.eligibility} onChange={(e) => set('eligibility', e.target.value as any)}>
          <option value="ALL">Everyone (new subscriptions)</option>
          <option value="NEW">First-time subscribers only</option>
          <option value="FREE">Members currently on Free</option>
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
        <div>
          <label style={label} htmlFor="offer-start">Starts (India time)</label>
          <input id="offer-start" type="datetime-local" style={input('startsAt')} value={v.startsAt} onChange={(e) => set('startsAt', e.target.value)} />
          {err('startsAt')}
        </div>
        <div>
          <label style={label} htmlFor="offer-end">Ends (India time)</label>
          <input id="offer-end" type="datetime-local" style={input('endsAt')} value={v.endsAt} onChange={(e) => set('endsAt', e.target.value)} />
          {err('endsAt')}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
        <div>
          <label style={label} htmlFor="offer-max">Total uses</label>
          <input id="offer-max" type="number" min="1" step="1" style={input('maxRedemptions')} value={v.maxRedemptions} onChange={(e) => set('maxRedemptions', e.target.value)} placeholder="Unlimited" />
          {err('maxRedemptions')}
        </div>
        <div>
          <label style={label} htmlFor="offer-peruser">Uses per customer</label>
          <input id="offer-peruser" type="number" min="1" step="1" style={input('perUserLimit')} value={v.perUserLimit} onChange={(e) => set('perUserLimit', e.target.value)} />
          {err('perUserLimit')}
        </div>
      </div>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#ddd', fontSize: '0.9rem' }}>
        <input type="checkbox" checked={v.active} onChange={(e) => set('active', e.target.checked)} /> Active
      </label>

      {notice && (
        <div role="status" style={{ fontSize: '0.85rem', color: notice.ok ? '#4ade80' : '#ffb3b3' }}>{notice.text}</div>
      )}
      <button type="submit" disabled={pending} style={{ padding: '11px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 800, cursor: pending ? 'wait' : 'pointer' }}>
        {pending ? 'Saving…' : v.id ? 'Save changes' : 'Create offer'}
      </button>
    </form>
  );
}
