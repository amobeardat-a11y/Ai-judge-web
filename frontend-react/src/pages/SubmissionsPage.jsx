import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API, timeAgo, formatDate, getScoreLevel, formatScore } from '../api';

const METRIC_LABELS = { accuracy: 'Accuracy', f1_macro: 'F1 Macro', f1_binary: 'F1 Binary', f1_weighted: 'F1 Weighted', rmse: 'RMSE', mae: 'MAE', auc_roc: 'AUC-ROC' };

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [submissions, setSubmissions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const page = parseInt(searchParams.get('page') || '1');

  useEffect(() => {
    setLoading(true);
    API.getSubmissions({ page, page_size: 30 })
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
  }, [page]);

  const totalPages = Math.ceil(total / 30) || 1;

  // Calculate high/medium/low counts
  const highCount = submissions.filter(s => (s.public_score || 0) >= 0.8).length;
  const medCount = submissions.filter(s => (s.public_score || 0) >= 0.5 && (s.public_score || 0) < 0.8).length;
  const lowCount = submissions.filter(s => s.public_score !== null && (s.public_score || 0) < 0.5).length;

  return (
    <div id="page-container">
      <div className="content-row">
        <div className="content-left">
          <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Tất cả bài nộp
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: 8 }}>({total} bài nộp)</span>
            </h2>
          </div>

          <div className="sidebox">
            <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border-secondary)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: 'var(--bg-table-header)' }}>
              {/* Filter */}
              <select style={{ background: 'var(--bg-input)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', padding: '4px 8px', borderRadius: 3, fontSize: '0.82rem' }}>
                <option value="">Tất cả bài tập</option>
                <option>AI-001</option>
                <option>AI-002</option>
                <option>AI-003</option>
                <option>AI-004</option>
                <option>AI-005</option>
                <option>AI-006</option>
              </select>
              <select style={{ background: 'var(--bg-input)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', padding: '4px 8px', borderRadius: 3, fontSize: '0.82rem' }}>
                <option value="">Tất cả mức điểm</option>
                <option value="high">Cao (≥ 80%)</option>
                <option value="medium">Vừa (50% - 80%)</option>
                <option value="low">Thấp (&lt; 50%)</option>
              </select>
              <input placeholder="Người dùng..." style={{ background: 'var(--bg-input)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', padding: '4px 8px', borderRadius: 3, fontSize: '0.82rem', width: 120 }} />
            </div>

            {/* Submission list */}
            <div id="submission-table-wrapper">
              {loading ? (
                <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)' }}>Đang tải...</div>
              ) : submissions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Chưa có bài nộp nào trên hệ thống. Hãy thử sức nộp bài đầu tiên!
                </div>
              ) : submissions.map(sub => {
                return (
                  <div key={sub.id} className="submission-row" style={{ display: 'grid', gridTemplateColumns: '105px 1fr 110px', padding: '8px 10px', borderBottom: '1px solid var(--border-secondary)', alignItems: 'center' }}>
                    <SubResult status={sub.status} score={sub.public_score} metric={sub.metric} />

                    <div className="sub-main">
                      <div className="sub-info">
                        <div className="name">
                          <Link to={`/problem/${sub.problem_code || sub.problem_id}`}>
                            <strong>{sub.problem_code ? `${sub.problem_code}` : `Problem #${sub.problem_id}`}</strong>
                            {sub.problem_name && ` — ${sub.problem_name}`}
                            {sub.description && <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginLeft: 6 }}>({sub.description})</span>}
                          </Link>
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <span className="rate-none">
                            <a href="#">{sub.username || `User #${sub.user_id}`}</a>
                          </span>
                          <br className="xs-br" />
                          <span className="time" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {formatDate(sub.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sub-usage" style={{ textAlign: 'right', paddingRight: 8 }}>
                      <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                        {METRIC_LABELS[sub.metric] || sub.metric?.toUpperCase() || 'Score'}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {timeAgo(sub.created_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div style={{ borderTop: '1px solid var(--border-primary)', padding: '6px 10px' }}>
              <ul className="pagination">
                <li className={page === 1 ? 'disabled-page' : ''}>
                  <a href="#" onClick={e => { e.preventDefault(); if (page > 1) setSearchParams({ page: page - 1 }); }}>«</a>
                </li>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(p => (
                  <li key={p} className={page === p ? 'active-page' : ''}>
                    <a href="#" onClick={e => { e.preventDefault(); setSearchParams({ page: p }); }}>{p}</a>
                  </li>
                ))}
                {totalPages > 5 && <li className="disabled-page"><span>...</span></li>}
                <li>
                  <a href="#" onClick={e => { e.preventDefault(); setSearchParams({ page: page + 1 }); }}>»</a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="content-right">
          <div className="sidebox">
            <h3>Phân bố mức điểm</h3>
            <div className="sidebox-content">
              {[
                { label: 'Cao (≥ 80%)', value: highCount, color: '#00cc66' },
                { label: 'Vừa (50% - 80%)', value: medCount, color: '#ffaa00' },
                { label: 'Thấp (< 50%)', value: lowCount, color: '#ff4444' },
              ].map(s => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-secondary)', fontSize: '0.85rem' }}>
                  <span style={{ color: s.color, fontWeight: 600 }}>{s.label}</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sidebox">
            <h3>Hoạt động gần đây</h3>
            <div className="sidebox-content">
              {submissions.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', padding: '12px 0', textAlign: 'center' }}>
                  Chưa có hoạt động nào.
                </div>
              ) : (
                <ul className="problem-list">
                  {submissions.slice(0, 5).map(s => {
                    const sl = getScoreLevel(s.public_score, s.metric);
                    return (
                      <li key={s.id} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span className="rate-none"><a href="#">{s.username || `User#${s.user_id}`}</a></span>
                          {' → '}
                          <Link to={`/problem/${s.problem_code}`}>{s.problem_code}</Link>
                        </div>
                        <span style={{ color: sl.color, fontWeight: 700, fontFamily: 'monospace', fontSize: '0.82rem' }}>
                          {formatScore(s.public_score, s.metric)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
