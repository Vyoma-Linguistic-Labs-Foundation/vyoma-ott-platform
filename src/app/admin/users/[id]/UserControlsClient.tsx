"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminUpdateUserPlan } from '@/app/actions/plans';
import { adminUpdateUserRole } from '@/app/actions/users';
import { actionErrorText } from '@/lib/stale-build';

export function UserPlanControls({ userId }: { userId: string }) {
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function applyPlan(newPlan: 'GOLD' | 'PLATINUM' | 'FREE') {
    setLoadingPlan(newPlan);
    setNotice(null);
    try {
      const res = await adminUpdateUserPlan(userId, newPlan);
      if (res?.success) {
        setNotice({ type: 'success', text: `Plan updated to ${newPlan}.` });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Failed to update plan.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: actionErrorText(err) || 'Failed to update plan.' });
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <div style={{ background: 'rgba(255,255,255,0.05)', padding: '15px', borderRadius: '6px', fontSize: '0.8rem', color: '#aaa' }}>
      <div style={{ marginBottom: '10px', color: '#ccc', fontWeight: 'bold' }}>🛠️ Force Administrative Override</div>
      <p style={{ marginBottom: '10px', fontSize: '0.7rem' }}>Manually forcing updates triggers transactional confirmation emails.</p>

      <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
        <button
          type="button"
          disabled={loadingPlan !== null}
          onClick={() => applyPlan('GOLD')}
          style={{ background: '#f26422', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', cursor: loadingPlan ? 'wait' : 'pointer', opacity: loadingPlan ? 0.7 : 1 }}
        >
          {loadingPlan === 'GOLD' ? '...' : '+ GOLD'}
        </button>
        <button
          type="button"
          disabled={loadingPlan !== null}
          onClick={() => applyPlan('PLATINUM')}
          style={{ background: '#e50914', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', cursor: loadingPlan ? 'wait' : 'pointer', opacity: loadingPlan ? 0.7 : 1 }}
        >
          {loadingPlan === 'PLATINUM' ? '...' : '+ PLAT'}
        </button>
        <button
          type="button"
          disabled={loadingPlan !== null}
          onClick={() => applyPlan('FREE')}
          style={{ background: '#222', border: '1px solid #444', color: '#888', padding: '5px 10px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', cursor: loadingPlan ? 'wait' : 'pointer', opacity: loadingPlan ? 0.7 : 1 }}
        >
          {loadingPlan === 'FREE' ? '...' : 'RESET'}
        </button>
      </div>

      {notice && (
        <div style={{ marginTop: '10px', fontSize: '0.75rem', fontWeight: 700, color: notice.type === 'success' ? '#46d369' : '#ff4d4f' }}>
          {notice.text}
        </div>
      )}
    </div>
  );
}

export function UserAuthorityForm({
  userId,
  currentRole,
  actorIsSuperAdmin,
}: {
  userId: string;
  currentRole: string;
  actorIsSuperAdmin: boolean;
}) {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState(currentRole);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await adminUpdateUserRole(userId, selectedRole);
      if (res?.success) {
        setNotice({ type: 'success', text: `Role updated to ${selectedRole}.` });
        router.refresh();
      } else {
        setNotice({ type: 'error', text: res?.error || 'Failed to update role.' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: actionErrorText(err) || 'Failed to update role.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <select
        name="newRole"
        value={selectedRole}
        onChange={(e) => setSelectedRole(e.target.value)}
        style={{ width: '100%', padding: '10px', background: '#000', color: '#fff', border: '1px solid #333', borderRadius: '6px', fontWeight: 700 }}
      >
        <option value="USER">🧑‍🎓 USER (Standard Learner)</option>
        <option value="FINANCE">💰 FINANCE (Fiscal Reports & Invoices)</option>
        <option value="MANAGER">📝 MANAGER (Content Editor & Courses)</option>
        <option value="ADMIN">🎖️ ADMIN (General Administrator)</option>
        {(actorIsSuperAdmin || currentRole === 'SUPER_ADMIN') && (
          <option value="SUPER_ADMIN" disabled={!actorIsSuperAdmin}>
            👑 SUPER_ADMIN (All Capabilities)
          </option>
        )}
      </select>

      <button
        type="submit"
        disabled={saving}
        style={{
          background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
          color: '#fff',
          border: 'none',
          padding: '10px',
          borderRadius: '6px',
          fontSize: '0.85rem',
          fontWeight: 900,
          cursor: saving ? 'wait' : 'pointer',
          boxShadow: '0 4px 15px rgba(242,100,34,0.2)',
          opacity: saving ? 0.7 : 1,
        }}
      >
        {saving ? 'SAVING...' : 'COMMIT DESIGNATIONS'}
      </button>

      {notice && (
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: notice.type === 'success' ? '#46d369' : '#ff4d4f' }}>
          {notice.text}
        </div>
      )}
    </form>
  );
}
