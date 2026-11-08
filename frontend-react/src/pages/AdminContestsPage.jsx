import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API } from '../api';

export default function AdminContestsPage() {
  const { user, token } = useAuth();
  const [contests, setContests] = useState([]);
  const [availableProblems, setAvailableProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [editId, setEditId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [problemSearch, setProblemSearch] = useState('');

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Helper to format ISO to datetime-local input string (YYYY-MM-DDTHH:mm)
  const toDatetimeLocal = (isoStr) => {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // Helper to set default start and end times
  const getDefaultTimes = () => {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    const start = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now
    const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000); // +7 days
    return {
      start: toDatetimeLocal(start.toISOString()),
      end: toDatetimeLocal(end.toISOString())
    };
  };

  // Load data
  const loadData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [contestsData, problemsData] = await Promise.all([
        API.getAdminContests(token),
        API.getAdminProblems(token)
      ]);
      setContests(contestsData || []);
      setAvailableProblems(problemsData || []);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải dữ liệu kỳ thi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  // Open Create Modal
  const handleOpenCreate = () => {
    const def = getDefaultTimes();
    setModalMode('create');
    setEditId(null);
    setName('');
    setDescription('');
    setStartTime(def.start);
    setEndTime(def.end);
    setIsPublic(true);
    setSelectedCodes([]);
    setProblemSearch('');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (contest) => {
    setModalMode('edit');
    setEditId(contest.id);
    setName(contest.name);
    setDescription(contest.description || '');
    setStartTime(toDatetimeLocal(contest.start_time));
    setEndTime(toDatetimeLocal(contest.end_time));
    setIsPublic(contest.is_public);
    setSelectedCodes(contest.problems?.map(p => p.code) || []);
    setProblemSearch('');
    setErrorMsg('');
    setIsModalOpen(true);
  };

  // Toggle problem selection
  const handleToggleCode = (code) => {
    setSelectedCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  // Save Contest (Create or Edit)
  const handleSaveContest = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên kỳ thi');
      return;
    }
    if (!startTime || !endTime) {
      setErrorMsg('Vui lòng chọn thời gian bắt đầu và kết thúc');
      return;
    }
    if (new Date(startTime) >= new Date(endTime)) {
      setErrorMsg('Thời gian bắt đầu phải trước thời gian kết thúc');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        // datetime-local là giờ trên máy người dùng; gửi ISO UTC để backend
        // không hiểu nhầm giờ địa phương thành UTC.
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        is_public: isPublic,
        problem_codes: selectedCodes
      };

      if (modalMode === 'create') {
        const res = await API.createContest(payload, token);
        setSuccessMsg(res.message || 'Tạo kỳ thi thành công!');
      } else {
        const res = await API.updateContest(editId, payload, token);
        setSuccessMsg(res.message || 'Cập nhật kỳ thi thành công!');
      }

      setIsModalOpen(false);
      await loadData();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Có lỗi xảy ra khi lưu kỳ thi');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Public state
  const handleTogglePublic = async (contestId) => {
    try {
      const res = await API.toggleContestPublic(contestId, token);
      setContests(prev => prev.map(c => c.id === contestId ? { ...c, is_public: res.is_public } : c));
      setSuccessMsg(`Đã ${res.is_public ? 'mở công khai' : 'ẩn'} kỳ thi`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  // Toggle Reveal Private LB
  const handleToggleReveal = async (contestId) => {
    try {
      const res = await API.toggleContestReveal(contestId, token);
      setContests(prev => prev.map(c => c.id === contestId ? { ...c, private_revealed: res.private_revealed } : c));
      setSuccessMsg(`Đã ${res.private_revealed ? 'công bố' : 'ẩn'} điểm Private Leaderboard`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  // Delete Contest
  const handleDeleteContest = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await API.deleteContest(deleteTarget.id, token);
      setSuccessMsg(`Đã xóa kỳ thi "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await loadData();
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    } finally {
      setDeleting(false);
    }
  };

  // Check Admin permission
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

  // Filter contests
  const filteredContests = contests.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(search.toLowerCase()))
  );

  const ongoingCount = contests.filter(c => c.status === 'ongoing').length;
  const upcomingCount = contests.filter(c => c.status === 'upcoming').length;
  const endedCount = contests.filter(c => c.status === 'ended').length;

  const filteredProblemsInModal = availableProblems.filter(p =>
    p.code.toLowerCase().includes(problemSearch.toLowerCase()) ||
    p.name.toLowerCase().includes(problemSearch.toLowerCase())
  );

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
          Quản trị Kỳ thi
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
            Quản Trị Kỳ Thi & Đấu Trường
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Tạo kỳ thi mới, thiết lập thời gian bắt đầu/kết thúc, chọn bài tập và quản lý công bố kết quả.
          </p>
        </div>
        <button
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontWeight: 600, fontSize: '0.9rem' }}
          onClick={handleOpenCreate}
        >
          + Tạo kỳ thi mới
        </button>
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

      {/* Stat Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: 14,
        marginBottom: 20
      }}>
        <div className="sidebox" style={{ padding: '14px 18px', textAlign: 'center' }}>
          <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#5b9bd5', fontFamily: 'monospace' }}>
            {contests.length}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>Tổng số kỳ thi</div>
        </div>
        <div className="sidebox" style={{ padding: '14px 18px', textAlign: 'center' }}>
          <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#00cc66', fontFamily: 'monospace' }}>
            {ongoingCount}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>Đang diễn ra</div>
        </div>
        <div className="sidebox" style={{ padding: '14px 18px', textAlign: 'center' }}>
          <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#ffaa00', fontFamily: 'monospace' }}>
            {upcomingCount}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>Sắp diễn ra</div>
        </div>
        <div className="sidebox" style={{ padding: '14px 18px', textAlign: 'center' }}>
          <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#888', fontFamily: 'monospace' }}>
            {endedCount}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>Đã kết thúc</div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="sidebox" style={{ padding: 0, overflow: 'hidden' }}>
        {/* Table Filter Toolbar */}
        <div style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap'
        }}>
          <input
            type="text"
            placeholder="Tìm kiếm tên kỳ thi..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              padding: '6px 12px',
              fontSize: '0.85rem',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-primary)',
              borderRadius: 4,
              color: 'var(--text-primary)',
              minWidth: 260
            }}
          />
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Hiển thị <strong>{filteredContests.length}</strong> / {contests.length} kỳ thi
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải danh sách kỳ thi...</div>
        ) : filteredContests.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Chưa có kỳ thi nào được tạo. Nhấn "Tạo kỳ thi mới" để bắt đầu!
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table striped" style={{ width: '100%', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th style={{ width: 60, textAlign: 'center' }}>ID</th>
                  <th>Tên kỳ thi & Thời gian</th>
                  <th style={{ width: 220 }}>Bài tập được gán</th>
                  <th style={{ width: 100, textAlign: 'center' }}>Thí sinh / Lượt nộp</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Trạng thái</th>
                  <th style={{ width: 120, textAlign: 'center' }}>Công khai</th>
                  <th style={{ width: 120, textAlign: 'center' }}>Điểm Private</th>
                  <th style={{ width: 160, textAlign: 'right' }}>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filteredContests.map(c => {
                  const statusBadges = {
                    ongoing: { label: 'Đang diễn ra', color: '#00cc66', bg: 'rgba(0,204,102,0.15)' },
                    upcoming: { label: 'Sắp diễn ra', color: '#5b9bd5', bg: 'rgba(91,155,213,0.15)' },
                    ended: { label: 'Đã kết thúc', color: '#888', bg: 'rgba(255,255,255,0.06)' },
                  };
                  const badge = statusBadges[c.status] || statusBadges.ended;

                  const start = new Date(c.start_time);
                  const end = new Date(c.end_time);

                  return (
                    <tr key={c.id}>
                      <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-muted)' }}>
                        #{c.id}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#5b9bd5', marginBottom: 3 }}>
                          <Link to={`/contests/${c.id}`} style={{ textDecoration: 'none', color: '#5b9bd5' }}>
                            {c.name}
                          </Link>
                        </div>
                        {c.description && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4, maxHeight: 32, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {c.description.slice(0, 100)}
                          </div>
                        )}
                        <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                          {start.toLocaleDateString('vi')} {start.toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' })}
                          {' ➔ '}
                          {end.toLocaleDateString('vi')} {end.toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td>
                        {c.problems && c.problems.length > 0 ? (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {c.problems.map(p => (
                              <span
                                key={p.code}
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '2px 6px',
                                  borderRadius: 3,
                                  fontFamily: 'monospace',
                                  background: p.is_public ? 'rgba(91, 155, 213, 0.15)' : 'rgba(255, 170, 0, 0.18)',
                                  border: p.is_public ? '1px solid rgba(91, 155, 213, 0.3)' : '1px solid rgba(255, 170, 0, 0.4)',
                                  color: p.is_public ? '#5b9bd5' : '#ffaa00'
                                }}
                                title={`${p.name} (${p.metric}) - ${p.is_public ? 'Công khai' : 'Private (Chỉ thi)'}`}
                              >
                                {p.code}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            Chưa gán bài nào
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>
                        <div><strong>{c.participant_count || 0}</strong> thí sinh</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.submission_count || 0} bài nộp</div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 3,
                          background: badge.bg,
                          color: badge.color,
                          whiteSpace: 'nowrap'
                        }}>
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleTogglePublic(c.id)}
                          style={{
                            cursor: 'pointer',
                            padding: '3px 10px',
                            borderRadius: 12,
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            border: 'none',
                            background: c.is_public ? 'rgba(0, 204, 102, 0.2)' : 'rgba(255, 68, 68, 0.2)',
                            color: c.is_public ? '#00cc66' : '#ff4444',
                            transition: 'all 0.2s ease',
                            whiteSpace: 'nowrap'
                          }}
                          title="Bấm để bật/tắt hiển thị kỳ thi với thí sinh"
                        >
                          {c.is_public ? '● Mở công khai' : '○ Đã ẩn'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleReveal(c.id)}
                          style={{
                            cursor: 'pointer',
                            padding: '3px 10px',
                            borderRadius: 12,
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            border: 'none',
                            background: c.private_revealed ? 'rgba(0, 204, 102, 0.2)' : 'rgba(255, 170, 0, 0.2)',
                            color: c.private_revealed ? '#00cc66' : '#ffaa00',
                            transition: 'all 0.2s ease',
                            whiteSpace: 'nowrap'
                          }}
                          title="Bấm để công bố điểm Private Leaderboard (70% còn lại)"
                        >
                          {c.private_revealed ? 'Đã công bố' : 'Chưa công bố'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <Link
                            to={`/contests/${c.id}`}
                            className="btn"
                            style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                            title="Xem trang thi đấu của thí sinh"
                          >
                            Xem
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(c)}
                            className="btn"
                            style={{ padding: '3px 8px', fontSize: '0.75rem', background: 'rgba(91, 155, 213, 0.15)', color: '#5b9bd5', border: '1px solid rgba(91, 155, 213, 0.3)' }}
                            title="Chỉnh sửa kỳ thi"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="btn"
                            style={{ padding: '3px 8px', fontSize: '0.75rem', background: 'rgba(255, 68, 68, 0.15)', color: '#ff4444', border: '1px solid rgba(255, 68, 68, 0.3)' }}
                            title="Xóa kỳ thi"
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ===== CREATE / EDIT MODAL ===== */}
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
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0,0,0,0.6)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                {modalMode === 'create' ? 'Tạo kỳ thi mới' : `Chỉnh sửa kỳ thi #${editId}`}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {errorMsg && (
                <div style={{
                  padding: '8px 12px',
                  borderRadius: 4,
                  background: 'rgba(255, 68, 68, 0.15)',
                  border: '1px solid #ff4444',
                  color: '#ff4444',
                  marginBottom: 14,
                  fontSize: '0.85rem'
                }}>
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSaveContest} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Contest Name */}
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                    Tên kỳ thi <span style={{ color: '#ff4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: AI Battle 2026 - Vòng loại Quốc gia"
                    value={name}
                    onChange={e => setName(e.target.value)}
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

                {/* Description */}
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                    Mô tả & Thể lệ kỳ thi
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả mục đích, quy định làm bài, đối tượng tham gia..."
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 4,
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'inherit'
                    }}
                  />
                </div>

                {/* Time Range */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Thời gian bắt đầu <span style={{ color: '#ff4444' }}>*</span>
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={startTime}
                      onChange={e => setStartTime(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 4,
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Thời gian kết thúc <span style={{ color: '#ff4444' }}>*</span>
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={endTime}
                      onChange={e => setEndTime(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 4,
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem'
                      }}
                    />
                  </div>
                </div>

                {/* Is Public Contest */}
                <div style={{
                  padding: '10px 14px',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: 4
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={e => setIsPublic(e.target.checked)}
                      style={{ width: 17, height: 17, cursor: 'pointer', accentColor: '#00cc66' }}
                    />
                    <span>Công khai kỳ thi trên trang Đấu trường (/contests)</span>
                  </label>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4, marginLeft: 27 }}>
                    Nếu tắt, chỉ những thí sinh có liên kết trực tiếp mới vào được kỳ thi.
                  </div>
                </div>

                {/* Problem Selection Section */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Chọn bài tập đưa vào kỳ thi ({selectedCodes.length} đã chọn)
                    </label>
                    <input
                      type="text"
                      placeholder="Lọc bài tập..."
                      value={problemSearch}
                      onChange={e => setProblemSearch(e.target.value)}
                      style={{
                        padding: '3px 8px',
                        fontSize: '0.78rem',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 3,
                        color: 'var(--text-primary)',
                        width: 160
                      }}
                    />
                  </div>

                  <div style={{
                    maxHeight: 220,
                    overflowY: 'auto',
                    border: '1px solid var(--border-primary)',
                    borderRadius: 4,
                    background: 'var(--bg-primary)',
                    padding: 6
                  }}>
                    {filteredProblemsInModal.length === 0 ? (
                      <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        Không tìm thấy bài tập nào.
                      </div>
                    ) : (
                      filteredProblemsInModal.map(p => {
                        const isChecked = selectedCodes.includes(p.code);
                        return (
                          <div
                            key={p.code}
                            onClick={() => handleToggleCode(p.code)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 10px',
                              borderRadius: 4,
                              cursor: 'pointer',
                              background: isChecked ? 'rgba(0, 204, 102, 0.08)' : 'transparent',
                              borderBottom: '1px solid var(--border-secondary)',
                              transition: 'background 0.15s ease'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}} // Handled by parent div
                                style={{ cursor: 'pointer', accentColor: '#00cc66' }}
                              />
                              <div>
                                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#5b9bd5', marginRight: 8 }}>
                                  {p.code}
                                </span>
                                <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                                  {p.name}
                                </span>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{
                                fontSize: '0.72rem',
                                padding: '1px 6px',
                                borderRadius: 3,
                                fontFamily: 'monospace',
                                color: '#ffaa00',
                                background: 'rgba(255, 170, 0, 0.1)'
                              }}>
                                {p.metric}
                              </span>
                              <span style={{
                                fontSize: '0.72rem',
                                padding: '1px 6px',
                                borderRadius: 3,
                                fontWeight: 600,
                                background: p.is_public ? 'rgba(91, 155, 213, 0.15)' : 'rgba(255, 170, 0, 0.2)',
                                color: p.is_public ? '#5b9bd5' : '#ffaa00'
                              }}>
                                {p.is_public ? 'Public' : 'Private'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    💡 Mẹo: Bạn có thể chọn các bài tập ở chế độ <strong>Private</strong> để bài tập chỉ hiển thị và nộp được trong kỳ thi này!
                  </div>
                </div>

                {/* Modal Footer Buttons */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 10,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border-secondary)'
                }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="btn"
                    style={{ padding: '7px 16px', fontSize: '0.85rem' }}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn-primary"
                    style={{ padding: '7px 20px', fontSize: '0.85rem', fontWeight: 600 }}
                  >
                    {submitting ? 'Đang lưu...' : modalMode === 'create' ? 'Tạo kỳ thi' : 'Cập nhật kỳ thi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===== DELETE CONFIRM MODAL ===== */}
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
            border: '1px solid #ff4444',
            borderRadius: 6,
            width: '100%',
            maxWidth: 440,
            padding: 24,
            boxShadow: '0 10px 40px rgba(0,0,0,0.6)'
          }}>
            <h3 style={{ color: '#ff4444', margin: '0 0 12px' }}>
              Xác nhận xóa kỳ thi
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5, margin: '0 0 20px' }}>
              Bạn có chắc chắn muốn xóa kỳ thi <strong>"{deleteTarget.name}"</strong>?
              Hành động này sẽ gỡ toàn bộ bài tập và bài nộp liên quan khỏi kỳ thi.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn"
                style={{ padding: '6px 14px', fontSize: '0.85rem' }}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteContest}
                className="btn"
                style={{
                  padding: '6px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  background: '#ff4444',
                  color: '#fff',
                  border: 'none'
                }}
              >
                {deleting ? 'Đang xóa...' : 'Xóa kỳ thi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
