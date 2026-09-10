import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await login(form.username, form.password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="page-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 40 }}>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <div className="sidebox">
          <h3 style={{ textAlign: 'center' }}>Đăng nhập</h3>
          <div className="sidebox-content" style={{ padding: 20 }}>
            <form onSubmit={handleSubmit}>
              <div className="filter-group" style={{ marginBottom: 12, width: '100%' }}>
                <label>Username</label>
                <input
                  value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="Tên đăng nhập"
                  style={{ width: '100%' }}
                  autoComplete="username"
                  required
                />
              </div>
              <div className="filter-group" style={{ marginBottom: 16, width: '100%' }}>
                <label>Password</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Mật khẩu"
                  style={{ width: '100%' }}
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && (
                <div style={{ color: '#e00', fontSize: '0.85rem', marginBottom: 12, padding: '6px 10px', background: 'rgba(200,0,0,0.08)', borderRadius: 3 }}>
                  {error}
                </div>
              )}

              <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%', padding: '8px' }}>
                {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </button>

              <div style={{
                marginTop: 18,
                padding: '10px 12px',
                textAlign: 'center',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                background: 'rgba(255, 255, 255, 0.03)',
                borderRadius: 4,
                border: '1px dashed var(--border-secondary)',
                lineHeight: 1.5
              }}>
                🔒 Tài khoản tham gia do <strong>Ban tổ chức</strong> cấp phát. Nếu bạn chưa có tài khoản, vui lòng liên hệ Quản trị viên.
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  return (
    <div id="page-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 50 }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div className="sidebox" style={{ textAlign: 'center', padding: '30px 24px' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>🔒</div>
          <h3 style={{ margin: '0 0 10px', color: 'var(--text-primary)', fontSize: '1.2rem' }}>
            Cổng đăng ký tạm đóng
          </h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 20 }}>
            Hệ thống <strong>AI Judge</strong> hiện áp dụng hình thức cấp phát tài khoản trực tiếp từ Ban tổ chức.
          </p>
          <div style={{
            padding: '10px 14px',
            background: 'rgba(91, 155, 213, 0.08)',
            border: '1px solid var(--border-primary)',
            borderRadius: 4,
            fontSize: '0.82rem',
            color: '#5b9bd5',
            marginBottom: 20
          }}>
            Vui lòng liên hệ Quản trị viên để nhận tên đăng nhập và mật khẩu thi đấu.
          </div>
          <Link to="/login" className="btn btn-primary" style={{ padding: '8px 24px' }}>
            ← Đến trang Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}

