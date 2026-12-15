"use client";
import { useState, useEffect, useLayoutEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { User, PlaySquare, FileText, Star, HelpCircle, Gift, TrendingUp, ShieldCheck, Download } from 'lucide-react';
import SearchBar from './SearchBar';
import ExploreEye from './ExploreEye';
import NotificationBell from './NotificationBell';
import FindMyPlanModal from './FindMyPlanModal';
import SanskritStreakWidget from './SanskritStreakWidget';
import LogoutConfirmationModal from './LogoutConfirmationModal';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import { useProfileLogoutInView } from '@/lib/profile-logout-visibility';
import { performLogout } from '@/lib/logout-client';

import { getCachedAuthStatus, setCachedAuthStatus } from '@/lib/auth-status-cache';

const NAV_SHELL_CACHE_TTL_MS = 60_000;
let cachedNavMenus: { data: any[]; expiresAt: number } | null = null;
let cachedNavFeatures: { data: any; expiresAt: number } | null = null;
let lastAuthFetchedAt = 0;

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { stopEpisode } = useGlobalPlayer();
  // On /profile the page has its own Logout: the NavBar shows one only after that button
  // has scrolled out of view, so exactly one Logout is visible at a time.
  const profileLogoutInView = useProfileLogoutInView();
  const showNavLogout = pathname !== '/profile' || !profileLogoutInView;
  const [scrolled, setScrolled] = useState(false);
  const [menus, setMenus] = useState<any[]>(() => cachedNavMenus?.data || []);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  // null = not known yet: neither Login/Register nor Profile/Logout is shown, so a logged-in
  // user never sees Login / Register flash while the status loads
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [userPlanData, setUserPlanData] = useState<any>(null);
  const [showFindMyPlan, setShowFindFindMyPlan] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [features, setFeatures] = useState<any>(() => cachedNavFeatures?.data || { shortsEnabled: true, blogEnabled: true, streaksEnabled: true });
  
  // 📱 Mobile responsive state managers
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMobileSubmenu, setActiveMobileSubmenu] = useState<string | null>(null);

  // Moving between pages mounts a new NavBar: show the last known status before the first paint
  useLayoutEffect(() => {
    const known = getCachedAuthStatus();
    if (known) {
      setIsLoggedIn(!!known.isLoggedIn);
      setUserPlanData(known);
    }
  }, []);

  useEffect(() => {
    const now = Date.now();
    if (cachedNavMenus && cachedNavMenus.expiresAt > now) {
      setMenus(cachedNavMenus.data);
    } else {
      fetch('/api/navigation')
        .then(res => res.json())
        .then(data => {
          cachedNavMenus = { data, expiresAt: Date.now() + NAV_SHELL_CACHE_TTL_MS };
          setMenus(data);
        })
        .catch(() => console.error("Failed to fetch dynamic menu system."));
    }

    const knownAuth = getCachedAuthStatus();
    if (!knownAuth || now - lastAuthFetchedAt > 15_000) {
      lastAuthFetchedAt = now;
      fetch('/api/auth/status')
        .then(res => res.json())
        .then(data => {
          setIsLoggedIn(!!data.isLoggedIn);
          setUserPlanData(data);
          setCachedAuthStatus(data);
          if (data?.user?.forcePasswordChange && window.location.pathname !== '/change-password') {
            router.replace('/change-password');
          }
        })
        .catch(() => console.error("Failed to fetch auth status."));
    }

    if (cachedNavFeatures && cachedNavFeatures.expiresAt > now) {
      setFeatures(cachedNavFeatures.data);
    } else {
      fetch('/api/features')
        .then(res => res.json())
        .then(data => {
          cachedNavFeatures = { data, expiresAt: Date.now() + NAV_SHELL_CACHE_TTL_MS };
          setFeatures(data);
        })
        .catch(() => console.error("Failed to fetch features."));
    }

    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [pathname]);

  return (
    <>
      {/* 🚀 TOP SECONDARY UTILITY BAR */}
      <div className="top-utility-bar desktop-only">

        {/* 🛡️ Find My Plan Button (Moved next to Shorts) */}
        <button 
          onClick={() => setShowFindFindMyPlan(true)}
          title="Find My Plan & Pricing"
          className="top-utility-bar-item"
        >
          <span className="icon-wrapper" style={{ marginRight: '5px', color: 'var(--primary)' }}>
            <ShieldCheck size={14} />
          </span>
          <span>Find My Plan</span>
          {userPlanData?.user?.plan && userPlanData.user.plan !== 'FREE' && (
            <span style={{
              background: userPlanData.user.plan === 'PLATINUM' ? '#e5e4e2' : '#ffd700',
              color: '#000',
              padding: '1px 6px',
              borderRadius: '6px',
              fontSize: '0.62rem',
              fontWeight: 600,
              lineHeight: 1,
              marginLeft: '4px',
              letterSpacing: '0.5px'
            }}>
              {userPlanData.user.plan}
            </span>
          )}
        </button>

        {features.shortsEnabled && (
          <Link href="/shorts" title="Micro Learning" className="top-utility-bar-item">
            <span className="icon-wrapper" style={{ marginRight: '5px', color: '#ff4d4d' }}><PlaySquare size={14} /></span> Micro Learning
          </Link>
        )}
        {features.blogEnabled && (
          <a
            href="https://vyoma.org/blog"
            target="_blank"
            rel="noopener noreferrer"
            title="Vyoma Insights Blog"
            className="top-utility-bar-item"
          >
            <span className="icon-wrapper" style={{ marginRight: '5px', color: '#38bdf8' }}><FileText size={14} /></span> Blog
          </a>
        )}
        <Link href="/testimonials" title="Community Testimonials" className="top-utility-bar-item">
          <span className="icon-wrapper" style={{ marginRight: '5px', color: '#ffb300' }}><Star size={14} /></span> Testimonials
        </Link>
        <Link href="/faq" title="Help / FAQ" className="top-utility-bar-item">
          <span className="icon-wrapper" style={{ marginRight: '5px', color: '#00d2ff' }}><HelpCircle size={14} /></span> Help
        </Link>
        <Link href="/gift" title="Gift Wisdom" className="top-utility-bar-item">
          <span className="icon-wrapper" style={{ marginRight: '5px', color: '#f43f5e' }}><Gift size={14} /></span> Gift
        </Link>
        <Link href="/progress" title="Progress" className="top-utility-bar-item">
          <span className="icon-wrapper" style={{ marginRight: '5px', color: '#22c55e' }}><TrendingUp size={14} /></span> Progress
        </Link>
      </div>

      <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
        <div className="nav-left-group" style={{ display: 'flex', alignItems: 'center', gap: '25px' }}>
          <div className="nav-brand">
            <Link 
              href="/"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  sessionStorage.removeItem('vyoma_last_section');
                  sessionStorage.removeItem('vyoma_scroll_y');
                }
              }}
            >
              <img 
                src="/assets/logo-200-x-70-px.png" 
                alt="Vyoma Logo" 
                style={{ height: '55px', objectFit: 'contain', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.3))' }} 
              />
            </Link>
          </div>

          <div className="nav-links desktop-only" style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            {menus.map((menu, index) => (
              menu.children && menu.children.length > 0 ? (
                <div 
                  className={`dropdown ${activeDropdown === menu.id ? 'active-dropdown' : ''} ${index >= menus.length - 2 ? 'dropdown-right' : ''}`} 
                  key={menu.id}
                  onMouseEnter={() => setActiveDropdown(menu.id)}
                  onMouseLeave={() => setActiveDropdown(null)}
                >
                  <Link 
                    href={menu.url && menu.url !== '#' ? menu.url : '#'} 
                    onClick={(e) => {
                      if (!menu.url || menu.url === '#') {
                        e.preventDefault();
                        setActiveDropdown(prev => prev === menu.id ? null : menu.id);
                      }
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                  >
                    {menu.label}
                    <svg width="11" height="7" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8, transition: 'transform 0.3s', transform: activeDropdown === menu.id ? 'rotate(180deg)' : 'translateY(1px)' }}>
                      <path d="M1 1L6 6L11 1"/>
                    </svg>
                  </Link>
                  <div className="dropdown-content">
                    {menu.children.map((child: any) => (
                      <Link 
                        key={child.id} 
                        href={child.url || '#'}
                        onClick={() => setActiveDropdown(null)} // Close on select
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <Link key={menu.id} href={menu.url || '#'}>{menu.label}</Link>
              )
            ))}
          </div>
        </div>
        
        <div className="nav-actions" style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          
          {/* Explore Hub 'Live Eye' */}
          <div style={{ marginRight: '5px' }}>
            <ExploreEye />
          </div>

          {/* Main Search Bar */}
          <div style={{ marginRight: '10px' }}>
            <SearchBar />
          </div>

          <div title="Notifications" style={{ marginRight: '10px' }}>
            <NotificationBell isLoggedIn={isLoggedIn} />
          </div>

          {isLoggedIn === null ? null : isLoggedIn ? (
            <div className="desktop-only" style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
              <Link 
                href="/offline" 
                prefetch={false}
                onClick={(e) => {
                  if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    e.preventDefault();
                    window.location.href = '/offline.html';
                  }
                }}
                title="Offline Library" 
                className="nav-icon-link" 
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none', color: '#cbd5e1', fontSize: '0.85rem', fontWeight: 500 }}
              >
                 <Download size={16} aria-hidden="true" /> <span className="profile-text">Offline</span>
              </Link>
              <Link href="/profile" title="Profile" className="profile-link nav-icon-link">
                 <User size={18} color="var(--primary)" /> <span className="profile-text" style={{ marginLeft: '6px' }}>Profile</span>
              </Link>
              {showNavLogout && (
                <button 
                  onClick={() => setShowLogoutModal(true)} 
                  className="logout-btn" 
                  style={{ background: 'rgba(255,100,100,0.1)', color: '#ff6b6b', border: '1px solid rgba(255,100,100,0.2)', padding: '6px 14px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 500, cursor: 'pointer', transition: 'all 0.3s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,100,100,0.2)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,100,100,0.1)'}
                >
                  Logout
                </button>
              )}
            </div>
          ) : (
            <div className="desktop-only" style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <Link href="/login" className="login-btn">
                Login
              </Link>
              <Link href="/register" className="premium-glow-btn" style={{ marginLeft: '10px' }}>
                FREE REGISTER
              </Link>
            </div>
          )}

          {/* 📱 Mobile Hamburger Menu Toggle */}
          <button 
            className={`hamburger-toggle ${mobileMenuOpen ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
        </div>
      </nav>

      {/* 📱 Mobile Dropdown Drawer Backdrop */}
      <div 
        className={`mobile-menu-drawer-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* 📱 Stateful Sliding Mobile Menu Drawer */}
      <div className={`mobile-menu-drawer ${mobileMenuOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Quick-Action progress & profile blocks */}
            <div style={{ display: 'flex', gap: '15px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '18px', marginBottom: '5px', flexWrap: 'wrap' }}>
              <Link 
                href="/progress" 
                onClick={() => setMobileMenuOpen(false)}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(255,255,255,0.04)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 500, border: '1px solid rgba(255,255,255,0.08)', color: '#fff', textDecoration: 'none' }}
              >
                <TrendingUp size={16} /> Progress
              </Link>
              <Link 
                href="/offline" 
                prefetch={false}
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    e.preventDefault();
                    window.location.href = '/offline.html';
                  }
                }}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(242,100,34,0.1)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 500, border: '1px solid rgba(242,100,34,0.25)', color: '#ff8c53', textDecoration: 'none' }}
              >
                <Download size={16} aria-hidden="true" /> Offline
              </Link>
              {isLoggedIn === null ? null : isLoggedIn ? (
                <>
                  <Link 
                    href="/profile" 
                    onClick={() => setMobileMenuOpen(false)}
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(255,255,255,0.04)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 500, border: '1px solid rgba(255,255,255,0.08)', color: '#fff', textDecoration: 'none' }}
                  >
                    <User size={16} /> Profile
                  </Link>
                  {showNavLogout && (
                    <button 
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setShowLogoutModal(true);
                      }}
                      style={{ flex: '1 1 100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(255,100,100,0.1)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 500, border: '1px solid rgba(255,100,100,0.2)', color: '#ff6b6b', cursor: 'pointer' }}
                    >
                      Logout
                    </button>
                  )}
                </>
              ) : (
              <>
                <Link 
                  href="/login" 
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(255,255,255,0.04)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 500, border: '1px solid rgba(255,255,255,0.08)', color: '#fff', textDecoration: 'none' }}
                >
                  Login
                </Link>
                <Link 
                  href="/register" 
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'linear-gradient(135deg, var(--primary, #f26422) 0%, #ff8c53 100%)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, border: 'none', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 15px rgba(0, 113, 190, 0.4)' }}
                >
                  Register
                </Link>
              </>
            )}
          </div>

          {/* Secondary Header Links (Shorts, Blog, etc.) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '15px', marginBottom: '5px' }}>
            {features.shortsEnabled && (
              <Link href="/shorts" onClick={() => setMobileMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', textDecoration: 'none', fontSize: '1rem', fontWeight: 500 }}>
                <PlaySquare size={18} color="#ff4d4d" /> Micro Learning
              </Link>
            )}
            {features.blogEnabled && (
              <a
                href="https://vyoma.org/blog"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', textDecoration: 'none', fontSize: '1rem', fontWeight: 500 }}
              >
                <FileText size={18} color="#38bdf8" /> Blog
              </a>
            )}
            <Link href="/testimonials" onClick={() => setMobileMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', textDecoration: 'none', fontSize: '1rem', fontWeight: 500 }}>
              <Star size={18} color="#ffb300" /> Testimonials
            </Link>
            <Link href="/faq" onClick={() => setMobileMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', textDecoration: 'none', fontSize: '1rem', fontWeight: 500 }}>
              <HelpCircle size={18} color="#00d2ff" /> Help
            </Link>
            <Link href="/gift" onClick={() => setMobileMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#fff', textDecoration: 'none', fontSize: '1rem', fontWeight: 500 }}>
              <Gift size={18} color="#f43f5e" /> Gift
            </Link>
          </div>

          {/* Dynamic dynamic navigation links list */}
          {menus.map(menu => {
            const hasChildren = menu.children && menu.children.length > 0;
            const isSubmenuOpen = activeMobileSubmenu === menu.id;

            return (
              <div key={menu.id} style={{ display: 'flex', flexDirection: 'column' }}>
                <div 
                  className={`mobile-nav-link ${isSubmenuOpen ? 'active' : ''}`}
                  onClick={() => {
                    if (hasChildren) {
                      setActiveMobileSubmenu(isSubmenuOpen ? null : menu.id);
                    } else {
                      setMobileMenuOpen(false);
                    }
                  }}
                >
                  {hasChildren ? (
                    <span>{menu.label}</span>
                  ) : (
                    <Link href={menu.url || '#'} style={{ color: 'inherit', textDecoration: 'none', width: '100%', display: 'block' }}>
                      {menu.label}
                    </Link>
                  )}

                  {hasChildren && (
                    <svg width="10" height="6" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'transform 0.3s', transform: isSubmenuOpen ? 'rotate(180deg)' : 'rotate(0)' }}>
                      <path d="M1 1L6 6L11 1"/>
                    </svg>
                  )}
                </div>

                {hasChildren && isSubmenuOpen && (
                  <div className="mobile-submenu">
                    {menu.children.map((child: any) => (
                      <Link 
                        key={child.id} 
                        href={child.url || '#'}
                        className="mobile-submenu-link"
                        onClick={() => setMobileMenuOpen(false)}
                        style={{ textDecoration: 'none' }}
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Find My Plan Target Button */}
          <button 
            onClick={() => { setMobileMenuOpen(false); setShowFindFindMyPlan(true); }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: 'linear-gradient(135deg, rgba(242, 100, 34, 0.2) 0%, rgba(255, 179, 0, 0.2) 100%)',
              border: '1px solid rgba(242, 100, 34, 0.4)',
              color: '#fff',
              padding: '12px',
              borderRadius: '10px',
              fontSize: '0.9rem',
              fontWeight: 500,
              cursor: 'pointer',
              marginBottom: '10px',
              marginTop: '10px'
            }}
          >
            <ShieldCheck size={18} color="var(--primary)" /> Find My Plan &amp; Pricing
          </button>

          {/* Primary Join Free target */}
          {isLoggedIn === false && (
            <Link 
              href="/register" 
              onClick={() => setMobileMenuOpen(false)}
              className="btn btn-primary" 
              style={{ width: '100%', display: 'flex', justifyContent: 'center', padding: '14px', fontSize: '0.95rem', fontWeight: 600, marginTop: '10px' }}
            >
              Free Register
            </Link>
          )}
        </div>
      </div>

      {/* Find My Plan & Pricing Sheet Modal */}
      <FindMyPlanModal 
        isOpen={showFindMyPlan} 
        onClose={() => setShowFindFindMyPlan(false)} 
        userPlanData={userPlanData} 
      />

      {/* 🚪 Logout Confirmation Modal */}
      <LogoutConfirmationModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={async () => {
          setShowLogoutModal(false);
          stopEpisode(); // don't let the mini player keep playing after logout
          await performLogout('/login');
        }}
      />
    </>
  );
}
