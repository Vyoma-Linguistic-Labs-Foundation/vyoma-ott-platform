"use client";

import { useEffect, useRef, useState } from 'react';

/**
 * "Edit profile": the button sits next to Logout and opens the profile form in a popup
 * (a native modal <dialog>: above the header and chat button, Esc closes it, keyboard focus
 * stays inside and returns to the button afterwards). On phones it rises as a bottom sheet.
 * Button and popup talk through a window event so the identity card stays a server component.
 * Links to /profile#dossier open the popup too.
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
      className="profile-edit-trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setProfileEditOpen(true)}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
      Edit profile
    </button>
  );
}

export function ProfileEditPanel({ children }: { children: React.ReactNode }) {
  const open = useProfileEditOpen();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector('.profile-edit-body')?.scrollTo(0, 0); // always start at the top
      document.documentElement.style.overflow = 'hidden'; // no page scroll behind the popup
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      id="dossier"
      className="profile-edit-dialog"
      aria-labelledby="profile-edit-title"
      onClose={() => {
        document.documentElement.style.overflow = '';
        if (window.location.hash === '#dossier') history.replaceState(null, '', window.location.pathname + window.location.search);
        setProfileEditOpen(false);
      }}
    >
      <header className="profile-edit-head">
        <div>
          <h2 id="profile-edit-title">Edit profile</h2>
          <p>Your name, photo, phone and billing details.</p>
        </div>
        <button type="button" className="profile-edit-close" aria-label="Close" onClick={() => setProfileEditOpen(false)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </header>
      <div className="profile-edit-body">{open && children}</div>
    </dialog>
  );
}
