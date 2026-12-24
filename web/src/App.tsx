import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Grid2X2,
  LogIn,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { SirajStarLogo } from './components/RubElHizb';
import { HomePage } from './pages/HomePage';
import { AiStudioPage } from './pages/AiStudioPage';
import { QuranPage } from './pages/QuranPage';
import { ModulesPage } from './pages/ModulesPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { SedekahPage } from './pages/SedekahPage';
import { WakafPage } from './pages/WakafPage';
import { ModuleDetailPage } from './pages/ModuleDetailPage';
import {
  getStoredSession,
  setStoredSession,
  SirajSession,
  webApi,
} from './services/api';

const NAV_ITEMS = [
  { to: '/', label: 'Beranda', icon: Compass, end: true },
  { to: '/ai', label: 'SIRAJ AI', icon: Sparkles },
  { to: '/quran', label: 'Al-Qur’an', icon: BookOpen },
  { to: '/modules', label: '20 Modul', icon: Grid2X2 },
];

export const App: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const navTrackRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [thumb, setThumb] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('siraj_web_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [session, setSession] = useState<SirajSession | null>(() => getStoredSession());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('siraj_web_theme', theme);
  }, [theme]);

  const activeNavIdx = NAV_ITEMS.findIndex((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );
  const thumbTargetIdx = hoveredIdx !== null ? hoveredIdx : activeNavIdx;

  useLayoutEffect(() => {
    const updateThumb = () => {
      const el = thumbTargetIdx >= 0 ? linkRefs.current[thumbTargetIdx] : null;
      if (!el) {
        setThumb((prev) => ({ ...prev, visible: false }));
        return;
      }
      setThumb({
        left: el.offsetLeft,
        width: el.offsetWidth,
        visible: true,
      });
    };
    updateThumb();
    const ro = new ResizeObserver(updateThumb);
    if (navTrackRef.current) ro.observe(navTrackRef.current);
    window.addEventListener('resize', updateThumb);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateThumb);
    };
  }, [thumbTargetIdx, location.pathname]);

  const handleLogout = async () => {
    try {
      await webApi.logout();
    } catch {
      // clear local session regardless
    }
    setStoredSession(null);
    setSession(null);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      {/* Ambient Emerald & Gold Caustic Orbs for Liquid Glass Refraction */}
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
        <div className="ambient-orb ambient-orb-3" />
      </div>

      <div className="navbar-wrap">
        <header className="navbar">
          <div className="navbar-inner">
            <Link to="/" className="brand-link" onClick={() => setMenuOpen(false)}>
              <SirajStarLogo size={38} />
              <div>
                <div className="brand-title">SIRAJ</div>
                <div className="brand-sub">Islamic Ecosystem</div>
              </div>
            </Link>

            <nav
              ref={navTrackRef}
              className="nav-links"
              aria-label="Navigasi utama"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <span
                className="nav-glass-thumb"
                aria-hidden="true"
                style={{
                  transform: `translateX(${thumb.left}px)`,
                  width: thumb.width,
                  opacity: thumb.visible ? 1 : 0,
                }}
              />
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }, idx) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  ref={(el) => {
                    linkRefs.current[idx] = el;
                  }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  className={({ isActive }) =>
                    `nav-link${
                      (hoveredIdx !== null ? hoveredIdx === idx : isActive)
                        ? ' is-under-thumb'
                        : ''
                    }`
                  }
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="nav-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
              >
                {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
              </button>

              {session ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => navigate('/profile')}
                  title={`Lihat profil ${session.user.name}`}
                  style={{ borderRadius: 999, paddingLeft: 6, gap: 8 }}
                >
                  {session.user.profileImage ? (
                    <img
                      src={session.user.profileImage}
                      alt={session.user.name}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '1px solid var(--primary)',
                      }}
                    />
                  ) : (
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        background: 'var(--primary)',
                        color: 'var(--primary-contrast)',
                        fontSize: 11.5,
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {session.user.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span>{session.user.name.split(' ')[0]}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate('/login')}
                  style={{ borderRadius: 999 }}
                >
                  <LogIn size={14} />
                  <span>Masuk</span>
                </button>
              )}

              <button
                type="button"
                className="icon-btn mobile-menu-btn"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Menu"
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>
        </header>

        {menuOpen ? (
          <div className="mobile-drawer">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <Icon size={16} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ) : null}
      </div>

      <main style={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/ai" element={<AiStudioPage />} />
          <Route path="/quran" element={<QuranPage />} />
          <Route
            path="/profile"
            element={
              <ProfilePage
                session={session}
                onSessionChange={(next) => {
                  setStoredSession(next);
                  setSession(next);
                }}
              />
            }
          />
          <Route
            path="/login"
            element={
              <LoginPage
                session={session}
                onSessionChange={(next) => {
                  setStoredSession(next);
                  setSession(next);
                }}
              />
            }
          />
          <Route
            path="/sedekah"
            element={
              <SedekahPage
                session={session}
                onRequireLogin={(returnTo) => navigate(`/login?next=${encodeURIComponent(returnTo)}`)}
              />
            }
          />
          <Route
            path="/sedekah/:slug"
            element={
              <SedekahPage
                session={session}
                onRequireLogin={(returnTo) => navigate(`/login?next=${encodeURIComponent(returnTo)}`)}
              />
            }
          />
          <Route
            path="/wakaf"
            element={
              <WakafPage
                session={session}
                onRequireLogin={(returnTo) => navigate(`/login?next=${encodeURIComponent(returnTo)}`)}
              />
            }
          />
          <Route
            path="/wakaf/:slug"
            element={
              <WakafPage
                session={session}
                onRequireLogin={(returnTo) => navigate(`/login?next=${encodeURIComponent(returnTo)}`)}
              />
            }
          />
          <Route
            path="/modules"
            element={
              <ModulesPage
                session={session}
                onRequireLogin={() => navigate('/login?next=/modules')}
              />
            }
          />
          <Route
            path="/modules/:toolKey"
            element={
              <ModuleDetailPage
                session={session}
                onRequireLogin={(returnTo) => navigate(`/login?next=${encodeURIComponent(returnTo)}`)}
              />
            }
          />
          <Route
            path="/admin"
            element={
              <AdminDashboardPage
                session={session}
                onSessionChange={(next) => {
                  setStoredSession(next);
                  setSession(next);
                }}
              />
            }
          />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <SirajStarLogo size={34} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>SIRAJ — Smart Islamic Digital Ecosystem</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Dirancang &amp; dikembangkan dengan amanah oleh{' '}
                <strong style={{ color: 'var(--primary)' }}>Ibrahim Abdullah</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>
            <Link to="/ai">SIRAJ AI</Link>
            <Link to="/quran">Al-Qur’an 114 Surah</Link>
            <Link to="/modules">Ekosistem</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
