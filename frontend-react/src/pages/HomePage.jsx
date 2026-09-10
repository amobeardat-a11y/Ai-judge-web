import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API, timeAgo, formatDate } from '../api';

// ===== Welcome Sidebox =====
function WelcomeBox() {
  return (
    <div className="sidebox" style={{ marginBottom: '0.5em' }}>
      <h3>Chào mừng bạn đến với AI Judge</h3>
      <div className="sidebox-content">
        <div className="welcome-box">
          <p>
            <strong>AI Judge</strong> là nền tảng chấm bài AI/ML trực tuyến, lấy cảm hứng từ{' '}
            <a href="https://oj.vnoi.info" target="_blank" rel="noreferrer">VNOJ</a>.
          </p>
          <p>
            Bạn không cần GPU server — chỉ cần train model trên máy cá nhân, nộp file <code style={{ background: '#2a2a2a', padding: '1px 4px', borderRadius: 3, fontFamily: 'monospace' }}>predictions.csv</code> và xem kết quả ngay trên leaderboard.
          </p>
          <p>
            Tài khoản tham gia do Ban tổ chức cấp phát. Hãy{' '}
            <Link to="/login">đăng nhập</Link> để bắt đầu thử sức với bài{' '}
            <Link to="/problem/AI-001">Dự đoán sống sót Titanic (Logistic Regression)</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}

// ===== Official Announcements =====
const OFFICIAL_POSTS = [
  {
    id: 1,
    title: 'Khởi động Hệ thống Chấm thi Học máy Tự động AI Judge',
    author: 'admin',
    authorRank: 'admin',
    date: '2026-09-08T08:00:00.000Z',
    score: 42,
    isSticky: true,
    body: `AI Judge là nền tảng chấm thi học máy tự động trực tuyến theo tiêu chuẩn Kaggle.
Thí sinh tự huấn luyện mô hình Machine Learning (Logistic Regression, Random Forest, Decision Tree, Neural Networks...) trên máy tính cá nhân hoặc Google Colab, sau đó nộp file predictions.csv để hệ thống chấm điểm tức thì.
Điểm số Public Leaderboard (30% test set) được cập nhật ngay lập tức sau mỗi lần nộp. Điểm Private Leaderboard (70% test set) sẽ được công bố sau khi kỳ thi kết thúc.`
  },
  {
    id: 2,
    title: 'Quy định định dạng file nộp bài (predictions.csv)',
    author: 'admin',
    authorRank: 'admin',
    date: '2026-09-09T09:30:00.000Z',
    score: 28,
    isSticky: false,
    body: `Để kết quả nộp bài được ghi nhận chính xác và tránh lỗi hệ thống, thí sinh cần lưu ý:
1. File nộp phải ở định dạng CSV (UTF-8) hoặc dán trực tiếp nội dung CSV vào khung nộp bài.
2. Khớp đúng tên cột kết quả (ví dụ: Survived cho Titanic, Species cho Iris, Outcome cho Tiểu đường...).
3. Số dòng dự đoán phải khớp chính xác số dòng của file test (không tính dòng tiêu đề).
4. Mỗi thí sinh có giới hạn số lần nộp mỗi ngày để rèn luyện tư duy tránh Overfitting trên Public test.`
  }
];

// ===== Blog Post =====
function BlogPost({ post }) {
  const [expanded, setExpanded] = useState(false);
  const lines = post.body.split('\n').filter(Boolean);
  const preview = lines.slice(0, 2).join(' ');

  return (
    <section className="post">
      <div className="post-header">
        <div className="vote">
          <button className="vote-btn" title="Upvote">▲</button>
          <div className="vote-score">{post.score}</div>
          <button className="vote-btn" title="Downvote">▼</button>
        </div>
        <div style={{ flex: 1 }}>
          <div className="post-title">
            {post.isSticky && <span className="sticky-post-star" title="Sticky">★</span>}
            <a href="#">{post.title}</a>
          </div>
          <div className="post-meta">
            <span className={`rate-${post.authorRank}`}><a href="#">{post.author}</a></span>
            <span>posted {formatDate(post.date)}</span>
          </div>
        </div>
      </div>
      <div className="post-body">
        {expanded ? (
          post.body.split('\n').map((line, i) => line ? <p key={i}>{line}</p> : null)
        ) : (
          <p>{preview}... <a href="#" onClick={e => { e.preventDefault(); setExpanded(true); }} style={{ color: '#5b9bd5', fontSize: '0.8rem' }}>read more</a></p>
        )}
      </div>
      <div className="post-footer">
        <span className={`rate-${post.authorRank}`}><a href="#">{post.author}</a></span>
        <span>
          {formatDate(post.date)}
          {' · '}
          <span style={{ color: 'var(--text-muted)' }}>Thông báo chính thức</span>
        </span>
      </div>
    </section>
  );
}

// ===== Tabs =====
function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs">
      <ul>
        {tabs.map(t => (
          <li key={t.id} className={`tab ${active === t.id ? 'active' : ''}`}>
            <a href="#" onClick={e => { e.preventDefault(); onChange(t.id); }}>
              {t.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SidebarSection({ title, children }) {
  return (
    <div className="sidebox">
      <h3>{title}</h3>
      <div className="sidebox-content">{children}</div>
    </div>
  );
}

// ===== Main Home Page =====
export default function HomePage() {
  const [stats, setStats] = useState({ problems: 0, users: 0, submissions: 0, contests: 0 });
  const [activeTab, setActiveTab] = useState('newsfeed');
  const [sideTab, setSideTab] = useState('topusers');
  const [topUsers, setTopUsers] = useState([]);
  const [newProblems, setNewProblems] = useState([]);
  const [recentSubmissions, setRecentSubmissions] = useState([]);

  useEffect(() => {
    API.getStats().then(setStats).catch(() => {});
    API.getTopUsers().then(setTopUsers).catch(() => {});
    API.getProblems({ page: 1, page_size: 6 }).then(d => setNewProblems(d.items || [])).catch(() => {});
    API.getSubmissions({ page: 1, page_size: 5 }).then(d => setRecentSubmissions(d.items || [])).catch(() => {});
  }, []);

  return (
    <div id="page-container">
      <WelcomeBox />

      <div className="content-row">
        {/* Main content */}
        <div className="content-left">
          <Tabs
            tabs={[
              { id: 'newsfeed', label: 'Newsfeed' },
              { id: 'blogs', label: 'Thông báo BTC' },
            ]}
            active={activeTab}
            onChange={setActiveTab}
          />

          <div className="sidebox">
            <div className="sidebox-content" style={{ border: 'unset', padding: '4px 10px' }}>
              {OFFICIAL_POSTS.map(post => (
                <BlogPost key={post.id} post={post} />
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="content-right">
          {/* Stats */}
          <SidebarSection title="Thống kê">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[
                { label: 'Bài tập', value: stats.problems },
                { label: 'Người dùng', value: stats.users },
                { label: 'Bài nộp', value: stats.submissions },
                { label: 'Kỳ thi', value: stats.contests },
              ].map(s => (
                <div key={s.label} style={{ textAlign: 'center', background: 'var(--bg-table-header)', borderRadius: 4, padding: '8px 4px' }}>
                  <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#5b9bd5', fontFamily: 'monospace' }}>{s.value}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </SidebarSection>

          {/* Top users / Top contributors with tabs */}
          <div className="sidebox">
            <div style={{ background: 'var(--bg-table-header)', padding: '4px 10px 0', borderBottom: '1px solid var(--border-primary)' }}>
              <div style={{ display: 'flex', gap: 0 }}>
                {[{ id: 'topusers', label: 'Top users' }, { id: 'topcontrib', label: 'Top contributors' }].map(t => (
                  <button
                    key={t.id}
                    onClick={() => setSideTab(t.id)}
                    style={{
                      background: sideTab === t.id ? 'var(--bg-primary)' : 'transparent',
                      border: '1px solid ' + (sideTab === t.id ? 'var(--border-primary)' : 'transparent'),
                      borderBottom: sideTab === t.id ? '1px solid var(--bg-primary)' : 'none',
                      color: sideTab === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                      padding: '4px 10px',
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      borderRadius: '3px 3px 0 0',
                      marginBottom: -1,
                      whiteSpace: 'nowrap',
                    }}
                  >{t.label}</button>
                ))}
              </div>
            </div>
            <div style={{ padding: 0 }}>
              <table className="table users-table" style={{ marginBottom: 0 }}>
                <thead>
                  <tr>
                    <th style={{ width: 32, padding: '4px 8px' }}>#</th>
                    <th>Username</th>
                    <th style={{ textAlign: 'right' }}>{sideTab === 'topusers' ? 'Rating' : 'Contrib.'}</th>
                  </tr>
                </thead>
                <tbody>
                  {topUsers.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', padding: '16px 8px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        Chưa có thí sinh trên bảng xếp hạng
                      </td>
                    </tr>
                  ) : (
                    topUsers.map(u => (
                      <tr key={u.rank}>
                        <td style={{ padding: '4px 8px' }}>{u.rank}</td>
                        <td>
                          <span className={u.is_admin ? 'admin' : 'rate-specialist'}>
                            <a href="#">{u.username}</a>
                          </span>
                        </td>
                        <td className="user-points">
                          {sideTab === 'topusers' ? u.rating : u.submissions}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div style={{ fontSize: '0.78rem', padding: '6px 10px', borderTop: '1px solid var(--border-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Cập nhật tự động</span>
                <Link to="/submissions">Xem bài nộp &gt;&gt;&gt;</Link>
              </div>
            </div>
          </div>

          {/* Recent submissions activity */}
          <SidebarSection title="Hoạt động gần đây">
            {recentSubmissions.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '8px 0', textAlign: 'center' }}>
                Chưa có bài nộp nào
              </div>
            ) : (
              <ul className="comment-stream-list">
                {recentSubmissions.map(s => (
                  <li key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span className="rate-none" style={{ paddingLeft: 4 }}>
                        <a href="#">{s.username || `User #${s.user_id}`}</a>
                      </span>
                      <span style={{ color: 'var(--text-muted)', margin: '0 4px' }}>→</span>
                      <Link to={`/problem/${s.problem_code}`}>{s.problem_code}</Link>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {timeAgo(s.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SidebarSection>

          {/* New problems */}
          <SidebarSection title="Bài tập mới">
            {newProblems.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '8px 0', textAlign: 'center' }}>
                Chưa có bài tập nào
              </div>
            ) : (
              <ul className="problem-list">
                {newProblems.map(p => (
                  <li key={p.code}>
                    <Link to={`/problem/${p.code}`}>{p.name}</Link>
                  </li>
                ))}
              </ul>
            )}
            <div style={{ fontSize: '0.78rem', marginTop: 6, color: 'var(--text-muted)' }}>
              <Link to="/problems">Xem toàn bộ bài tập &gt;&gt;</Link>
            </div>
          </SidebarSection>
        </div>
      </div>
    </div>
  );
}

