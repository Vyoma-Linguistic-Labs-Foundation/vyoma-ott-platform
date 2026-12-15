"use client";

import { useEffect, useState } from 'react';
import {
  User, Flame, Download, Gift, BarChart3, Settings, Mail, Wallet, GraduationCap, Receipt, Zap,
  type LucideIcon,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  Icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Identity & Plan', Icon: User },
  { id: 'streaks', label: 'Streaks & Rewards', Icon: Flame },
  { id: 'offline', label: 'Offline Library', Icon: Download },
  { id: 'referrals', label: 'Referral Center', Icon: Gift },
  { id: 'matrix', label: 'Academic Matrix', Icon: BarChart3 },
  { id: 'dossier', label: 'Bio & Settings', Icon: Settings },
  { id: 'email-preferences', label: 'Email Prefs', Icon: Mail },
  { id: 'wallet', label: 'Vyoma Wallet', Icon: Wallet },
  { id: 'certificates', label: 'Certificates', Icon: GraduationCap },
  { id: 'invoices', label: 'Invoices', Icon: Receipt },
];

export default function ProfileQuickNav() {
  const [activeSection, setActiveSection] = useState<string>('overview');

  useEffect(() => {
    const handleScroll = () => {
      const targetLine = 220;
      let currentId = NAV_ITEMS[0].id;

      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= targetLine && rect.bottom > targetLine) {
            currentId = item.id;
            break;
          }
          if (rect.top <= targetLine) {
            currentId = item.id;
          }
        }
      }
      setActiveSection(currentId);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Links like /profile#email-preferences: async sections above (#offline, #streaks, thumbnails)
  // expand after navigation, shifting anchors down into Academic Matrix. Observe body resize and
  // re-align the target anchor until layout settles or the user manually scrolls.
  useEffect(() => {
    let cleanupCurrent: (() => void) | null = null;

    const alignToHash = () => {
      if (cleanupCurrent) {
        cleanupCurrent();
        cleanupCurrent = null;
      }

      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;

      if (NAV_ITEMS.some((item) => item.id === id)) {
        setActiveSection(id);
      }

      let userScrolled = false;
      let active = true;
      const markUserScroll = () => {
        userScrolled = true;
      };
      window.addEventListener('wheel', markUserScroll, { passive: true });
      window.addEventListener('touchmove', markUserScroll, { passive: true });
      window.addEventListener('keydown', markUserScroll);

      const jump = () => {
        if (!active || userScrolled) return;
        const el = document.getElementById(id);
        if (!el) return;
        const y = el.getBoundingClientRect().top + window.scrollY - 190;
        window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
        if (NAV_ITEMS.some((item) => item.id === id)) {
          setActiveSection(id);
        }
      };

      const rafId = window.requestAnimationFrame(jump);
      const timers = [100, 350, 800, 1500, 2500].map((ms) => window.setTimeout(jump, ms));
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(jump) : null;
      if (observer) {
        observer.observe(document.body);
      }
      const stopObservingTimer = window.setTimeout(() => {
        observer?.disconnect();
      }, 3500);

      window.addEventListener('load', jump);

      cleanupCurrent = () => {
        active = false;
        window.cancelAnimationFrame(rafId);
        timers.forEach(clearTimeout);
        clearTimeout(stopObservingTimer);
        observer?.disconnect();
        window.removeEventListener('load', jump);
        window.removeEventListener('wheel', markUserScroll);
        window.removeEventListener('touchmove', markUserScroll);
        window.removeEventListener('keydown', markUserScroll);
      };
    };

    alignToHash();
    window.addEventListener('hashchange', alignToHash);

    return () => {
      window.removeEventListener('hashchange', alignToHash);
      if (cleanupCurrent) cleanupCurrent();
    };
  }, []);

  const scrollTo = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      const yOffset = -180; // Clearance for navbar + quicknav bar
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <>
      <style jsx>{`
        .profile-quick-nav-container {
          position: sticky;
          top: 115px;
          z-index: 800;
          background: rgba(10, 10, 16, 0.95);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(242, 100, 34, 0.3);
          border-radius: 16px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.8), 0 0 15px rgba(242, 100, 34, 0.15);
          padding: 10px 16px;
          margin-bottom: 35px;
          transition: top 0.3s ease;
        }

        @media (max-width: 900px) {
          .profile-quick-nav-container {
            top: 65px;
            margin-bottom: 25px;
          }
        }

        .profile-quick-nav-scroll {
          display: flex;
          align-items: center;
          gap: 10px;
          overflow-x: auto;
          scrollbar-width: none;
          -ms-overflow-style: none;
          padding: 2px 0;
        }

        .profile-quick-nav-scroll::-webkit-scrollbar {
          display: none;
        }

        .quick-nav-btn {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #bbb;
          padding: 8px 16px;
          border-radius: 20px;
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .quick-nav-btn:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #fff;
          transform: translateY(-1px);
        }

        .quick-nav-btn.active {
          background: linear-gradient(135deg, #f26422 0%, #ff8c53 100%);
          border-color: #f26422;
          color: #fff;
          font-weight: 800;
          box-shadow: 0 5px 15px rgba(242, 100, 34, 0.4);
        }
      `}</style>

      <div className="profile-quick-nav-container">
        <div className="profile-quick-nav-scroll">
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 900,
              color: 'var(--primary, #f26422)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
              whiteSpace: 'nowrap',
              marginRight: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Zap size={14} aria-hidden="true" />
            <span>QUICK JUMP:</span>
          </span>

          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className={`quick-nav-btn ${isActive ? 'active' : ''}`}
              >
                <item.Icon size={15} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
