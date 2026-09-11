import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API } from '../api';

const CATEGORIES = ['Tất cả', 'classification', 'regression', 'nlp', 'cv'];

const METRIC_LABELS = {
  accuracy: 'Accuracy', f1_macro: 'F1 Macro', f1_binary: 'F1 Binary',
  f1_weighted: 'F1 Weighted', rmse: 'RMSE', mae: 'MAE', auc_roc: 'AUC-ROC'
};

const TYPE_LABELS = {
  classification: 'Classification', regression: 'Regression', nlp: 'NLP', cv: 'Computer Vision'
};

function AccRateBar({ pct }) {
  const color = pct >= 80 ? '#00cc66' : pct >= 50 ? '#ffaa00' : '#ff4444';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
      <div style={{ width: 55, height: 6, background: '#333', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3 }} />
      </div>
      <span style={{ fontSize: '0.9rem', fontFamily: 'monospace', color: color, fontWeight: 700, width: 44 }}>
        {pct}%
      </span>
    </div>
  );
}

const PAGE_SIZE = 10;

export default function ProblemsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [problems, setProblems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const search = searchParams.get('search') || '';
  const type = searchParams.get('type') || '';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const order = searchParams.get('order') || '-id';

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setLoading(true);
    API.getProblems({ search, type, page, page_size: PAGE_SIZE, order })
      .then(data => {
        setProblems(data.items || []);
        setTotal(data.total || 0);
        setLoading(false);
      })
      .catch(() => {
        setProblems([]);
        setTotal(0);
        setLoading(false);
      });
  }, [search, type, page, order]);

  const updateParam = (key, val) => {
    const params = Object.fromEntries(searchParams);
    if (val !== undefined && val !== null && val !== '') {
      params[key] = String(val);
    } else {
      delete params[key];
    }
    if (key !== 'page') {
      params.page = '1';
    }
    setSearchParams(params);
  };

  const handleSort = (col) => {
    const current = order;
    const newOrder = current === col ? `-${col}` : col;
    setSearchParams({ ...Object.fromEntries(searchParams), order: newOrder });
  };

  const sortIcon = (col) => {
    if (order === col) return ' ↑';
    if (order === `-${col}`) return ' ↓';
    return '';
  };

  // Calculate dynamic stats
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const totalSubmissions = problems.reduce((sum, p) => sum + (p.submission_count || 0), 0);
  const typeCounts = {
    classification: problems.filter(p => p.problem_type === 'classification').length,
    regression: problems.filter(p => p.problem_type === 'regression').length,
    nlp: problems.filter(p => p.problem_type === 'nlp').length,
    cv: problems.filter(p => p.problem_type === 'cv').length,
  };

  return (
    <div id="page-container">
      <div className="content-row">
        {/* Left: table */}
        <div className="content-left">
          {/* Filter bar */}
          <div className="filter-form">
            <div className="filter-group">
              <label>Tìm kiếm</label>
              <input
                type="text"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && updateParam('search', searchInput)}
                placeholder="Tên bài hoặc mã ID..."
                style={{ minWidth: 220, width: 'clamp(220px, 20vw, 360px)' }}
              />
            </div>
            <div className="filter-group">
              <label>Loại bài toán</label>
              <select value={type} onChange={e => updateParam('type', e.target.value)}>
                <option value="">Tất cả</option>
                <option value="classification">Classification</option>
                <option value="regression">Regression</option>
                <option value="nlp">NLP</option>
                <option value="cv">Computer Vision</option>
              </select>
            </div>
            <div className="filter-group">
              <label>&nbsp;</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-primary" onClick={() => updateParam('search', searchInput)}>Tìm</button>
                <button className="btn" onClick={() => {
                  const rnd = problems[Math.floor(Math.random() * problems.length)];
                  if (rnd) window.location.href = `/problem/${rnd.code}`;
                }}>Ngẫu nhiên</button>
              </div>
            </div>
          </div>

          <div className="sidebox">
            <div style={{ overflowX: 'auto' }}>
              <table id="problem-table" className="table striped" style={{ fontSize: '0.98rem' }}>
                <thead>
                  <tr>
                    <th className="problem-code" style={{ width: 100 }}>
                      <a href="#" onClick={e => { e.preventDefault(); handleSort('code'); }}>Mã bài{sortIcon('code')}</a>
                    </th>
                    <th className="problem-name">
                      <a href="#" onClick={e => { e.preventDefault(); handleSort('name'); }}>Tên bài tập{sortIcon('name')}</a>
                    </th>
                    <th style={{ textAlign: 'center', width: 120 }}>Thể loại</th>
                    <th style={{ textAlign: 'center', width: 90 }}>Metric</th>
                    <th style={{ textAlign: 'center', width: 120 }}>
                      <a href="#" onClick={e => { e.preventDefault(); handleSort('-ac_rate'); }}>Độ chính xác TB{sortIcon('-ac_rate')}</a>
                    </th>
                    <th style={{ textAlign: 'center', width: 80 }}>
                      <a href="#" onClick={e => { e.preventDefault(); handleSort('-user_count'); }}>Lượt nộp{sortIcon('-user_count')}</a>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>Đang tải...</td></tr>
                  ) : problems.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>Không tìm thấy bài tập nào.</td></tr>
                  ) : problems.map(p => {
                    const subCount = p.submission_count || 0;
                    const hasSubs = subCount > 0 && p.avg_score != null;
                    const isPctMetric = !p.metric || p.metric === 'accuracy' || p.metric === 'auc_roc' || p.metric.startsWith('f1');
                    return (
                      <tr key={p.code}>
                        <td className="problem-code">
                          <Link to={`/problem/${p.code}`}><strong>{p.code}</strong></Link>
                        </td>
                        <td className="problem-name">
                          <Link to={`/problem/${p.code}`}>{p.name}</Link>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                            {TYPE_LABELS[p.problem_type] || p.problem_type}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                            {METRIC_LABELS[p.metric] || p.metric?.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          {hasSubs ? (
                            isPctMetric ? (
                              <AccRateBar pct={Math.min(100, Math.max(0, Math.round(p.avg_score * 100)))} />
                            ) : (
                              <div style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: '0.92rem', color: '#5b9bd5' }}>
                                {p.avg_score.toFixed(3)}
                              </div>
                            )
                          ) : (
                            <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                              --
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <Link to={`/problem/${p.code}/rank`} style={{ fontFamily: 'monospace', fontSize: '0.92rem' }}>
                            {subCount}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={{
              borderTop: '1px solid var(--border-primary)',
              padding: '8px 12px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {total > 0 ? (
                  <>Hiển thị <b>{(page - 1) * PAGE_SIZE + 1}</b> - <b>{Math.min(page * PAGE_SIZE, total)}</b> / <b>{total}</b> bài tập</>
                ) : (
                  '0 bài tập'
                )}
              </span>

              {totalPages > 1 && (
                <ul className="pagination" style={{ margin: 0 }}>
                  <li className={page <= 1 ? 'disabled-page' : ''}>
                    <a href="#" onClick={e => { e.preventDefault(); if (page > 1) updateParam('page', page - 1); }}>«</a>
                  </li>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <li key={p} className={page === p ? 'active-page' : ''}>
                      <a href="#" onClick={e => { e.preventDefault(); updateParam('page', p); }}>{p}</a>
                    </li>
                  ))}
                  <li className={page >= totalPages ? 'disabled-page' : ''}>
                    <a href="#" onClick={e => { e.preventDefault(); if (page < totalPages) updateParam('page', page + 1); }}>»</a>
                  </li>
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Right sidebar */}
        <div className="content-right">
          <div className="sidebox">
            <h3>Bài tập nổi bật</h3>
            <div className="sidebox-content">
              <ul className="problem-list">
                {problems.slice(0, 6).map(p => (
                  <li key={p.code}>
                    <Link to={`/problem/${p.code}`}>{p.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="sidebox">
            <h3>Danh mục</h3>
            <div className="sidebox-content">
              <ul className="problem-list">
                {[
                  { type: '', label: 'Tất cả', count: problems.length },
                  { type: 'classification', label: 'Classification', count: typeCounts.classification },
                  { type: 'regression', label: 'Regression', count: typeCounts.regression },
                  { type: 'nlp', label: 'NLP', count: typeCounts.nlp },
                  { type: 'cv', label: 'CV', count: typeCounts.cv },
                ].filter(c => c.type === '' || c.count > 0).map(c => (
                  <li key={c.type} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                    <a href="#" onClick={e => { e.preventDefault(); updateParam('type', c.type); }} style={{ fontSize: '0.92rem' }}>
                      {c.label}
                    </a>
                    <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.88rem' }}>{c.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="sidebox">
            <h3>Thống kê</h3>
            <div className="sidebox-content" style={{ fontSize: '0.92rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid var(--border-secondary)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Tổng bài tập</span>
                <span style={{ fontFamily: 'monospace' }}>{total}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                <span style={{ color: 'var(--text-muted)' }}>Tổng lượt nộp</span>
                <span style={{ fontFamily: 'monospace', color: '#5b9bd5' }}>{totalSubmissions}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
