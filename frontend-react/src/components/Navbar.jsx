import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import logoImg from '../assets/logo.png';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  const navLinks = [
    { path: '/', label: 'Home', exact: true },
    { path: '/problems', label: 'Problems' },
    { path: '/submissions', label: 'Submissions' },
    {
      label: 'Users', path: '/users',
      children: [{ path: '/users', label: 'Users' }, { path: '/organizations', label: 'Organizations' }]
    },
    { path: '/contests', label: 'Contests' },
    {
      label: 'About', path: '/about',
      children: [
        { path: '/about', label: 'About' },
        { path: '/faq', label: 'FAQ' },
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
              <Link to="/admin/problems" style={{ color: '#00cc66', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: '0.85rem' }}>⚙</span> Quản trị
              </Link>
            </li>
          )}
        </ul>

        {/* User links */}
        <div id="user-links">
          {/* Settings gear */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setSettingsOpen(v => !v)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#aaa', fontSize: '1rem', padding: '4px 6px', lineHeight: 1 }}
              title="Settings"
            >
              ⚙
            </button>
            {settingsOpen && (
              <div className="nav-dropdown" style={{ display: 'block', right: 0, left: 'auto', top: '100%' }}>
                <div style={{ padding: '8px 14px', borderBottom: '1px solid #333' }}>
                  <div style={{ fontSize: '0.75rem', color: '#888', marginBottom: 6 }}>Theme</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={() => setSettingsOpen(false)}>☀ Light</button>
                    <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={() => setSettingsOpen(false)}>🌙 Dark</button>
                  </div>
                </div>
                <div style={{ padding: '8px 14px' }}>
                  <div style={{ fontSize: '0.75rem', color: '#888', marginBottom: 6 }}>Language</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>VI</button>
                    <button className="btn btn-primary" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>EN</button>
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
                    📁 Bài nộp của tôi
                  </Link>
                  <Link to="/admin" onClick={() => setUserMenuOpen(false)} style={{ display: user.is_admin ? undefined : 'none' }}>
                    ⚙ Quản trị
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
