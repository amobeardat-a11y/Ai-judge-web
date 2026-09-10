import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API, timeAgo, formatDate, getScoreLevel, formatScore } from '../api';

const METRIC_LABELS = {
  accuracy: 'Accuracy',
  f1_macro: 'F1 Macro',
  f1_binary: 'F1 Binary',
  f1_weighted: 'F1 Weighted',
  rmse: 'RMSE',
  mae: 'MAE',
  auc_roc: 'AUC-ROC'
};

const PROBLEM_LIST = [
  { code: 'AI-001', name: 'Titanic Survival' },
  { code: 'AI-002', name: 'Iris Flower' },
  { code: 'AI-003', name: 'Diabetes Risk' },
  { code: 'AI-004', name: 'Boston Housing' },
  { code: 'AI-005', name: 'Stroke Prediction' },
  { code: 'AI-006', name: 'IMDb Sentiment' },
  { code: 'AI-007', name: 'Heart Disease' },
  { code: 'AI-008', name: 'Breast Cancer' },
  { code: 'AI-009', name: 'Customer Churn' },
  { code: 'AI-010', name: 'Bank Marketing' },
  { code: 'AI-011', name: 'California Housing' },
];

function SubResult({ status, score, metric }) {
  const info = getScoreLevel(score, metric);
  const scoreText = formatScore(score, metric);

  return (
    <div className="sub-result" style={{ minWidth: 100, textAlign: 'center' }}>
      <div className="score" style={{ fontSize: '0.98rem', fontWeight: 700, color: info.color, fontFamily: 'monospace' }}>
        {scoreText}
      </div>
      <div className="state" style={{ marginTop: 2 }}>
        <span style={{
          fontSize: '0.72rem',
          padding: '1px 6px',
          borderRadius: 3,
          background: `${info.color}22`,
          color: info.color,
          fontWeight: 600,
          border: `1px solid ${info.color}44`
        }}>
          {info.label}
        </span>
      </div>
    </div>
  );
}

export default function SubmissionsPage() {
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [submissions, setSubmissions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Active Tab: 'all' or 'mine'
  const isMine = searchParams.get('mine') === '1' || searchParams.get('mine') === 'true';
  const page = parseInt(searchParams.get('page') || '1');
  const codeFilter = searchParams.get('code') || '';
  const statusFilter = searchParams.get('status') || '';
  const userFilter = searchParams.get('username') || '';

  // Preview Modal State
  const [previewSub, setPreviewSub] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewError, setPreviewError] = useState('');

  const fetchSubmissions = () => {
    setLoading(true);
    const params = {
      page,
      page_size: 30,
      code: codeFilter,
      status: statusFilter,
      username: userFilter,
      mine: isMine
    };
    API.getSubmissions(params, token)
      .then(data => {
        setSubmissions(data.items || []);
        setTotal(data.total || 0);
        setLoading(false);
      })
      .catch(() => {
        setSubmissions([]);
        setTotal(0);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchSubmissions();
  }, [page, codeFilter, statusFilter, userFilter, isMine, token]);

  const setTab = (mineTab) => {
    const next = new URLSearchParams(searchParams);
    if (mineTab) {
      next.set('mine', '1');
    } else {
      next.delete('mine');
    }
    next.set('page', '1');
    setSearchParams(next);
  };

  const handleFilterChange = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.set('page', '1');
    setSearchParams(next);
  };

  const openPreview = async (sub) => {
    setPreviewSub(sub);
    setPreviewLoading(true);
    setPreviewError('');
    setPreviewData(null);
    try {
      const data = await API.previewSubmission(sub.id, token);
      setPreviewData(data);
    } catch (err) {
      setPreviewError(err.message || 'Không thể xem nội dung bài nộp.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const totalPages = Math.ceil(total / 30) || 1;

  // Calculate high/medium/low counts
  const highCount = submissions.filter(s => (s.public_score || 0) >= 0.8).length;
  const medCount = submissions.filter(s => (s.public_score || 0) >= 0.5 && (s.public_score || 0) < 0.8).length;
  const lowCount = submissions.filter(s => s.public_score !== null && (s.public_score || 0) < 0.5).length;

  return (
    <div id="page-container">
      {/* Top Header & Tabs */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{isMine ? '📁 Bài nộp của tôi' : '📋 Tất cả bài nộp'}</span>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              ({total} bài nộp)
            </span>
          </h2>
        </div>

        {/* Tab Switcher */}
        <div className="tabs">
          <ul>
            <li className={`tab ${!isMine ? 'active' : ''}`}>
              <a href="#" onClick={(e) => { e.preventDefault(); setTab(false); }}>
                🌐 Tất cả bài nộp
              </a>
            </li>
            <li className={`tab ${isMine ? 'active' : ''}`}>
              <a href="#" onClick={(e) => { e.preventDefault(); setTab(true); }}>
                👤 Bài nộp của tôi {user && <span style={{ marginLeft: 4, background: '#00cc6633', color: '#00cc66', padding: '1px 6px', borderRadius: 10, fontSize: '0.72rem' }}>Online</span>}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="content-row">
        <div className="content-left">
          {/* Guest reminder if viewing "mine" without login */}
          {isMine && !user && (
            <div style={{
              background: 'rgba(91,155,213,0.1)',
              border: '1px solid #5b9bd544',
              borderRadius: 4,
              padding: '12px 16px',
              marginBottom: 14,
              fontSize: '0.88rem',
              color: 'var(--text-secondary)'
            }}>
              💡 Bạn cần <Link to="/login" style={{ color: '#5b9bd5', fontWeight: 600 }}>đăng nhập</Link> để xem lịch sử nộp bài và tải về các file dự đoán của bạn.
            </div>
          )}

          <div className="sidebox">
            {/* Filter Bar */}
            <div style={{
              padding: '8px 12px',
              borderBottom: '1px solid var(--border-secondary)',
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              {/* Filter by Problem */}
              <select
                value={codeFilter}
                onChange={(e) => handleFilterChange('code', e.target.value)}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-primary)',
                  color: 'var(--text-primary)',
                  padding: '5px 10px',
                  borderRadius: 3,
                  fontSize: '0.82rem'
                }}
              >
                <option value="">Tất cả bài tập (11 bài)</option>
                {PROBLEM_LIST.map(p => (
                  <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
                ))}
              </select>

              {/* Filter by Score Level */}
              <select
                value={statusFilter}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-primary)',
                  color: 'var(--text-primary)',
                  padding: '5px 10px',
                  borderRadius: 3,
                  fontSize: '0.82rem'
                }}
              >
                <option value="">Tất cả mức điểm</option>
                <option value="high">🟢 Cao (≥ 80%)</option>
                <option value="medium">🟡 Vừa (50% - 80%)</option>
                <option value="low">🔴 Thấp (&lt; 50%)</option>
                <option value="error">⚠️ Bị lỗi</option>
              </select>

              {/* Filter by Username (only in 'all' view) */}
              {!isMine && (
                <input
                  value={userFilter}
                  onChange={(e) => handleFilterChange('username', e.target.value)}
                  placeholder="Tìm theo thí sinh..."
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-primary)',
                    color: 'var(--text-primary)',
                    padding: '5px 10px',
                    borderRadius: 3,
                    fontSize: '0.82rem',
                    width: 140
                  }}
                />
              )}

              {(codeFilter || statusFilter || userFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    const next = new URLSearchParams();
                    if (isMine) next.set('mine', '1');
                    setSearchParams(next);
                  }}
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: '0.75rem', background: 'transparent', border: '1px dashed var(--border-primary)' }}
                >
                  ✕ Xóa lọc
                </button>
              )}
            </div>

            {/* Submission list */}
            <div id="submission-table-wrapper">
              {loading ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Đang tải danh sách bài nộp...
                </div>
              ) : submissions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
                  {isMine ? (
                    <div>
                      <p style={{ fontSize: '1rem', marginBottom: 8 }}>Bạn chưa có bài nộp nào.</p>
                      <Link to="/problems" className="btn btn-primary" style={{ padding: '6px 14px', fontSize: '0.85rem' }}>
                        Xem danh sách bài tập & nộp bài ngay
                      </Link>
                    </div>
                  ) : (
                    'Không tìm thấy bài nộp nào phù hợp với bộ lọc.'
                  )}
                </div>
              ) : submissions.map(sub => {
                const canDownload = sub.can_download || (user && (user.username === sub.username || user.is_admin));
                const downloadUrl = API.getSubmissionDownloadUrl(sub.id, token);

                return (
                  <div
                    key={sub.id}
                    className="submission-row"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '105px 1fr 180px',
                      padding: '10px 12px',
                      borderBottom: '1px solid var(--border-secondary)',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    <SubResult status={sub.status} score={sub.public_score} metric={sub.metric} />

                    <div className="sub-main">
                      <div className="sub-info">
                        <div className="name" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            #{sub.id}
                          </span>
                          <Link to={`/problem/${sub.problem_code || sub.problem_id}`} style={{ fontWeight: 700 }}>
                            {sub.problem_code || `P#${sub.problem_id}`}
                            {sub.problem_name && ` — ${sub.problem_name}`}
                          </Link>
                          {sub.description && (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic' }}>
                              ({sub.description})
                            </span>
                          )}
                        </div>

                        <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.82rem' }}>
                            Thí sinh: <strong style={{ color: '#5b9bd5' }}>{sub.username || `User #${sub.user_id}`}</strong>
                          </span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            🕒 {formatDate(sub.created_at)} ({timeAgo(sub.created_at)})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions / Download */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                        {METRIC_LABELS[sub.metric] || sub.metric?.toUpperCase() || 'Score'}
                      </div>

                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {canDownload ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openPreview(sub)}
                              className="btn"
                              title="Xem trước nội dung dự đoán"
                              style={{ padding: '3px 8px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                              👁 Xem
                            </button>
                            <a
                              href={downloadUrl}
                              download
                              className="btn btn-primary"
                              title="Tải về file CSV kết quả bài nộp"
                              style={{ padding: '3px 9px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                            >
                              📥 Tải CSV
                            </a>
                          </>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            (Riêng tư)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ borderTop: '1px solid var(--border-primary)', padding: '8px 12px' }}>
                <ul className="pagination">
                  <li className={page === 1 ? 'disabled-page' : ''}>
                    <a href="#" onClick={e => { e.preventDefault(); if (page > 1) handleFilterChange('page', page - 1); }}>«</a>
                  </li>
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(p => (
                    <li key={p} className={page === p ? 'active-page' : ''}>
                      <a href="#" onClick={e => { e.preventDefault(); handleFilterChange('page', p); }}>{p}</a>
                    </li>
                  ))}
                  {totalPages > 5 && <li className="disabled-page"><span>...</span></li>}
                  <li className={page === totalPages ? 'disabled-page' : ''}>
                    <a href="#" onClick={e => { e.preventDefault(); if (page < totalPages) handleFilterChange('page', page + 1); }}>»</a>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="content-right">
          {/* My Submissions Quick Card */}
          {user && (
            <div className="sidebox" style={{ marginBottom: 12 }}>
              <h3>Tài khoản của bạn</h3>
              <div className="sidebox-content" style={{ padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Thí sinh:</span>
                  <strong style={{ color: '#5b9bd5' }}>{user.username}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setTab(!isMine)}
                  className={`btn ${isMine ? 'btn-primary' : ''}`}
                  style={{ width: '100%', padding: '6px 10px', fontSize: '0.82rem', textAlign: 'center' }}
                >
                  {isMine ? '← Xem tất cả bài nộp' : '📁 Lọc bài nộp của tôi'}
                </button>
              </div>
            </div>
          )}

          <div className="sidebox">
            <h3>Phân bố mức điểm trang này</h3>
            <div className="sidebox-content">
              {[
                { label: '🟢 Cao (≥ 80%)', value: highCount, color: '#00cc66' },
                { label: '🟡 Vừa (50% - 80%)', value: medCount, color: '#ffaa00' },
                { label: '🔴 Thấp (< 50%)', value: lowCount, color: '#ff4444' },
              ].map(s => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-secondary)', fontSize: '0.85rem' }}>
                  <span style={{ color: s.color, fontWeight: 600 }}>{s.label}</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sidebox">
            <h3>Quy định nộp & tải bài</h3>
            <div className="sidebox-content" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.6, padding: '10px 12px' }}>
              <p style={{ margin: '0 0 6px' }}>• Bạn có thể tải lại bất kỳ file bài nộp nào mà bạn đã nộp để đối chiếu mô hình.</p>
              <p style={{ margin: '0 0 6px' }}>• Để đảm bảo tính công bằng của kỳ thi, thí sinh <strong>không thể tải</strong> file bài nộp của thí sinh khác.</p>
              <p style={{ margin: 0 }}>• Quản trị viên (Admin) có quyền tải và thanh tra toàn bộ bài nộp.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Submission Preview Modal */}
      {previewSub && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 16
        }}>
          <div style={{
            background: 'var(--bg-primary, #1e1e1e)',
            border: '1px solid var(--border-primary, #444)',
            borderRadius: 6,
            width: '100%',
            maxWidth: 620,
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 12px 36px rgba(0,0,0,0.6)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-primary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>
                  📄 Chi tiết bài nộp #{previewSub.id} ({previewSub.problem_code})
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Mô tả: {previewSub.description || 'Không có mô tả'} • Điểm: {formatScore(previewSub.public_score, previewSub.metric)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSub(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
              {previewLoading ? (
                <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)' }}>Đang đọc file bài nộp...</div>
              ) : previewError ? (
                <div style={{ color: '#ff4444', padding: 12, background: 'rgba(255,68,68,0.1)', borderRadius: 4 }}>
                  {previewError}
                </div>
              ) : previewData ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    <span>Tổng số dòng: <strong>{previewData.total_lines}</strong> dòng</span>
                    <span>Hiển thị 30 dòng đầu tiên</span>
                  </div>
                  <pre style={{
                    background: '#141414',
                    border: '1px solid var(--border-primary)',
                    borderRadius: 4,
                    padding: '10px 12px',
                    fontSize: '0.82rem',
                    fontFamily: 'monospace',
                    maxHeight: 320,
                    overflowY: 'auto',
                    lineHeight: 1.5,
                    color: '#dcdcdc'
                  }}>
                    {previewData.preview_lines.map((line, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 12 }}>
                        <span style={{ width: 28, color: '#666', textAlign: 'right', userSelect: 'none' }}>{idx + 1}</span>
                        <span>{line}</span>
                      </div>
                    ))}
                  </pre>
                  {previewData.is_truncated && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 6, fontStyle: 'italic' }}>
                      (File còn tiếp {previewData.total_lines - 30} dòng nữa...)
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '10px 16px',
              borderTop: '1px solid var(--border-primary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              <button
                type="button"
                onClick={() => setPreviewSub(null)}
                className="btn"
                style={{ padding: '6px 14px', fontSize: '0.85rem' }}
              >
                Đóng
              </button>
              <a
                href={API.getSubmissionDownloadUrl(previewSub.id, token)}
                download
                className="btn btn-primary"
                style={{ padding: '6px 14px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
              >
                📥 Tải trọn bộ file CSV
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
