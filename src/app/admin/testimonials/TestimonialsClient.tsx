"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clampTestimonialRating, type AdminTestimonialDTO, type TestimonialStatus } from '@/lib/testimonials';
import EmojiIcon from '@/app/components/EmojiIcon';

interface TestimonialsClientProps {
  testimonials: AdminTestimonialDTO[];
  initialError?: string | null;
}

export default function TestimonialsClient({ testimonials, initialError = null }: TestimonialsClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<AdminTestimonialDTO[]>(testimonials);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    initialError ? { type: 'error', text: initialError } : null
  );

  useEffect(() => {
    setItems(testimonials);
  }, [testimonials]);

  async function handleStatus(id: string, status: TestimonialStatus) {
    setBusyId(id);
    setLoading(true);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/testimonials', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res?.success) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? (res.testimonial ? res.testimonial : { ...item, status }) : item
          )
        );
        setNotice({ type: 'success', text: `Testimonial updated to ${status}.` });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Failed to update status.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to update status.' });
    } finally {
      setBusyId(null);
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setLoading(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/testimonials?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const res = await response.json().catch(() => ({}));
      setPendingDeleteId(null);
      if (response.ok && res?.success) {
        setItems((prev) => prev.filter((item) => item.id !== id));
        setNotice({ type: 'success', text: 'Testimonial deleted.' });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Failed to delete testimonial.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to delete testimonial.' });
    } finally {
      setBusyId(null);
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setLoading(true);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/testimonials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fd.get('name'),
          role: fd.get('role'),
          content: fd.get('content'),
          rating: fd.get('rating'),
          status: fd.get('status'),
        }),
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res?.success) {
        form.reset();
        setIsAdding(false);
        if (res.testimonial) {
          setItems((prev) => [res.testimonial, ...prev]);
        }
        setNotice({ type: 'success', text: 'Testimonial added.' });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Failed to save testimonial.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to save testimonial.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {notice && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '8px',
            background: notice.type === 'success' ? 'rgba(70, 211, 105, 0.12)' : 'rgba(255, 77, 79, 0.12)',
            border: `1px solid ${notice.type === 'success' ? 'rgba(70, 211, 105, 0.4)' : 'rgba(255, 77, 79, 0.4)'}`,
            color: notice.type === 'success' ? '#46d369' : '#ff4d4f',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}
        >
          <span>{notice.text}</span>
          <button aria-label="Close"
            type="button"
            onClick={() => setNotice(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 900 }}
          >
            <EmojiIcon char="✕" />
          </button>
        </div>
      )}

      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontWeight: 'bold' }}
        >
          {isAdding ? 'Cancel' : '+ Add Testimonial Manually'}
        </button>
      </div>

      {isAdding && (
        <form
          onSubmit={handleCreate}
          style={{
            background: '#111',
            padding: '20px',
            borderRadius: '12px',
            marginBottom: '30px',
            border: '1px solid #333',
          }}
        >
          <h3 style={{ marginTop: 0, marginBottom: '15px' }}>Upload New Testimonial</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
            <input
              name="name"
              placeholder="Author Name"
              required
              className="form-input"
              style={{
                width: '100%',
                padding: '10px',
                background: '#222',
                border: '1px solid #444',
                color: 'white',
                borderRadius: '6px',
              }}
            />
            <input
              name="role"
              placeholder="Role (e.g., Student)"
              className="form-input"
              style={{
                width: '100%',
                padding: '10px',
                background: '#222',
                border: '1px solid #444',
                color: 'white',
                borderRadius: '6px',
              }}
            />
          </div>
          <textarea
            name="content"
            placeholder="Testimonial Content..."
            required
            rows={4}
            style={{
              width: '100%',
              padding: '10px',
              background: '#222',
              border: '1px solid #444',
              color: 'white',
              borderRadius: '6px',
              marginBottom: '15px',
            }}
          />
          <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
            <label>Rating:</label>
            <input
              type="number"
              name="rating"
              min="1"
              max="5"
              defaultValue="5"
              required
              style={{ padding: '5px', background: '#222', color: 'white', border: '1px solid #444', width: '60px' }}
            />
            <select name="status" style={{ padding: '5px', background: '#222', color: 'white', border: '1px solid #444' }}>
              <option value="APPROVED">APPROVED (Live)</option>
              <option value="PENDING">PENDING</option>
            </select>
            <button
              type="submit"
              disabled={loading}
              style={{
                marginLeft: 'auto',
                padding: '8px 20px',
                background: '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 'bold',
              }}
            >
              {loading ? 'Saving...' : 'Save Testimonial'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gap: '15px' }}>
        {items.length === 0 && <p style={{ color: '#666' }}>No testimonials found.</p>}
        {items.map((t) => {
          const stars = clampTestimonialRating(t.rating);
          const isItemBusy = loading && busyId === t.id;
          return (
            <div
              key={t.id}
              style={{
                background: 'linear-gradient(to right, #0f1624, #070b14)',
                border:
                  t.status === 'APPROVED'
                    ? '1px solid rgba(70, 211, 105, 0.4)'
                    : t.status === 'PENDING'
                    ? '1px solid rgba(255, 193, 7, 0.4)'
                    : '1px solid rgba(255, 77, 79, 0.35)',
                padding: '20px',
                borderRadius: '12px',
                display: 'flex',
                gap: '20px',
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '1.1rem' }}>{t.name}</strong>
                  {t.role && <span style={{ color: '#888', fontSize: '0.9rem' }}>- {t.role}</span>}
                  <span style={{ color: '#ffd700', display: 'inline-flex', gap: 1 }} aria-label={`${stars} out of 5 stars`} role="img">{Array.from({ length: stars }, (_, i) => <EmojiIcon key={i} char="★" />)}</span>
                  <span
                    style={{
                      marginLeft: 'auto',
                      fontSize: '0.75rem',
                      padding: '3px 8px',
                      borderRadius: '10px',
                      background:
                        t.status === 'APPROVED'
                          ? 'rgba(70,211,105,0.1)'
                          : t.status === 'PENDING'
                          ? 'rgba(255,193,7,0.1)'
                          : 'rgba(255,0,0,0.1)',
                      color:
                        t.status === 'APPROVED'
                          ? '#46d369'
                          : t.status === 'PENDING'
                          ? '#ffc107'
                          : '#ff4d4f',
                      fontWeight: 'bold',
                    }}
                  >
                    {t.status}
                  </span>
                </div>
                <p style={{ color: '#ccc', fontStyle: 'italic', margin: 0, fontSize: '0.95rem', lineHeight: 1.5 }}>
                  "{t.content}"
                </p>
                <div style={{ color: '#555', fontSize: '0.75rem', marginTop: '10px' }}>
                  Submitted: {new Date(t.createdAt).toLocaleString()} {t.userId ? `| User ID: ${t.userId}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '120px' }}>
                {t.status !== 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => handleStatus(t.id, 'APPROVED')}
                    disabled={loading}
                    style={{
                      padding: '6px',
                      background: 'rgba(70,211,105,0.1)',
                      color: '#46d369',
                      border: '1px solid rgba(70,211,105,0.3)',
                      borderRadius: '6px',
                      cursor: loading ? 'not-allowed' : 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                    }}
                  >
                    {isItemBusy ? 'Updating...' : 'Approve'}
                  </button>
                )}
                {t.status !== 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleStatus(t.id, 'PENDING')}
                    disabled={loading}
                    style={{
                      padding: '6px',
                      background: 'rgba(255,193,7,0.1)',
                      color: '#ffc107',
                      border: '1px solid rgba(255,193,7,0.3)',
                      borderRadius: '6px',
                      cursor: loading ? 'not-allowed' : 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                    }}
                  >
                    Set Pending
                  </button>
                )}
                {pendingDeleteId === t.id ? (
                  <div style={{ display: 'flex', gap: '6px', marginTop: 'auto' }}>
                    <button
                      type="button"
                      onClick={() => handleDelete(t.id)}
                      disabled={loading}
                      style={{
                        flex: 1,
                        padding: '6px',
                        background: '#ff4d4f',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                      }}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(null)}
                      disabled={loading}
                      style={{
                        flex: 1,
                        padding: '6px',
                        background: 'rgba(255,255,255,0.08)',
                        color: '#ccc',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(t.id)}
                    disabled={loading}
                    style={{
                      padding: '6px',
                      background: 'rgba(255,77,79,0.1)',
                      color: '#ff4d4f',
                      border: '1px solid rgba(255,77,79,0.3)',
                      borderRadius: '6px',
                      cursor: loading ? 'not-allowed' : 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      marginTop: 'auto',
                    }}
                  >
                    <EmojiIcon char="🗑" /> Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
