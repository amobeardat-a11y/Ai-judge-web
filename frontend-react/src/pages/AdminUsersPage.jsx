import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API } from '../api';

export default function AdminUsersPage() {
  const { user, token } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'expired' | 'permanent'
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Batch Generation Modal State
  const [isGenModalOpen, setIsGenModalOpen] = useState(false);
  const [genCount, setGenCount] = useState(10);
  const [genPrefix, setGenPrefix] = useState('contestant');
  const [genExpiryMode, setGenExpiryMode] = useState('3_months'); // '3_months' | 'days' | 'permanent'
  const [genExpiryDays, setGenExpiryDays] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [generatedList, setGeneratedList] = useState(null);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Cleanup expired modal
  const [isCleanupOpen, setIsCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const loadUsers = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await API.getAdminUsers(token);
      setUsers(data);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải danh sách người dùng');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [token]);

  // Handle batch generation
  const handleBatchGenerate = async () => {
    setGenerating(true);
    setErrorMsg('');
    try {
      const payload = {
        count: parseInt(genCount) || 10,
        prefix: genPrefix.trim() || 'contestant',
        expiry_mode: genExpiryMode,
        expiry_days: genExpiryMode === 'days' ? parseInt(genExpiryDays) || 1 : undefined
      };
      const res = await API.batchGenerateUsers(payload, token);
      setGeneratedList(res.users);
      setSuccessMsg(`Đã tạo thành công ${res.count} tài khoản! Bạn có thể tải file Excel bên dưới.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setGenerating(false);
    }
  };

  // Handle export excel
  const handleExportExcel = async (customUsers = null) => {
    try {
      await API.exportUsersExcel(customUsers, token);
      setSuccessMsg('Đã xuất và tải file Excel thành công!');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg('Không thể xuất file Excel: ' + err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  // Handle delete single user
  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await API.deleteUser(deleteTarget.id, token);
      setSuccessMsg(`Đã xóa tài khoản '${deleteTarget.username}' thành công.`);
      setDeleteTarget(null);
      await loadUsers();
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setDeleting(false);
    }
  };

  // Handle cleanup expired
  const handleCleanupExpired = async () => {
    setCleaning(true);
    try {
      const res = await API.cleanupExpiredUsers(token);
      setSuccessMsg(res.message);
      setIsCleanupOpen(false);
      await loadUsers();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setCleaning(false);
    }
  };

  if (!user || !user.is_admin) {
    return (
      <div id="page-container" style={{ padding: '60px 20px', textAlign: 'center' }}>
        <div className="sidebox" style={{ maxWidth: 500, margin: '0 auto', padding: 30 }}>
          <h2 style={{ color: '#ff4444', marginBottom: 12 }}>Truy cập bị từ chối (403)</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
            Khu vực này chỉ dành riêng cho Quản trị viên (Admin).
          </p>
          <Link to="/" className="btn btn-primary">← Về trang chủ</Link>
        </div>
      </div>
    );
  }

  // Filter users
  const filteredUsers = users.filter(u => {
    const matchSearch = u.username.toLowerCase().includes(search.toLowerCase()) ||
                        (u.email && u.email.toLowerCase().includes(search.toLowerCase()));
    if (!matchSearch) return false;
    if (filterStatus === 'active') return !u.is_expired;
    if (filterStatus === 'expired') return u.is_expired;
    if (filterStatus === 'permanent') return !u.expires_at;
    return true;
  });

  const expiredCount = users.filter(u => u.is_expired).length;
  const activeCount = users.filter(u => !u.is_expired).length;
  const permanentCount = users.filter(u => !u.expires_at).length;

  const formatDate = (isoStr) => {
    if (!isoStr) return 'Vĩnh viễn';
    const d = new Date(isoStr);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const getDaysLeft = (isoStr) => {
    if (!isoStr) return null;
    const diff = new Date(isoStr).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  return (
    <div id="page-container">
      {/* Navigation Tabs for Admin */}
      <div style={{ display: 'flex', gap: 10, borderBottom: '2px solid var(--border-secondary)', marginBottom: 20 }}>
        <Link
          to="/admin/problems"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 600,
            textDecoration: 'none',
            color: 'var(--text-secondary)',
            borderBottom: '2px solid transparent',
            marginBottom: -2
          }}
        >
          Quản trị Bài tập & Datasets
        </Link>
        <Link
          to="/admin/users"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 700,
            textDecoration: 'none',
            color: '#00cc66',
            borderBottom: '2px solid #00cc66',
            marginBottom: -2,
            background: 'rgba(0, 204, 102, 0.08)',
            borderTopLeftRadius: 4,
            borderTopRightRadius: 4
          }}
        >
          Quản lý Người dùng & Cấp tài khoản
        </Link>
        <Link
          to="/admin/contests"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 600,
            textDecoration: 'none',
            color: 'var(--text-secondary)',
            borderBottom: '2px solid transparent',
            marginBottom: -2
          }}
        >
          Quản trị Kỳ thi (Contests)
        </Link>
        <Link
          to="/admin/blogs"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 600,
            textDecoration: 'none',
            color: 'var(--text-secondary)',
            borderBottom: '2px solid transparent',
            marginBottom: -2
          }}
        >
          Bài viết & Thông báo
        </Link>
      </div>

      {/* Top Banner */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Quản Lý Tài Khoản & Cấp Phát Thí Sinh
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Tự động sinh tài khoản hàng loạt (Username/Password), đặt thời hạn sử dụng và xuất file Excel.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            style={{ padding: '8px 16px', fontWeight: 600, fontSize: '0.88rem', background: '#00cc66', borderColor: '#00cc66' }}
            onClick={() => { setGeneratedList(null); setIsGenModalOpen(true); }}
          >
            + Tạo tài khoản hàng loạt
          </button>
          <button
            className="btn"
            style={{ padding: '8px 14px', fontSize: '0.88rem' }}
            onClick={() => handleExportExcel()}
            title="Xuất danh sách tất cả tài khoản ra Excel"
          >
            Xuất Excel (.xlsx)
          </button>
          {expiredCount > 0 && (
            <button
              className="btn"
              style={{ padding: '8px 14px', fontSize: '0.88rem', color: '#ff4444', borderColor: '#ff4444' }}
              onClick={() => setIsCleanupOpen(true)}
            >
              Dọn dẹp {expiredCount} tài khoản quá hạn
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      {successMsg && (
        <div style={{
          padding: '10px 16px',
          borderRadius: 4,
          background: 'rgba(0, 204, 102, 0.15)',
          border: '1px solid #00cc66',
          color: '#00cc66',
          marginBottom: 16,
          fontWeight: 600,
          fontSize: '0.9rem'
        }}>
          ✓ {successMsg}
        </div>
      )}
      {errorMsg && (
        <div style={{
          padding: '10px 16px',
          borderRadius: 4,
          background: 'rgba(255, 68, 68, 0.15)',
          border: '1px solid #ff4444',
          color: '#ff4444',
          marginBottom: 16,
          fontWeight: 600,
          fontSize: '0.9rem'
        }}>
          ✕ {errorMsg}
        </div>
      )}

      {/* Quick Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Tổng số tài khoản</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace' }}>{users.length}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Đang hoạt động (Còn hạn)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#00cc66', fontFamily: 'monospace' }}>{activeCount}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Đã hết hạn sử dụng</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#ff4444', fontFamily: 'monospace' }}>{expiredCount}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Tài khoản vĩnh viễn</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#5b9bd5', fontFamily: 'monospace' }}>{permanentCount}</div>
        </div>
      </div>

      {/* Users Table Sidebox */}
      <div className="sidebox">
        <div style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          background: 'var(--bg-table-header)'
        }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Danh sách người dùng</h3>
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: 3,
                border: '1px solid var(--border-primary)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem'
              }}
            >
              <option value="all">Tất cả trạng thái ({users.length})</option>
              <option value="active">Đang hoạt động ({activeCount})</option>
              <option value="expired">Đã hết hạn ({expiredCount})</option>
              <option value="permanent">Vĩnh viễn ({permanentCount})</option>
            </select>
          </div>

          <input
            type="text"
            placeholder="Tìm theo username hoặc email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              padding: '4px 10px',
              borderRadius: 3,
              border: '1px solid var(--border-primary)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              width: 240
            }}
          />
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải danh sách người dùng...</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table striped" style={{ width: '100%', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th style={{ width: 60 }}>ID</th>
                  <th>Tên đăng nhập (Username)</th>
                  <th>Email</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Vai trò</th>
                  <th style={{ width: 140 }}>Ngày tạo</th>
                  <th style={{ width: 190 }}>Thời hạn sử dụng</th>
                  <th style={{ width: 90, textAlign: 'center' }}>Bài đã nộp</th>
                  <th style={{ width: 90, textAlign: 'right' }}>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map(u => {
                  const daysLeft = getDaysLeft(u.expires_at);
                  return (
                    <tr key={u.id} style={{ opacity: u.is_expired ? 0.65 : 1 }}>
                      <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>{u.id}</td>
                      <td>
                        <span style={{ fontWeight: 700, fontFamily: 'monospace', color: u.is_admin ? '#ffaa00' : 'var(--text-primary)' }}>
                          {u.username}
                        </span>
                        {u.is_admin && (
                          <span style={{ marginLeft: 6, fontSize: '0.68rem', padding: '1px 5px', borderRadius: 3, background: 'rgba(255, 170, 0, 0.2)', color: '#ffaa00', fontWeight: 600 }}>
                            ADMIN
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>{u.email}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: u.is_admin ? '#ffaa00' : 'var(--text-muted)' }}>
                          {u.is_admin ? 'Quản trị' : 'Thí sinh'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatDate(u.created_at)}
                      </td>
                      <td>
                        {!u.expires_at ? (
                          <span style={{
                            fontSize: '0.72rem',
                            padding: '2px 6px',
                            borderRadius: 3,
                            background: 'rgba(91, 155, 213, 0.15)',
                            color: '#5b9bd5',
                            fontWeight: 600
                          }}>
                            Vĩnh viễn
                          </span>
                        ) : u.is_expired ? (
                          <div>
                            <span style={{
                              fontSize: '0.72rem',
                              padding: '2px 6px',
                              borderRadius: 3,
                              background: 'rgba(255, 68, 68, 0.2)',
                              color: '#ff4444',
                              fontWeight: 600
                            }}>
                              Đã hết hạn
                            </span>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              {formatDate(u.expires_at)}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span style={{
                              fontSize: '0.72rem',
                              padding: '2px 6px',
                              borderRadius: 3,
                              background: 'rgba(0, 204, 102, 0.15)',
                              color: '#00cc66',
                              fontWeight: 600
                            }}>
                              Còn {daysLeft} ngày
                            </span>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              Hết hạn: {formatDate(u.expires_at)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{u.submission_count}</td>
                      <td style={{ textAlign: 'right' }}>
                        {u.id !== user.id && (
                          <button
                            className="btn"
                            style={{ padding: '2px 8px', fontSize: '0.72rem', color: '#ff4444', borderColor: '#ff444444' }}
                            onClick={() => setDeleteTarget(u)}
                            title="Xóa tài khoản này"
                          >
                            Xóa
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ===== MODAL: TỰ ĐỘNG GEN TÀI KHOẢN HÀNG LOẠT ===== */}
      {isGenModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: 20
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-primary)',
            borderRadius: 6,
            width: '100%',
            maxWidth: 720,
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
          }}>
            {/* Header */}
            <div style={{
              padding: '14px 20px',
              borderBottom: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                  Tự Động Sinh Tài Khoản Hàng Loạt
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Sinh tự động danh sách username, mật khẩu ngẫu nhiên an toàn và thiết lập thời hạn sử dụng.
                </div>
              </div>
              <button
                onClick={() => setIsGenModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {!generatedList ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Số lượng */}
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>
                      Số lượng tài khoản cần tạo:
                    </label>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {[10, 20, 30, 50].map(cnt => (
                        <button
                          key={cnt}
                          type="button"
                          className={`btn ${genCount === cnt ? 'btn-primary' : ''}`}
                          style={{ padding: '6px 14px', fontSize: '0.85rem' }}
                          onClick={() => setGenCount(cnt)}
                        >
                          {cnt} tài khoản
                        </button>
                      ))}
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={genCount}
                        onChange={e => setGenCount(parseInt(e.target.value) || 1)}
                        style={{
                          width: 80,
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace'
                        }}
                      />
                    </div>
                  </div>

                  {/* Tiền tố */}
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>
                      Tiền tố tên đăng nhập (Username Prefix):
                    </label>
                    <input
                      type="text"
                      value={genPrefix}
                      onChange={e => setGenPrefix(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="contestant"
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 3,
                        color: 'var(--text-primary)',
                        fontFamily: 'monospace'
                      }}
                    />
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Mẫu tên sinh ra: <code style={{ color: '#5b9bd5' }}>{genPrefix || 'contestant'}_01</code>, <code style={{ color: '#5b9bd5' }}>{genPrefix || 'contestant'}_02</code>...
                    </div>
                  </div>

                  {/* Thời hạn sử dụng */}
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>
                      Thời hạn sử dụng tài khoản:
                    </label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="expiryMode"
                          value="3_months"
                          checked={genExpiryMode === '3_months'}
                          onChange={() => setGenExpiryMode('3_months')}
                        />
                        <span><strong>Mặc định: 3 tháng</strong> (90 ngày kể từ lúc tạo)</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="expiryMode"
                          value="days"
                          checked={genExpiryMode === 'days'}
                          onChange={() => setGenExpiryMode('days')}
                        />
                        <span>Theo số ngày tùy chỉnh:</span>
                        {genExpiryMode === 'days' && (
                          <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <input
                              type="number"
                              min="1"
                              max="365"
                              value={genExpiryDays}
                              onChange={e => setGenExpiryDays(parseInt(e.target.value) || 1)}
                              style={{
                                width: 70,
                                padding: '3px 8px',
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: 3,
                                color: 'var(--text-primary)',
                                fontFamily: 'monospace'
                              }}
                            />
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ngày</span>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              (Gợi ý: 1 ngày cho contest, 7 ngày cho tuần thi)
                            </span>
                          </div>
                        )}
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="expiryMode"
                          value="permanent"
                          checked={genExpiryMode === 'permanent'}
                          onChange={() => setGenExpiryMode('permanent')}
                        />
                        <span><strong>Vĩnh viễn</strong> (Tài khoản không bao giờ hết hạn)</span>
                      </label>
                    </div>
                  </div>

                  <div style={{
                    padding: '10px 14px',
                    borderRadius: 4,
                    background: 'rgba(91, 155, 213, 0.1)',
                    border: '1px solid #5b9bd5',
                    fontSize: '0.82rem',
                    color: '#5b9bd5'
                  }}>
                    Lưu ý: Mật khẩu sẽ được sinh ngẫu nhiên 8 ký tự an toàn. Sau khi tạo, bạn có thể tải ngay file Excel (.xlsx) để phát cho thí sinh.
                  </div>
                </div>
              ) : (
                /* Kết quả sau khi tạo */
                <div>
                  <div style={{
                    padding: '12px 16px',
                    background: 'rgba(0, 204, 102, 0.15)',
                    border: '1px solid #00cc66',
                    borderRadius: 4,
                    marginBottom: 16,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div>
                      <h4 style={{ margin: '0 0 4px', color: '#00cc66' }}>Đã tạo thành công {generatedList.length} tài khoản!</h4>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        Thời hạn sử dụng: {generatedList[0]?.expires_at || 'Vĩnh viễn'}
                      </div>
                    </div>
                    <button
                      className="btn btn-primary"
                      style={{ background: '#00cc66', borderColor: '#00cc66', fontWeight: 700 }}
                      onClick={() => handleExportExcel(generatedList)}
                    >
                      Tải file Excel (.xlsx)
                    </button>
                  </div>

                  <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: 8 }}>
                    Danh sách tài khoản và mật khẩu ban đầu:
                  </div>
                  <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid var(--border-secondary)', borderRadius: 4 }}>
                    <table className="table striped" style={{ width: '100%', fontSize: '0.82rem', fontFamily: 'monospace' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-table-header)' }}>
                          <th style={{ width: 40 }}>#</th>
                          <th>Tên đăng nhập (Username)</th>
                          <th>Mật khẩu (Password)</th>
                          <th>Thời hạn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {generatedList.map((u, i) => (
                          <tr key={i}>
                            <td style={{ color: 'var(--text-muted)' }}>{i + 1}</td>
                            <td style={{ fontWeight: 700, color: '#5b9bd5' }}>{u.username}</td>
                            <td style={{ fontWeight: 700, color: '#ffaa00' }}>{u.password}</td>
                            <td style={{ color: '#00cc66' }}>{u.expires_at}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              background: 'var(--bg-table-header)'
            }}>
              {!generatedList ? (
                <>
                  <button type="button" className="btn" onClick={() => setIsGenModalOpen(false)}>
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ background: '#00cc66', borderColor: '#00cc66', fontWeight: 700 }}
                    onClick={handleBatchGenerate}
                    disabled={generating}
                  >
                    {generating ? 'Đang tạo tài khoản...' : 'Bắt đầu tạo tài khoản'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => { setIsGenModalOpen(false); setGeneratedList(null); }}
                >
                  Hoàn tất & Đóng
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL XÓA 1 TÀI KHOẢN ===== */}
      {deleteTarget && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: 20
        }}>
          <div className="sidebox" style={{ maxWidth: 450, padding: 20 }}>
            <h3 style={{ margin: '0 0 10px', color: '#ff4444' }}>Xác nhận xóa tài khoản</h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
              Bạn có chắc chắn muốn xóa tài khoản <strong style={{ color: '#5b9bd5' }}>{deleteTarget.username}</strong>?
              Hành động này sẽ xóa vĩnh viễn tài khoản cùng toàn bộ lịch sử bài nộp của người dùng này.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Hủy
              </button>
              <button
                className="btn"
                style={{ background: '#ff4444', color: '#fff', borderColor: '#ff4444' }}
                onClick={handleDeleteUser}
                disabled={deleting}
              >
                {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL DỌN DẸP QUÁ HẠN ===== */}
      {isCleanupOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: 20
        }}>
          <div className="sidebox" style={{ maxWidth: 450, padding: 20 }}>
            <h3 style={{ margin: '0 0 10px', color: '#ff4444' }}>Dọn dẹp tài khoản quá hạn</h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
              Hệ thống tìm thấy <strong>{expiredCount}</strong> tài khoản đã hết hạn sử dụng.
              Bạn có muốn xóa toàn bộ các tài khoản này để giải phóng dung lượng không?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn" onClick={() => setIsCleanupOpen(false)} disabled={cleaning}>
                Hủy
              </button>
              <button
                className="btn"
                style={{ background: '#ff4444', color: '#fff', borderColor: '#ff4444' }}
                onClick={handleCleanupExpired}
                disabled={cleaning}
              >
                {cleaning ? 'Đang dọn dẹp...' : `Xác nhận xóa ${expiredCount} tài khoản`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
