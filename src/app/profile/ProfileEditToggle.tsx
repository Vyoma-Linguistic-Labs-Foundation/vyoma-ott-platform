"use client";

import { useEffect, useState } from 'react';

/**
 * "Edit profile" inside the identity card. The button sits next to Logout and the panel opens
 * at the bottom of the same card; they talk through a window event so the card stays a server
 * component. Links to /profile#dossier open the panel too.
 */
const EVENT = 'vyoma:profile-edit';

export function setProfileEditOpen(open: boolean) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: open }));
}

function useProfileEditOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onToggle = (e: Event) => setOpen(Boolean((e as CustomEvent).detail));
    const onHash = () => { if (window.location.hash === '#dossier') setOpen(true); };
    onHash();
    window.addEventListener(EVENT, onToggle);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener(EVENT, onToggle);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);
  return open;
}

export function ProfileEditButton() {
  const open = useProfileEditOpen();
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="dossier"
      onClick={() => setProfileEditOpen(!open)}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '40px', padding: '8px 18px',
        borderRadius: '8px', border: '1px solid rgba(242, 100, 34, 0.6)', cursor: 'pointer', fontWeight: 600, fontSize: '0.95rem',
        background: open ? 'rgba(242, 100, 34, 0.15)' : 'transparent', color: '#f26422', fontFamily: 'inherit',
      }}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
      {open ? 'Close editing' : 'Edit profile'}
    </button>
  );
}

export function ProfileEditPanel({ children }: { children: React.ReactNode }) {
  const open = useProfileEditOpen();
  useEffect(() => {
    if (open) document.getElementById('dossier')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [open]);
  return (
    <div id="dossier" style={{ flexBasis: '100%', width: '100%', minWidth: 0, scrollMarginTop: '180px' }}>
      {open && children}
    </div>
  );
}
