import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API, contestStatus, formatDate } from '../api';

function ContestCard({ contest }) {
  const status = contestStatus(contest);
  const start = new Date(contest.start_time);
  const end = new Date(contest.end_time);
  const [open, setOpen] = React.useState(false);

  const statusStyle = {
    ongoing:  { label: 'Đang diễn ra', color: '#00cc66', bg: 'rgba(0,204,102,0.1)' },
    upcoming: { label: 'Sắp diễn ra',  color: '#5b9bd5', bg: 'rgba(91,155,213,0.1)' },
    ended:    { label: 'Đã kết thúc',  color: '#666',    bg: 'rgba(255,255,255,0.04)' },
  }[status] || {};

  const daysLeft = Math.ceil((end - Date.now()) / 86400000);
  const problems = contest.problems || [];

  return (
    <div style={{
      background: 'var(--bg-sidebox)',
      border: '1px solid var(--border-primary)',
      borderRadius: 4, marginBottom: 12, overflow: 'hidden',
      borderLeft: `3px solid ${statusStyle.color}`,
    }}>
      {/* Header */}
      <div style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <Link
              to={`/contests/${contest.id}`}
              style={{
                textDecoration: 'none',
                color: 'var(--text-primary)',
                display: 'inline-block'
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 4, color: '#5b9bd5', cursor: 'pointer' }}>
                {contest.name}
              </div>
            </Link>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {contest.description?.split('\n')[0]?.replace(/^#+\s*/, '') || ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span style={{
              fontSize: '0.73rem', fontWeight: 700, padding: '3px 10px', borderRadius: 3,
              background: statusStyle.bg, color: statusStyle.color, whiteSpace: 'nowrap'
            }}>
              {statusStyle.label}
            </span>
            <Link
              to={`/contests/${contest.id}`}
              className="btn btn-primary"
              style={{ padding: '4px 12px', fontSize: '0.8rem', fontWeight: 600, textDecoration: 'none' }}
            >
              Vào kỳ thi →
            </Link>
          </div>
        </div>
      </div>

      {/* Time info */}
      <div style={{
        display: 'grid', gridTemplateColumns: '1fr 1fr 1fr',
        padding: '8px 16px', gap: 10, fontSize: '0.8rem',
        borderTop: '1px solid var(--border-secondary)',
        background: 'rgba(0,0,0,0.15)'
      }}>
        <div>
          <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>Bắt đầu</div>
          <div style={{ fontFamily: 'monospace' }}>{start.toLocaleDateString('vi')}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{start.toLocaleTimeString('vi')}</div>
        </div>
        <div>
          <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>Kết thúc</div>
          <div style={{ fontFamily: 'monospace' }}>{end.toLocaleDateString('vi')}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{end.toLocaleTimeString('vi')}</div>
        </div>
        <div>
          <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>Còn lại</div>
          <div style={{ fontFamily: 'monospace', color: status === 'ongoing' ? '#00cc66' : 'var(--text-muted)' }}>
            {status === 'ongoing' ? `${daysLeft} ngày` : status === 'ended' ? '—' : `${daysLeft} ngày`}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{problems.length} bài thi</div>
        </div>
      </div>

      {/* Problems list */}
      {problems.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border-secondary)' }}>
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            style={{
              width: '100%', padding: '7px 16px', background: 'none', border: 'none',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)'
            }}
          >
            <span>Danh sách bài thi ({problems.length})</span>
            <span style={{ fontSize: '0.7rem' }}>{open ? '▲' : '▼'}</span>
          </button>
          {open && (
            <div style={{ borderTop: '1px solid var(--border-secondary)' }}>
              {problems.map((p, i) => (
                <div key={p.code} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 16px', fontSize: '0.84rem',
                  borderBottom: i < problems.length - 1 ? '1px solid var(--border-secondary)' : 'none',
                  background: 'rgba(0,0,0,0.1)'
                }}>
                  <div>
                    <span style={{ fontFamily: 'monospace', color: '#5b9bd5', fontWeight: 700, marginRight: 10 }}>{p.code}</span>
                    <span style={{ color: 'var(--text-primary)' }}>{p.name}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                    <code style={{ fontSize: '0.73rem', background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: 3, color: 'var(--text-muted)' }}>
                      {p.metric?.toUpperCase()}
                    </code>
                    <Link to={`/problems/${p.code}?contest_id=${contest.id}`} className="btn btn-primary" style={{ padding: '3px 12px', fontSize: '0.78rem' }}>
                      Làm bài
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


export default function ContestsPage() {
  const [filter, setFilter] = useState('all'); // all | ongoing | upcoming | ended
  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.getContests()
      .then(data => {
        setContests(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => {
        setContests([]);
        setLoading(false);
      });
  }, []);

  const filtered = contests.filter(c => {
    if (filter === 'all') return true;
    return contestStatus(c) === filter;
  });

  return (
    <div id="page-container">
      <div className="content-row">
        <div className="content-left">
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Các kỳ thi
            </h2>
          </div>

          {/* Filter tabs */}
          <div className="tabs" style={{ marginBottom: 12 }}>
            <ul>
              {[
                { id: 'all', label: `Tất cả (${contests.length})` },
                { id: 'ongoing', label: `Đang diễn ra (${contests.filter(c => contestStatus(c) === 'ongoing').length})` },
                { id: 'upcoming', label: `Sắp diễn ra (${contests.filter(c => contestStatus(c) === 'upcoming').length})` },
                { id: 'ended', label: `Đã kết thúc (${contests.filter(c => contestStatus(c) === 'ended').length})` },
              ].map(t => (
                <li key={t.id} className={`tab ${filter === t.id ? 'active' : ''}`}>
                  <a href="#" onClick={e => { e.preventDefault(); setFilter(t.id); }}>{t.label}</a>
                </li>
              ))}
            </ul>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-sidebox)', borderRadius: 4, border: '1px solid var(--border-primary)' }}>
              Đang tải danh sách kỳ thi...
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-sidebox)', borderRadius: 4, border: '1px solid var(--border-primary)' }}>
              Không có kỳ thi nào.
            </div>
          ) : filtered.map(c => <ContestCard key={c.id} contest={c} />)}
        </div>

        {/* Sidebar */}
        <div className="content-right">
          <div className="sidebox">
            <h3>Thống kê kỳ thi</h3>
            <div className="sidebox-content">
              {[
                { label: 'Tổng cộng', value: contests.length },
                { label: 'Đang diễn ra', value: contests.filter(c => contestStatus(c) === 'ongoing').length, color: '#00cc66' },
                { label: 'Sắp diễn ra', value: contests.filter(c => contestStatus(c) === 'upcoming').length, color: '#5b9bd5' },
                { label: 'Đã kết thúc', value: contests.filter(c => contestStatus(c) === 'ended').length },
              ].map(s => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border-secondary)', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{s.label}</span>
                  <span style={{ fontFamily: 'monospace', color: s.color || 'var(--text-primary)', fontWeight: 600 }}>{s.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sidebox">
            <h3>Hướng dẫn</h3>
            <div className="sidebox-content" style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              <p style={{ marginBottom: 6 }}>Trong mỗi kỳ thi:</p>
              <ul style={{ paddingLeft: 16, listStyle: 'disc' }}>
                <li style={{ marginBottom: 4 }}>Nộp file predictions.csv</li>
                <li style={{ marginBottom: 4 }}>Public score (30%) hiển thị ngay</li>
                <li style={{ marginBottom: 4 }}>Private score (70%) reveal sau kết thúc</li>
                <li>Giới hạn 5 lần nộp/ngày</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
