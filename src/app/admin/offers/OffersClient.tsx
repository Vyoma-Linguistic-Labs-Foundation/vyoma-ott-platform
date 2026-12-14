"use client";

import { useState, useTransition } from 'react';
import OfferForm, { EMPTY_OFFER, type OfferFormValues } from './OfferForm';
import { saveOffer, setOfferActive } from '@/app/actions/offers';
import { describeOfferDiscount, parseOfferPlans } from '@/lib/offers';

export interface OfferRow {
  id: string;
  name: string;
  displayText: string | null;
  code: string | null;
  razorpayOfferId: string;
  discountType: string;
  discountValue: number;
  cycles: number;
  paymentMethod: string;
  plans: string;
  eligibility: string;
  startsAt: string | null; // ISO
  endsAt: string | null;
  maxRedemptions: number | null;
  perUserLimit: number;
  active: boolean;
  redeemed: number;
  pending: number;
  discountGiven: number; // INR: (list - discounted) x cycles over redeemed subscriptions
}

/** ISO -> "yyyy-mm-ddThh:mm" in India time, for datetime-local inputs */
function toIstInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

function fmtIst(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function stateOf(o: OfferRow, now: number): { label: string; color: string } {
  if (!o.active) return { label: 'Off', color: '#888' };
  if (o.startsAt && new Date(o.startsAt).getTime() > now) return { label: 'Scheduled', color: '#60a5fa' };
  if (o.endsAt && new Date(o.endsAt).getTime() < now) return { label: 'Ended', color: '#f59e0b' };
  if (o.maxRedemptions != null && o.redeemed >= o.maxRedemptions) return { label: 'Used up', color: '#f59e0b' };
  return { label: 'Live', color: '#4ade80' };
}

export default function OffersClient({ offers, nowMs }: { offers: OfferRow[]; nowMs: number }) {
  const [editing, setEditing] = useState<OfferFormValues | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pending, start] = useTransition();

  const edit = (o: OfferRow) => {
    setEditing({
      id: o.id, name: o.name, displayText: o.displayText || '', code: o.code || '', razorpayOfferId: o.razorpayOfferId,
      discountType: o.discountType === 'FLAT' ? 'FLAT' : 'PERCENT', discountValue: String(o.discountValue), cycles: String(o.cycles),
      paymentMethod: (['UPI', 'CARD', 'ANY'].includes(o.paymentMethod) ? o.paymentMethod : 'UPI') as any,
      plans: parseOfferPlans(o.plans), eligibility: (['ALL', 'NEW', 'FREE'].includes(o.eligibility) ? o.eligibility : 'ALL') as any,
      startsAt: toIstInput(o.startsAt), endsAt: toIstInput(o.endsAt), maxRedemptions: o.maxRedemptions == null ? '' : String(o.maxRedemptions),
      perUserLimit: String(o.perUserLimit), active: o.active,
    });
    setFormKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const card: React.CSSProperties = { background: 'var(--card-bg)', padding: 22, borderRadius: 12, border: '1px solid rgba(255,255,255,0.05)' };
  const th: React.CSSProperties = { textAlign: 'left', padding: '10px 8px', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: 1 };
  const td: React.CSSProperties = { padding: '10px 8px', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '0.85rem', verticalAlign: 'top' };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) 2fr', gap: 24, alignItems: 'start' }}>
      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontWeight: 800 }}>{editing ? 'Edit offer' : 'New offer'}</h3>
          {editing && (
            <button type="button" onClick={() => { setEditing(null); setFormKey((k) => k + 1); }} style={{ background: 'none', border: '1px solid #444', color: '#ccc', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}>
              Cancel edit
            </button>
          )}
        </div>
        <OfferForm key={formKey} initial={editing || EMPTY_OFFER} save={saveOffer} onDone={() => { if (editing) { setEditing(null); setFormKey((k) => k + 1); } }} />
      </div>

      <div style={card}>
        <h3 style={{ marginTop: 0, fontWeight: 800 }}>Offers ({offers.length})</h3>
        {offers.length === 0 ? (
          <p style={{ color: '#888' }}>No offers yet. Create the offer in Razorpay first, then add it here.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={th}>Offer</th><th style={th}>Discount</th><th style={th}>Plans / who</th>
                  <th style={th}>Dates (IST)</th><th style={th}>Used</th><th style={th}>State</th><th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => {
                  const st = stateOf(o, nowMs);
                  const plans = parseOfferPlans(o.plans);
                  return (
                    <tr key={o.id}>
                      <td style={td}>
                        <div style={{ fontWeight: 700 }}>{o.name}</div>
                        <div style={{ fontFamily: 'monospace', color: o.code ? '#fbbf24' : '#888', fontSize: '0.8rem' }}>{o.code || 'automatic'}</div>
                        <div style={{ fontFamily: 'monospace', color: '#666', fontSize: '0.72rem' }}>{o.razorpayOfferId}</div>
                      </td>
                      <td style={td}>{describeOfferDiscount(o)}</td>
                      <td style={td}>
                        <div>{plans.length ? plans.map((p) => p.replace('_', ' ').toLowerCase()).join(', ') : 'all plans'}</div>
                        <div style={{ color: '#888', fontSize: '0.78rem' }}>{o.eligibility === 'NEW' ? 'first-time subscribers' : o.eligibility === 'FREE' ? 'Free members' : 'everyone'}</div>
                      </td>
                      <td style={td}>
                        <div>{fmtIst(o.startsAt)}</div>
                        <div style={{ color: '#888' }}>to {fmtIst(o.endsAt)}</div>
                      </td>
                      <td style={td}>
                        <div>{o.redeemed}{o.maxRedemptions != null ? ` / ${o.maxRedemptions}` : ''}</div>
                        {o.pending > 0 && <div style={{ color: '#888', fontSize: '0.75rem' }}>{o.pending} started, not paid</div>}
                        {o.discountGiven > 0 && <div style={{ color: '#888', fontSize: '0.75rem' }}>up to ₹{o.discountGiven.toLocaleString('en-IN')} discount</div>}
                      </td>
                      <td style={td}><span style={{ color: st.color, fontWeight: 700 }}>{st.label}</span></td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>
                        <button type="button" onClick={() => edit(o)} style={{ background: 'none', border: '1px solid #444', color: '#ddd', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', marginRight: 6 }}>Edit</button>
                        <button type="button" disabled={pending} onClick={() => start(() => setOfferActive(o.id, !o.active))} style={{ background: 'none', border: `1px solid ${o.active ? '#f87171' : '#4ade80'}`, color: o.active ? '#f87171' : '#4ade80', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}>
                          {o.active ? 'Switch off' : 'Switch on'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p style={{ color: '#777', fontSize: '0.78rem', marginTop: 16 }}>
          Switching an offer off here stops new customers getting it. Customers who already subscribed with it keep their discounted payments.
          To stop it at Razorpay too, disable it in Razorpay Dashboard → Offers.
        </p>
      </div>
    </div>
  );
}
