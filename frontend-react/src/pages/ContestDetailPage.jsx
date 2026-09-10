import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { API, contestStatus, formatDate, timeAgo, getScoreLevel, formatScore } from '../api';
import { useAuth } from '../AuthContext';

function CountdownTimer({ endTime, startTime }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();

  if (now < startMs) {
    const diff = Math.max(0, Math.floor((startMs - now) / 1000));
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    return (
      <span style={{ fontFamily: 'monospace', color: '#5b9bd5', fontWeight: 700 }}>
        Bắt đầu sau: {d > 0 ? `${d}d ` : ''}{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
      </span>
    );
  }

  if (now > endMs) {
    return <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Kỳ thi đã kết thúc</span>;
  }

  const diff = Math.max(0, Math.floor((endMs - now) / 1000));
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;

  return (
    <span style={{ fontFamily: 'monospace', color: '#00cc66', fontWeight: 700 }}>
      Còn lại: {d > 0 ? `${d} ngày ` : ''}{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
    </span>
  );
}

export default function ContestDetailPage() {
  const { id } = useParams();
  const { user, token } = useAuth();

  const [contest, setContest] = useState(null);
  const [loadingContest, setLoadingContest] = useState(true);
  const [errorContest, setErrorContest] = useState('');
  const [activeTab, setActiveTab] = useState('problems'); // problems | leaderboard | mysubmissions | rules

  // Leaderboard states
  const [lbType, setLbType] = useState('public');
  const [leaderboard, setLeaderboard] = useState([]);
  const [lbProblems, setLbProblems] = useState([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // My submissions state
  const [mySubmissions, setMySubmissions] = useState([]);
  const [loadingMySubs, setLoadingMySubs] = useState(false);

  // 1. Fetch Contest Info
  const fetchContest = async () => {
    try {
      const data = await API.getContest(id);
      setContest(data);
      setErrorContest('');
    } catch (err) {
      setErrorContest(err.message || 'Không thể tải thông tin kỳ thi');
    } finally {
      setLoadingContest(false);
    }
  };

  useEffect(() => {
    fetchContest();
  }, [id]);

  // 2. Fetch Leaderboard Function
  const fetchLeaderboard = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      const data = await API.getContestLeaderboard(id, lbType);
      setLeaderboard(data.entries || []);
      setLbProblems(data.problems || []);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Lỗi khi tải bảng xếp hạng:', err);
    } finally {
      if (isManual) setIsRefreshing(false);
      setLbLoading(false);
    }
  };

  // Initial LB fetch on tab or lbType change
  useEffect(() => {
    if (activeTab === 'leaderboard') {
      setLbLoading(true);
      fetchLeaderboard(false);
    }
  }, [id, lbType, activeTab]);

  // 3. LIVE POLLING: Auto refresh leaderboard every 5 seconds
  useEffect(() => {
    if (activeTab !== 'leaderboard' || !autoRefresh) return;

    const interval = setInterval(() => {
      fetchLeaderboard(false);
    }, 5000);

    return () => clearInterval(interval);
  }, [id, lbType, activeTab, autoRefresh]);

  // 4. Fetch My Contest Submissions
  useEffect(() => {
    if (activeTab === 'mysubmissions' && user && token) {
      setLoadingMySubs(true);
      API.getContestSubmissions(id, token)
        .then(data => {
          setMySubmissions(Array.isArray(data) ? data : []);
        })
        .catch(() => setMySubmissions([]))
        .finally(() => setLoadingMySubs(false));
    }
  }, [id, activeTab, user, token]);

  if (loadingContest) {
    return (
      <div id="page-container" style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
        Đang tải thông tin kỳ thi...
      </div>
    );
  }

  if (errorContest || !contest) {
    return (
      <div id="page-container" style={{ textAlign: 'center', padding: 60 }}>
        <h2 style={{ color: '#ff6666', marginBottom: 12 }}>Không tìm thấy kỳ thi</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>{errorContest || 'Kỳ thi không tồn tại hoặc đã bị xóa.'}</p>
        <Link to="/contests" className="btn btn-primary">← Quay lại danh sách kỳ thi</Link>
      </div>
    );
  }

  const status = contestStatus(contest);
  const statusBadge = {
    ongoing: { label: 'Đang diễn ra', color: '#00cc66', bg: 'rgba(0,204,102,0.12)', border: 'rgba(0,204,102,0.3)' },
    upcoming: { label: 'Sắp diễn ra', color: '#5b9bd5', bg: 'rgba(91,155,213,0.12)', border: 'rgba(91,155,213,0.3)' },
    ended: { label: 'Đã kết thúc', color: '#888', bg: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.12)' }
  }[status] || { label: status, color: '#888', bg: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.12)' };

  const problems = contest.problems || [];

  const tabs = [
    { id: 'problems', label: `Bài thi trong kỳ thi (${problems.length})` },
    { id: 'leaderboard', label: 'Bảng xếp hạng (Live)' },
    { id: 'mysubmissions', label: 'Bài nộp của tôi' },
    { id: 'rules', label: 'Thể lệ & Chống hack' },
  ];

  return (
    <div id="page-container">
      {/* ===== 1. CONTEST HERO HEADER ===== */}
      <div style={{
        background: 'var(--bg-sidebox)',
        border: '1px solid var(--border-primary)',
        borderRadius: 6,
        padding: '20px 24px',
        marginBottom: 16,
        borderLeft: `4px solid ${statusBadge.color}`,
        boxShadow: '0 4px 16px rgba(0,0,0,0.25)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 6 }}>
              <Link to="/contests" style={{ color: '#5b9bd5', textDecoration: 'none' }}>Các kỳ thi</Link> → <span>Contest #{contest.id}</span>
            </div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 700, margin: '0 0 8px 0', color: 'var(--text-primary)' }}>
              {contest.name}
            </h1>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 820 }}>
              {contest.description}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
            <span style={{
              fontSize: '0.8rem',
              fontWeight: 700,
              padding: '4px 12px',
              borderRadius: 4,
              background: statusBadge.bg,
              color: statusBadge.color,
              border: `1px solid ${statusBadge.border}`
            }}>
              {statusBadge.label}
            </span>
            <div style={{ fontSize: '0.9rem', textAlign: 'right' }}>
              <CountdownTimer startTime={contest.start_time} endTime={contest.end_time} />
            </div>
          </div>
        </div>

        {/* Quick specs bar */}
        <div style={{
          marginTop: 18,
          paddingTop: 14,
          borderTop: '1px solid var(--border-secondary)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          fontSize: '0.83rem'
        }}>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Thời gian bắt đầu: </span>
            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{formatDate(contest.start_time)}</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Thời gian kết thúc: </span>
            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{formatDate(contest.end_time)}</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Số thí sinh tham gia: </span>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#5b9bd5' }}>{contest.participant_count || 0}</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Tổng lượt nộp: </span>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#00cc66' }}>{contest.total_submissions || 0}</span>
          </div>
        </div>
      </div>

      {/* ===== 2. NAVIGATION TABS ===== */}
      <div style={{
        display: 'flex',
        borderBottom: '2px solid var(--border-primary)',
        background: 'var(--bg-secondary)',
        marginBottom: 16,
        borderRadius: '4px 4px 0 0',
        overflowX: 'auto'
      }}>
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              background: activeTab === t.id ? 'var(--bg-primary)' : 'transparent',
              border: 'none',
              borderRight: '1px solid var(--border-secondary)',
              color: activeTab === t.id ? '#5b9bd5' : 'var(--text-muted)',
              padding: '11px 20px',
              fontSize: '0.9rem',
              fontWeight: activeTab === t.id ? 700 : 400,
              cursor: 'pointer',
              borderBottom: activeTab === t.id ? '2px solid #5b9bd5' : 'none',
              marginBottom: -2,
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            {t.id === 'leaderboard' && (
              <span style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#00cc66',
                display: 'inline-block',
                boxShadow: '0 0 6px #00cc66'
              }} />
            )}
            {t.label}
          </button>
        ))}
      </div>

      {/* ===== 3. TAB CONTENT ===== */}

      {/* === TAB 1: PROBLEMS IN CONTEST === */}
      {activeTab === 'problems' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', margin: 0 }}>
              Danh sách đề bài thi
            </h3>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Chọn một bài để xem chi tiết đề bài, từ điển dữ liệu và tải dữ liệu kiểm thử
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {problems.map((p, idx) => (
              <div
                key={p.code}
                style={{
                  background: 'var(--bg-sidebox)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 6,
                  padding: '16px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 16,
                  transition: 'border-color 0.2s',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <span style={{
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      color: '#5b9bd5',
                      fontSize: '1rem',
                      background: 'rgba(91,155,213,0.1)',
                      padding: '2px 8px',
                      borderRadius: 4,
                      border: '1px solid rgba(91,155,213,0.25)'
                    }}>
                      {p.code}
                    </span>
                    <h4 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                      {p.name}
                    </h4>
                    <span style={{
                      fontSize: '0.73rem',
                      padding: '2px 8px',
                      borderRadius: 3,
                      background: 'rgba(255,255,255,0.06)',
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase'
                    }}>
                      {p.problem_type || 'Classification'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Metric chấm: </span>
                      <code style={{ color: '#00cc66', fontWeight: 700 }}>{p.metric?.toUpperCase()}</code>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Ngưỡng AC: </span>
                      <span style={{ fontFamily: 'monospace' }}>{p.ac_threshold}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Giới hạn nộp: </span>
                      <span>{p.max_submissions_per_day} lần/ngày</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0 }}>
                  <Link
                    to={`/problems/${p.code}?contest_id=${contest.id}`}
                    className="btn btn-primary"
                    style={{
                      padding: '8px 18px',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    Làm bài & Nộp bài →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === TAB 2: LIVE LEADERBOARD === */}
      {activeTab === 'leaderboard' && (
        <div>
          {/* Controls bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            flexWrap: 'wrap',
            gap: 12,
            background: 'var(--bg-sidebox)',
            padding: '10px 14px',
            borderRadius: 6,
            border: '1px solid var(--border-primary)'
          }}>
            {/* Left: Public/Private toggle */}
            <div style={{ display: 'flex', gap: 8 }}>
              {['public', 'private'].map(t => (
                <button
                  key={t}
                  onClick={() => setLbType(t)}
                  className={`btn ${lbType === t ? 'btn-primary' : ''}`}
                  style={{ padding: '5px 14px', fontSize: '0.85rem' }}
                >
                  {t === 'public' ? 'Bảng Public (30% test set)' : 'Bảng Private (70% test set)'}
                </button>
              ))}
            </div>

            {/* Right: Live indicator + auto refresh toggle + manual refresh */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.82rem' }}>
              {/* Pulsing Live Badge */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: autoRefresh ? 'rgba(0,204,102,0.1)' : 'rgba(255,255,255,0.05)',
                border: `1px solid ${autoRefresh ? 'rgba(0,204,102,0.3)' : 'rgba(255,255,255,0.1)'}`,
                padding: '3px 10px',
                borderRadius: 14,
                color: autoRefresh ? '#00cc66' : 'var(--text-muted)'
              }}>
                <span style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: autoRefresh ? '#00cc66' : '#888',
                  boxShadow: autoRefresh ? '0 0 6px #00cc66' : 'none'
                }} />
                <span style={{ fontWeight: 700, fontSize: '0.76rem', letterSpacing: '0.5px' }}>
                  {autoRefresh ? 'LIVE (5s)' : 'TẮT TỰ ĐỘNG'}
                </span>
              </div>

              {/* Auto refresh switch */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: 'var(--text-muted)' }}>
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={e => setAutoRefresh(e.target.checked)}
                />
                Tự cập nhật
              </label>

              {/* Last updated timestamp */}
              {lastUpdated && (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', fontFamily: 'monospace' }}>
                  Vừa cập nhật: {lastUpdated.toLocaleTimeString('vi')}
                </span>
              )}

              {/* Manual refresh button */}
              <button
                type="button"
                onClick={() => fetchLeaderboard(true)}
                disabled={isRefreshing}
                className="btn"
                style={{
                  padding: '4px 12px',
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span style={{
                  display: 'inline-block',
                  animation: isRefreshing ? 'spin 0.7s linear infinite' : 'none'
                }}>
                  ↻
                </span>
                {isRefreshing ? 'Đang tải...' : 'Làm mới ngay'}
              </button>
            </div>
          </div>

          {lbType === 'private' && (
            <div style={{
              marginBottom: 12,
              padding: '10px 14px',
              background: 'rgba(255,170,0,0.08)',
              border: '1px solid rgba(255,170,0,0.3)',
              borderRadius: 4,
              fontSize: '0.85rem',
              color: '#ffaa00',
              lineHeight: 1.5
            }}>
              Bảng xếp hạng Private (70% test set) dùng để đánh giá năng lực thực tế và chống overfitting.
              {contest.private_revealed
                ? ' Điểm Private chính thức đã được công bố.'
                : ' Bảng này sẽ được công bố chính thức sau khi kỳ thi kết thúc.'}
            </div>
          )}

          {/* Leaderboard Table */}
          <div style={{
            background: 'var(--bg-sidebox)',
            border: '1px solid var(--border-primary)',
            borderRadius: 6,
            overflow: 'hidden'
          }}>
            <table className="table striped rank-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 50, textAlign: 'center' }}>#</th>
                  <th>Thí sinh</th>
                  {lbProblems.map(p => (
                    <th key={p.code} style={{ textAlign: 'center' }}>
                      {p.code}
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                        {p.metric?.toUpperCase()}
                      </div>
                    </th>
                  ))}
                  <th style={{ textAlign: 'center' }}>Điểm tổng hợp</th>
                  <th style={{ textAlign: 'center' }}>Số lượt nộp</th>
                  <th style={{ textAlign: 'right' }}>Lần nộp cuối</th>
                </tr>
              </thead>
              <tbody>
                {lbLoading && leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={5 + lbProblems.length} style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                      Đang cập nhật bảng xếp hạng trực tiếp...
                    </td>
                  </tr>
                ) : leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={5 + lbProblems.length} style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                      Chưa có thí sinh nào nộp bài hợp lệ trong kỳ thi này.
                    </td>
                  </tr>
                ) : leaderboard.map((entry, idx) => {
                  const isMe = user && entry.username === user.username;
                  const medalColor = idx === 0 ? '#ffd700' : idx === 1 ? '#c0c0c0' : idx === 2 ? '#cd7f32' : 'var(--text-muted)';
                  return (
                    <tr
                      key={entry.user_id}
                      style={{
                        background: isMe ? 'rgba(91, 155, 213, 0.08)' : undefined,
                        borderLeft: isMe ? '3px solid #5b9bd5' : undefined
                      }}
                    >
                      <td style={{ textAlign: 'center', fontWeight: 700, color: medalColor }}>
                        {idx === 0 ? '1' : idx === 1 ? '2' : idx === 2 ? '3' : entry.rank}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: isMe ? 700 : 500, color: isMe ? '#5b9bd5' : 'var(--text-primary)' }}>
                            {entry.username}
                          </span>
                          {isMe && (
                            <span style={{
                              fontSize: '0.7rem',
                              padding: '1px 6px',
                              borderRadius: 3,
                              background: 'rgba(91,155,213,0.2)',
                              color: '#5b9bd5',
                              fontWeight: 700
                            }}>
                              Bạn
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Per problem score */}
                      {lbProblems.map(p => {
                        const score = entry.problem_scores?.[p.code];
                        const sl = getScoreLevel(score, p.metric);
                        return (
                          <td key={p.code} style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: sl.color }}>
                            {score !== undefined ? formatScore(score, p.metric) : '—'}
                          </td>
                        );
                      })}

                      {/* Overall score */}
                      <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, fontSize: '0.98rem', color: '#5b9bd5' }}>
                        {formatScore(entry.overall_score, lbProblems[0]?.metric)}
                      </td>

                      {/* Submissions count */}
                      <td style={{ textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                        {entry.submission_count}
                      </td>

                      {/* Last submission time */}
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {entry.last_submission ? timeAgo(entry.last_submission) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* === TAB 3: MY CONTEST SUBMISSIONS === */}
      {activeTab === 'mysubmissions' && (
        <div>
          {!user ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-sidebox)', borderRadius: 6 }}>
              Vui lòng <Link to="/login" style={{ color: '#5b9bd5', fontWeight: 600 }}>đăng nhập</Link> để xem các bài nộp của bạn trong kỳ thi này.
            </div>
          ) : loadingMySubs ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
              Đang tải danh sách bài nộp...
            </div>
          ) : mySubmissions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)', background: 'var(--bg-sidebox)', borderRadius: 6 }}>
              Bạn chưa có bài nộp nào cho kỳ thi này.
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('problems')}
                  className="btn btn-primary"
                  style={{ padding: '6px 16px', fontSize: '0.85rem' }}
                >
                  Xem danh sách bài và nộp ngay
                </button>
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--bg-sidebox)', border: '1px solid var(--border-primary)', borderRadius: 6, overflow: 'hidden' }}>
              <table className="table striped">
                <thead>
                  <tr>
                    <th style={{ width: 60 }}>#</th>
                    <th>Bài tập</th>
                    <th>Mô tả mô hình</th>
                    <th style={{ textAlign: 'center' }}>Điểm Public (30%)</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thời gian nộp</th>
                    <th style={{ textAlign: 'center', width: 90 }}>Tải về</th>
                  </tr>
                </thead>
                <tbody>
                  {mySubmissions.map(s => {
                    const sl = getScoreLevel(s.public_score, s.metric);
                    return (
                      <tr key={s.id}>
                        <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>#{s.id}</td>
                        <td>
                          <span style={{ fontFamily: 'monospace', color: '#5b9bd5', fontWeight: 700, marginRight: 6 }}>
                            {s.problem_code}
                          </span>
                          <span style={{ fontSize: '0.85rem' }}>{s.problem_name}</span>
                        </td>
                        <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{s.description || '—'}</td>
                        <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: sl.color }}>
                          {formatScore(s.public_score, s.metric)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{
                            fontSize: '0.75rem',
                            padding: '2px 8px',
                            borderRadius: 3,
                            background: `${sl.color}22`,
                            color: sl.color,
                            fontWeight: 600,
                            border: `1px solid ${sl.color}44`
                          }}>
                            {sl.label}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          {timeAgo(s.created_at)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <a
                            href={API.getSubmissionDownloadUrl(s.id, token)}
                            download
                            className="btn btn-primary"
                            style={{ padding: '2px 8px', fontSize: '0.75rem', textDecoration: 'none' }}
                          >
                            Tải file
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* === TAB 4: RULES & ANTI-CHEAT === */}
      {activeTab === 'rules' && (
        <div style={{
          background: 'var(--bg-sidebox)',
          border: '1px solid var(--border-primary)',
          borderRadius: 6,
          padding: '22px 24px',
          fontSize: '0.88rem',
          lineHeight: 1.7,
          color: 'var(--text-secondary)'
        }}>
          <h3 style={{ color: 'var(--text-primary)', marginTop: 0, marginBottom: 14 }}>
            Thể lệ thi & Cơ chế chống gian lận
          </h3>

          <h4 style={{ color: '#5b9bd5', marginBottom: 6 }}>1. Định dạng bài nộp</h4>
          <p style={{ margin: '0 0 14px 0' }}>
            Thí sinh tải về tập dữ liệu <code>train.csv</code> (có nhãn) để huấn luyện mô hình và <code>X_test.csv</code> (không có nhãn) để sinh ra kết quả dự đoán.
            Kết quả dự đoán có thể nộp dưới dạng file <code>.csv</code> 1 cột hoặc định dạng Kaggle 2 cột (<code>id, prediction</code>).
          </p>

          <h4 style={{ color: '#5b9bd5', marginBottom: 6 }}>2. Cơ chế chia tập Public / Private</h4>
          <p style={{ margin: '0 0 14px 0' }}>
            Hệ thống áp dụng chuẩn Kaggle:
            <br />
            • <strong>Tập Public (30%)</strong>: Dùng để tính điểm tức thì và cập nhật lên Bảng xếp hạng Live trong thời gian kỳ thi đang diễn ra.
            <br />
            • <strong>Tập Private (70%)</strong>: Được giấu hoàn toàn trong thời gian thi. Sau khi kỳ thi kết thúc, hệ thống sẽ mở bảng Private để xác định thứ hạng chung cuộc, nhằm chống Overfitting và học vẹt dữ liệu.
          </p>

          <h4 style={{ color: '#5b9bd5', marginBottom: 6 }}>3. Cơ chế chống Hack & Brute-force trong Contest</h4>
          <p style={{ margin: '0 0 14px 0' }}>
            Đối với các bài nộp trong kỳ thi, hệ thống sử dụng thuật toán hash seed phân tán động giữa <code>submission_id</code> và <code>user_id</code>.
            Điều này ngăn chặn hành vi brute-force nhãn từng dòng hoặc dò từng phần tử của tập kiểm thử.
          </p>

          <h4 style={{ color: '#5b9bd5', marginBottom: 6 }}>4. Giới hạn số lần nộp bài</h4>
          <p style={{ margin: 0 }}>
            Mỗi thí sinh có tối đa 5 lượt nộp bài mỗi ngày cho mỗi đề thi. Hãy cân nhắc và kiểm thử kỹ mô hình trên tập validation cục bộ trước khi submit lên hệ thống.
          </p>
        </div>
      )}
    </div>
  );
}
