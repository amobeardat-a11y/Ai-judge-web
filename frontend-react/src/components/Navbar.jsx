import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useTheme } from '../ThemeContext';
import logoImg from '../assets/logo.png';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, setTheme, toggleTheme, isDark } = useTheme();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  const navLinks = [
    { path: '/', label: 'Home', exact: true },
    { path: '/problems', label: 'Problems' },
    { path: '/submissions', label: 'Submissions' },
    { path: '/users', label: 'Users' },
    { path: '/contests', label: 'Contests' },
    { path: '/chatbot', label: 'Chat Bot' },
    {
      label: 'About', path: '/about',
      children: [
        { path: '/about', label: 'About' },
        { path: '/faq', label: 'FAQ' },
        { path: '/huong-dan-api', label: 'Nộp bài qua API / Colab' },
      ]
    },
  ];

  return (
    <nav id="navigation">
      <div id="nav-container">
        {/* Logo */}
        <Link to="/" className="nav-logo" style={{ display: 'flex', alignItems: 'center', padding: '2px 0' }}>
          <img
            src={logoImg}
            alt="AI Judge"
            style={{
              height: 30,
              width: 'auto',
              maxHeight: 30,
              objectFit: 'contain',
              display: 'block'
            }}
          />
        </Link>

        {/* Nav list */}
        <ul id="nav-list">
          {navLinks.map((link) => {
            const active = link.exact
              ? location.pathname === link.path
              : isActive(link.path);
            return (
              <li key={link.path} className={`nav-item ${active ? 'active' : ''}`}>
                <Link to={link.path}>
                  {link.label}
                  {link.children && <span style={{ marginLeft: 3, fontSize: '0.65em', opacity: 0.7 }}>▾</span>}
                </Link>
                {link.children && (
                  <div className="nav-dropdown">
                    {link.children.map(c => (
                      <Link key={c.path} to={c.path}>{c.label}</Link>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
          {user?.is_admin && (
            <li className={`nav-item ${isActive('/admin') ? 'active' : ''}`}>
              <Link to="/admin/problems" style={{ color: '#00cc66', fontWeight: 700 }}>
                Quản trị <span style={{ marginLeft: 3, fontSize: '0.65em', opacity: 0.7 }}>▾</span>
              </Link>
              <div className="nav-dropdown">
                <Link to="/admin/problems">Quản trị Bài tập & Dataset</Link>
                <Link to="/admin/users">Quản lý Người dùng</Link>
                <Link to="/admin/contests">Quản lý Kỳ thi</Link>
                <Link to="/admin/blogs">Bài viết & Thông báo</Link>
              </div>
            </li>
          )}
        </ul>

        {/* User links & Theme Switcher */}
        <div id="user-links">
          {/* Quick Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className="btn"
            style={{
              padding: '3px 10px',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: 'var(--bg-button)',
              border: '1px solid var(--border-primary)',
              borderRadius: 3,
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
            title={isDark ? 'Chuyển sang giao diện Sáng (Light mode)' : 'Chuyển sang giao diện Tối (Dark mode)'}
          >
            {isDark ? 'Light' : 'Dark'}
          </button>

          {/* Settings gear */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setSettingsOpen(v => !v)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.9rem', padding: '4px 6px', lineHeight: 1 }}
              title="Cài đặt giao diện"
            >
              ⚙
            </button>
            {settingsOpen && (
              <div className="nav-dropdown" style={{ display: 'block', right: 0, left: 'auto', top: '100%' }}>
                <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--border-secondary)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>Giao diện</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className={`btn ${!isDark ? 'btn-primary' : ''}`}
                      style={{ padding: '3px 10px', fontSize: '0.75rem' }}
                      onClick={() => { setTheme('light'); setSettingsOpen(false); }}
                    >
                      Sáng (Light)
                    </button>
                    <button
                      className={`btn ${isDark ? 'btn-primary' : ''}`}
                      style={{ padding: '3px 10px', fontSize: '0.75rem' }}
                      onClick={() => { setTheme('dark'); setSettingsOpen(false); }}
                    >
                      Tối (Dark)
                    </button>
                  </div>
                </div>
                <div style={{ padding: '8px 14px' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>Ngôn ngữ</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-primary" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>VI</button>
                    <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>EN</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {user ? (
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setUserMenuOpen(v => !v)}
                className="btn-login"
                style={{ cursor: 'pointer', background: 'none', border: 'none', color: '#5b9bd5', fontWeight: 600 }}
              >
                {user.username} {user.is_admin && <span style={{ color: '#f00', fontSize: '0.7em' }}>[admin]</span>}
                <span style={{ marginLeft: 4, fontSize: '0.7em', opacity: 0.7 }}>▾</span>
              </button>
              {userMenuOpen && (
                <div className="nav-dropdown" style={{ display: 'block', right: 0, left: 'auto', top: '100%', minWidth: 160 }}>
                  <Link to="/submissions?mine=1" onClick={() => setUserMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    Bài nộp của tôi
                  </Link>
                  <Link to="/admin/problems" onClick={() => setUserMenuOpen(false)} style={{ display: user.is_admin ? undefined : 'none' }}>
                    Quản trị hệ thống
                  </Link>
                  <a href="#" onClick={(e) => { e.preventDefault(); logout(); setUserMenuOpen(false); }} style={{ color: '#ff6666' }}>
                    Đăng xuất
                  </a>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn-login" style={{ padding: '5px 14px', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, fontWeight: 600 }}>
              Đăng nhập
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
