import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API, contestStatus, formatDate } from '../api';

function ContestCard({ contest }) {
  const status = contestStatus(contest);
  const start = new Date(contest.start_time);
  const end = new Date(contest.end_time);

  const statusLabel = {
    ongoing: <span className="contest-status-ongoing">● Đang diễn ra</span>,
    upcoming: <span className="contest-status-upcoming">◷ Sắp diễn ra</span>,
    ended: <span className="contest-status-ended">✓ Đã kết thúc</span>,
  }[status];

  const duration = Math.round((end - start) / 3600000);

  return (
    <div style={{
      background: 'var(--bg-sidebox)', border: '1px solid var(--border-primary)', borderRadius: 4,
      marginBottom: 10, overflow: 'hidden',
      borderLeft: `3px solid ${status === 'ongoing' ? '#00cc66' : status === 'upcoming' ? '#5b9bd5' : '#555'}`,
    }}>
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-secondary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: 3 }}>
              <Link to={`/contest/${contest.id}`}>{contest.name}</Link>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{contest.description}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            {statusLabel}
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '8px 14px', gap: 10, fontSize: '0.8rem' }}>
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
          <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>Thời lượng</div>
          <div style={{ fontFamily: 'monospace' }}>{duration}h</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{contest.problem_count} bài</div>
        </div>
      </div>
      {status === 'ongoing' && (
        <div style={{ padding: '6px 14px', borderTop: '1px solid var(--border-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Kết thúc: {end.toLocaleDateString('vi')} {end.toLocaleTimeString('vi')}
          </span>
          <Link to={`/contest/${contest.id}`} className="btn btn-primary" style={{ padding: '3px 10px', fontSize: '0.8rem' }}>
            Tham gia →
          </Link>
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
