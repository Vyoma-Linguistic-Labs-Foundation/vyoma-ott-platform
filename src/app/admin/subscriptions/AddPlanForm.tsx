"use client";

import { useState, useTransition } from 'react';
import { validatePlanForm, PLAN_INTERVALS, type PlanFormErrors, type PlanFormValues } from '@/lib/plan-form';

const LABELS: Record<keyof PlanFormValues, string> = { name: 'Plan name', interval: 'Billing cycle', priceINR: 'Domestic (INR ₹)', priceUSD: 'Abroad (USD $)' };

/**
 * Add-plan form that lists every missing or wrong field at once (the browser's own validation only
 * showed the first one). The server checks the same rules again.
 */
export default function AddPlanForm({ addPlan }: { addPlan: (fd: FormData) => Promise<{ ok: boolean; errors?: PlanFormErrors; message?: string }> }) {
  const [values, setValues] = useState<PlanFormValues>({ name: '', interval: 'MONTHLY', priceINR: '', priceUSD: '' });
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const set = (k: keyof PlanFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setValues(v => ({ ...v, [k]: e.target.value }));
    if (errors[k]) setErrors(er => ({ ...er, [k]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const found = validatePlanForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const fd = new FormData();
    Object.entries(values).forEach(([k, v]) => fd.set(k, v));
    start(async () => {
      const res = await addPlan(fd);
      if (res.ok) {
        setValues({ name: '', interval: 'MONTHLY', priceINR: '', priceUSD: '' });
        setNotice({ ok: true, text: res.message || 'Plan created.' });
      } else {
        setErrors(res.errors || {});
        setNotice({ ok: false, text: res.message || 'Please fix the highlighted fields.' });
      }
    });
  }

  const errorList = Object.entries(errors).filter(([, m]) => m) as [keyof PlanFormValues, string][];
  const input = (k: keyof PlanFormValues): React.CSSProperties => ({
    width: '100%', padding: '10px', background: '#000', borderRadius: '5px', color: '#fff', height: '42px',
    border: `1px solid ${errors[k] ? '#ff4d4f' : '#333'}`,
  });
  const label: React.CSSProperties = { display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '5px' };
  const err: React.CSSProperties = { color: '#ff6b6b', fontSize: '0.75rem', marginTop: 4 };

  return (
    <form onSubmit={submit} noValidate>
      {errorList.length > 0 && (
        <div role="alert" style={{ marginBottom: 15, padding: '10px 14px', borderRadius: 8, background: 'rgba(255,77,79,0.1)', border: '1px solid rgba(255,77,79,0.35)', color: '#ffb3b3', fontSize: '0.85rem' }}>
          <strong>Please fix {errorList.length === 1 ? 'this field' : `these ${errorList.length} fields`}:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {errorList.map(([k, m]) => <li key={k}>{LABELS[k]}: {m}</li>)}
          </ul>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr)) auto', gap: '15px', alignItems: 'flex-start' }}>
        <div>
          <label htmlFor="plan-name" style={label}>Plan Name * (e.g. MEMBERSHIP, GOLD, BASIC)</label>
          <input id="plan-name" type="text" value={values.name} onChange={set('name')} placeholder="MEMBERSHIP" aria-invalid={!!errors.name} style={{ ...input('name'), fontWeight: 'bold' }} />
          {errors.name && <div style={err}>{errors.name}</div>}
        </div>
        <div>
          <label htmlFor="plan-interval" style={label}>Billing Cycle *</label>
          <select id="plan-interval" value={values.interval} onChange={set('interval')} aria-invalid={!!errors.interval} style={{ ...input('interval'), fontWeight: 'bold' }}>
            {PLAN_INTERVALS.map(i => <option key={i} value={i}>{i.charAt(0) + i.slice(1).toLowerCase()}</option>)}
          </select>
          {errors.interval && <div style={err}>{errors.interval}</div>}
        </div>
        <div>
          <label htmlFor="plan-inr" style={label}>Domestic (INR ₹) *</label>
          <input id="plan-inr" type="number" step="0.01" min="0" value={values.priceINR} onChange={set('priceINR')} placeholder="299" aria-invalid={!!errors.priceINR} style={input('priceINR')} />
          {errors.priceINR && <div style={err}>{errors.priceINR}</div>}
        </div>
        <div>
          <label htmlFor="plan-usd" style={label}>Abroad (USD $) *</label>
          <input id="plan-usd" type="number" step="0.01" min="0" value={values.priceUSD} onChange={set('priceUSD')} placeholder="9.99" aria-invalid={!!errors.priceUSD} style={input('priceUSD')} />
          {errors.priceUSD && <div style={err}>{errors.priceUSD}</div>}
        </div>
        <button type="submit" disabled={pending} style={{ marginTop: 22, background: '#f26422', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: pending ? 'wait' : 'pointer', fontWeight: 'bold', height: '42px' }}>
          {pending ? 'Creating…' : 'Create Plan'}
        </button>
      </div>
      {notice && <div role="status" style={{ marginTop: 12, fontSize: '0.85rem', color: notice.ok ? '#46d369' : '#ff6b6b' }}>{notice.text}</div>}
    </form>
  );
}
