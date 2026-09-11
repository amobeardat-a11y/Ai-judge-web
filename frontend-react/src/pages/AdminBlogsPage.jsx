import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API, formatDate } from '../api';

export default function AdminBlogsPage() {
  const { user, token } = useAuth();
  const [blogs, setBlogs] = useState([]);
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterContest, setFilterContest] = useState('all');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalTab, setModalTab] = useState('edit'); // 'edit' | 'preview'

  // Form Fields
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contestId, setContestId] = useState('');
  const [isSticky, setIsSticky] = useState(false);
  const [isPublished, setIsPublished] = useState(true);

  // Modal Delete
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [blogsData, contestsData] = await Promise.all([
        API.getBlogs(),
        API.getContests()
      ]);
      setBlogs(blogsData || []);
      setContests(contestsData || []);
    } catch (err) {
      setErrorMsg('Lỗi khi tải dữ liệu bài viết: ' + (err.message || ''));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingBlog(null);
    setTitle('');
    setBody('');
    setContestId('');
    setIsSticky(false);
    setIsPublished(true);
    setModalTab('edit');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const openEditModal = (b) => {
    setEditingBlog(b);
    setTitle(b.title || '');
    setBody(b.body || '');
    setContestId(b.contest_id ? String(b.contest_id) : '');
    setIsSticky(!!b.is_sticky);
    setIsPublished(b.is_published !== false);
    setModalTab('edit');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Vui lòng nhập tiêu đề bài viết.');
      return;
    }
    if (!body.trim()) {
      alert('Vui lòng nhập nội dung bài viết.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    const payload = {
      title: title.trim(),
      body: body.trim(),
      contest_id: contestId ? parseInt(contestId, 10) : null,
      is_sticky: isSticky,
      is_published: isPublished
    };

    try {
      if (editingBlog) {
        await API.updateBlog(editingBlog.id, payload, token);
        setSuccessMsg(`Đã cập nhật bài viết "${title}" thành công!`);
      } else {
        await API.createBlog(payload, token);
        setSuccessMsg(`Đã đăng bài viết "${title}" thành công!`);
      }
      setIsModalOpen(false);
      await loadData();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Thao tác không thành công');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await API.deleteBlog(deleteTarget.id, token);
      setSuccessMsg(`Đã xóa bài viết "${deleteTarget.title}"`);
      setDeleteTarget(null);
      await loadData();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi khi xóa bài viết');
    } finally {
      setDeleting(false);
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

  // Filter blogs
  const filteredBlogs = blogs.filter(b => {
    const matchSearch =
      b.title.toLowerCase().includes(search.toLowerCase()) ||
      b.body.toLowerCase().includes(search.toLowerCase()) ||
      (b.contest_name && b.contest_name.toLowerCase().includes(search.toLowerCase()));
    if (!matchSearch) return false;

    if (filterContest === 'global') return !b.contest_id;
    if (filterContest === 'contest') return !!b.contest_id;
    if (filterContest !== 'all') return b.contest_id === parseInt(filterContest, 10);

    return true;
  });

  return (
    <div id="page-container">
      {/* Navigation Tabs for Admin */}
      <div style={{ display: 'flex', gap: 10, borderBottom: '2px solid var(--border-secondary)', marginBottom: 20, flexWrap: 'wrap' }}>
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
          Quản trị Bài tập & Dataset
        </Link>
        <Link
          to="/admin/users"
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
          Quản lý Người dùng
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
          Quản lý Kỳ thi
        </Link>
        <Link
          to="/admin/blogs"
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
          Bài viết & Thông báo
        </Link>
      </div>

      {/* Top Banner */}
      <div className="sidebox" style={{ marginBottom: 20, borderLeft: '4px solid #00cc66' }}>
        <div style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 4px 0', color: 'var(--text-primary)' }}>
              Quản lý Bài viết & Thông báo Cuộc thi
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Đăng tải thông báo, hướng dẫn nộp bài hoặc tin tức gắn với các cuộc thi cụ thể hoặc hiển thị chung trên Trang chủ.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="btn btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 18px',
              fontSize: '0.88rem',
              fontWeight: 700,
              background: '#00cc66',
              border: 'none',
              borderRadius: 4,
              color: '#fff',
              cursor: 'pointer'
            }}
          >
            <span>+</span> Đăng bài viết mới
          </button>
        </div>
      </div>

      {/* Alert Messages */}
      {errorMsg && (
        <div style={{ padding: '10px 14px', marginBottom: 16, borderRadius: 4, background: 'rgba(255, 68, 68, 0.1)', border: '1px solid #ff4444', color: '#ff4444', fontSize: '0.86rem' }}>
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div style={{ padding: '10px 14px', marginBottom: 16, borderRadius: 4, background: 'rgba(0, 204, 102, 0.1)', border: '1px solid #00cc66', color: '#00cc66', fontSize: '0.86rem' }}>
          {successMsg}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="sidebox" style={{ marginBottom: 16 }}>
        <div style={{ padding: '12px 16px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 240px' }}>
            <input
              type="text"
              placeholder="Tìm kiếm bài viết theo tiêu đề, nội dung, kỳ thi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '7px 12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-primary)',
                borderRadius: 4,
                color: 'var(--text-primary)',
                fontSize: '0.86rem'
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Phân loại:</span>
            <select
              value={filterContest}
              onChange={(e) => setFilterContest(e.target.value)}
              style={{
                padding: '7px 12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-primary)',
                borderRadius: 4,
                color: 'var(--text-primary)',
                fontSize: '0.86rem'
              }}
            >
              <option value="all">Tất cả bài viết ({blogs.length})</option>
              <option value="global">Thông báo chung toàn hệ thống</option>
              <option value="contest">Gắn với cuộc thi</option>
              {contests.map(c => (
                <option key={c.id} value={String(c.id)}>Kỳ thi: {c.title}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="sidebox">
        {loading ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Đang tải danh sách bài viết...
          </div>
        ) : filteredBlogs.length === 0 ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Chưa có bài viết nào phù hợp.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 45, textAlign: 'center' }}>#</th>
                  <th>Tiêu đề & Nội dung</th>
                  <th style={{ width: 180 }}>Kỳ thi liên kết</th>
                  <th style={{ width: 110 }}>Tác giả</th>
                  <th style={{ width: 100, textAlign: 'center' }}>Ghim</th>
                  <th style={{ width: 140, textAlign: 'center' }}>Thời gian</th>
                  <th style={{ width: 130, textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredBlogs.map((b) => (
                  <tr key={b.id}>
                    <td style={{ textAlign: 'center', fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      {b.id}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        {b.is_sticky && (
                          <span style={{ color: '#ffaa00', fontSize: '0.9rem', fontWeight: 'bold' }} title="Được ghim lên đầu">
                            ★
                          </span>
                        )}
                        <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                          {b.title}
                        </span>
                        {!b.is_published && (
                          <span style={{ fontSize: '0.7rem', padding: '1px 5px', borderRadius: 3, background: 'rgba(255, 68, 68, 0.15)', color: '#ff4444', fontWeight: 600 }}>
                            Bản nháp
                          </span>
                        )}
                      </div>
                      <div style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: 420
                      }}>
                        {b.body}
                      </div>
                    </td>
                    <td>
                      {b.contest_id ? (
                        <Link
                          to={`/contests/${b.contest_id}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: '0.78rem',
                            padding: '3px 8px',
                            background: 'rgba(91, 155, 213, 0.12)',
                            color: '#5b9bd5',
                            border: '1px solid rgba(91, 155, 213, 0.3)',
                            borderRadius: 3,
                            fontWeight: 600,
                            textDecoration: 'none'
                          }}
                        >
                          🏆 {b.contest_name || `Kỳ thi #${b.contest_id}`}
                        </Link>
                      ) : (
                        <span style={{
                          fontSize: '0.76rem',
                          padding: '3px 8px',
                          background: 'var(--bg-table-header)',
                          color: 'var(--text-muted)',
                          borderRadius: 3,
                          border: '1px solid var(--border-secondary)'
                        }}>
                          🌐 Toàn hệ thống
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="rate-admin" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                        {b.author_username || 'admin'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {b.is_sticky ? (
                        <span style={{
                          fontSize: '0.74rem',
                          padding: '2px 7px',
                          borderRadius: 3,
                          background: 'rgba(255, 170, 0, 0.15)',
                          color: '#ffaa00',
                          fontWeight: 700
                        }}>
                          Đã ghim
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {formatDate(b.created_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => openEditModal(b)}
                          className="btn"
                          style={{
                            padding: '3px 9px',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                            background: 'var(--bg-button)',
                            border: '1px solid var(--border-primary)',
                            color: '#5b9bd5',
                            cursor: 'pointer'
                          }}
                        >
                          Sửa
                        </button>
                        <button
                          onClick={() => setDeleteTarget(b)}
                          className="btn"
                          style={{
                            padding: '3px 9px',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                            background: 'var(--bg-button)',
                            border: '1px solid rgba(255, 68, 68, 0.4)',
                            color: '#ff4444',
                            cursor: 'pointer'
                          }}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ===== MODAL TẠO / CHỈNH SỬA BÀI VIẾT ===== */}
      {isModalOpen && (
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
            maxWidth: 680,
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 8px 30px rgba(0,0,0,0.5)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '14px 20px',
              borderBottom: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {editingBlog ? `Chỉnh sửa bài viết #${editingBlog.id}` : 'Đăng bài viết / Thông báo mới'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer', padding: 4 }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Title */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Tiêu đề bài viết <span style={{ color: '#ff4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Thông báo thể lệ Cuộc thi Dự đoán Nhà đất TP.HCM..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 4,
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem'
                    }}
                  />
                </div>

                {/* Contest Association */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Gắn với Cuộc thi / Kỳ thi
                  </label>
                  <select
                    value={contestId}
                    onChange={(e) => setContestId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 4,
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem'
                    }}
                  >
                    <option value="">🌐 Thông báo chung (Toàn hệ thống)</option>
                    {contests.map(c => (
                      <option key={c.id} value={String(c.id)}>
                        🏆 [{c.id}] {c.title}
                      </option>
                    ))}
                  </select>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Nếu gắn với cuộc thi, bài viết sẽ có huy hiệu liên kết trực tiếp tới trang chi tiết cuộc thi.
                  </div>
                </div>

                {/* Sticky & Published Toggles */}
                <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', background: 'var(--bg-table-header)', padding: '10px 14px', borderRadius: 4 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isSticky}
                      onChange={(e) => setIsSticky(e.target.checked)}
                    />
                    <span style={{ color: isSticky ? '#ffaa00' : 'var(--text-primary)' }}>
                      ★ Ghim lên đầu trang chủ
                    </span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                    />
                    <span style={{ color: isPublished ? '#00cc66' : 'var(--text-muted)' }}>
                      ✓ Công khai cho tất cả người dùng
                    </span>
                  </label>
                </div>

                {/* Content Tabs (Edit / Preview) */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Nội dung bài viết <span style={{ color: '#ff4444' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        onClick={() => setModalTab('edit')}
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.75rem',
                          background: modalTab === 'edit' ? '#00cc66' : 'var(--bg-button)',
                          color: modalTab === 'edit' ? '#fff' : 'var(--text-secondary)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          cursor: 'pointer'
                        }}
                      >
                        Soạn thảo
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalTab('preview')}
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.75rem',
                          background: modalTab === 'preview' ? '#00cc66' : 'var(--bg-button)',
                          color: modalTab === 'preview' ? '#fff' : 'var(--text-secondary)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          cursor: 'pointer'
                        }}
                      >
                        Xem trước
                      </button>
                    </div>
                  </div>

                  {modalTab === 'edit' ? (
                    <textarea
                      required
                      rows={9}
                      placeholder="Nhập nội dung chi tiết bài viết, thông báo, hướng dẫn nộp bài..."
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 4,
                        color: 'var(--text-primary)',
                        fontSize: '0.88rem',
                        lineHeight: 1.5,
                        resize: 'vertical',
                        fontFamily: 'inherit'
                      }}
                    />
                  ) : (
                    <div style={{
                      minHeight: 180,
                      maxHeight: 240,
                      overflowY: 'auto',
                      padding: '10px 14px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 4,
                      fontSize: '0.88rem',
                      lineHeight: 1.6
                    }}>
                      {body ? (
                        body.split('\n').map((line, idx) => (
                          line ? <p key={idx} style={{ margin: '0 0 8px 0' }}>{line}</p> : <br key={idx} />
                        ))
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Chưa có nội dung xem trước.</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{
                padding: '12px 20px',
                borderTop: '1px solid var(--border-secondary)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                background: 'var(--bg-table-header)'
              }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn"
                  style={{ padding: '6px 16px', fontSize: '0.86rem', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{
                    padding: '6px 20px',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    background: '#00cc66',
                    border: 'none',
                    color: '#fff',
                    cursor: submitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {submitting ? 'Đang lưu...' : (editingBlog ? 'Cập nhật' : 'Đăng bài')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== MODAL XÁC NHẬN XÓA ===== */}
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
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-primary)',
            borderRadius: 6,
            width: '100%',
            maxWidth: 450,
            padding: 20,
            boxShadow: '0 8px 30px rgba(0,0,0,0.5)'
          }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', color: '#ff4444' }}>
              Xác nhận xóa bài viết?
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
              Bạn có chắc chắn muốn xóa bài viết <strong>"{deleteTarget.title}"</strong>?
              Hành động này không thể hoàn tác.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn"
                style={{ padding: '6px 14px', fontSize: '0.84rem' }}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="btn"
                style={{
                  padding: '6px 16px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  background: '#ff4444',
                  border: 'none',
                  color: '#fff',
                  cursor: deleting ? 'not-allowed' : 'pointer'
                }}
              >
                {deleting ? 'Đang xóa...' : 'Xóa bài viết'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
