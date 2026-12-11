"use client";

import { useEffect, useRef, useState } from 'react';
import LogoutConfirmationModal from '@/app/components/LogoutConfirmationModal';
import { logoutUser } from '@/app/actions/auth';
import { clearAuthStatusCache } from '@/lib/auth-status-cache';
import { useGlobalPlayer } from '@/app/components/GlobalPlayerProvider';
import { setProfileLogoutInView } from '@/lib/profile-logout-visibility';

// Bottom edge of the fixed top strip + NavBar (measured ~128-134px on desktop): a button
// hidden behind it counts as scrolled away.
const NAVBAR_OFFSET_PX = 130;

/**
 * Logout button in the Profile section. While it is on screen the NavBar hides its own
 * Logout; once it scrolls out of view the NavBar shows it, so there is always exactly one.
 * Same look, confirmation modal and server action as the NavBar Logout.
 */
export default function ProfileLogoutButton() {
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const { stopEpisode } = useGlobalPlayer();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setProfileLogoutInView(entry.isIntersecting),
      { rootMargin: `-${NAVBAR_OFFSET_PX}px 0px 0px 0px` }
    );
    observer.observe(button);
    return () => {
      observer.disconnect();
      setProfileLogoutInView(true); // reset for the next visit to /profile
    };
  }, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setShowLogoutModal(true)}
        className="logout-btn"
        style={{ background: 'rgba(255,100,100,0.1)', color: '#ff6b6b', border: '1px solid rgba(255,100,100,0.2)', padding: '6px 14px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 500, cursor: 'pointer', transition: 'all 0.3s' }}
        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,100,100,0.2)'}
        onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,100,100,0.1)'}
      >
        Logout
      </button>

      <LogoutConfirmationModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={async () => {
          setShowLogoutModal(false);
          stopEpisode(); // don't let the mini player keep playing after logout
          clearAuthStatusCache();
          await logoutUser();
        }}
      />
    </>
  );
}
