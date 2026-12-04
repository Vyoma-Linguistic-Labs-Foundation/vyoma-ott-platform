"use client";

import { useState } from 'react';
import LogoutConfirmationModal from '@/app/components/LogoutConfirmationModal';
import { logoutUser } from '@/app/actions/auth';
import { useGlobalPlayer } from '@/app/components/GlobalPlayerProvider';

/**
 * Logout control shown on the Profile page (compact in the top quick-jump bar, full-width at
 * the bottom). The NavBar hides its own Logout on /profile, so these are the entry points there. Uses the same confirmation modal and
 * server action as the NavBar.
 */
export default function ProfileLogoutButton({ compact = false }: { compact?: boolean }) {
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const { stopEpisode } = useGlobalPlayer();

  return (
    <>
      <button
        type="button"
        onClick={() => setShowLogoutModal(true)}
        style={compact
          ? { flexShrink: 0, border: '1px solid rgba(255,68,68,0.35)', background: 'rgba(255,0,0,0.1)', color: '#ff4444', padding: '8px 16px', borderRadius: '20px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap' }
          : { width: '100%', border: '1px solid rgba(255,0,0,0.2)', background: 'rgba(255,0,0,0.1)', color: '#ff4444', textAlign: 'center', padding: '12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
      >
        {compact ? '🔐 Log out' : '🔐 SECURE LOG OUT'}
      </button>

      <LogoutConfirmationModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={async () => {
          setShowLogoutModal(false);
          stopEpisode(); // don't let the mini player keep playing after logout
          await logoutUser();
        }}
      />
    </>
  );
}
