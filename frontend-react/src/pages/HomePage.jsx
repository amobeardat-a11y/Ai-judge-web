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
            <Link to="/login">đăng nhập</Link> để bắt đầu thử sức với các bài tập học máy thú vị!
          </p>
        </div>
      </div>
    </div>
  );
}

// ===== Blog Post (No Vote Buttons) =====
function BlogPost({ post }) {
  const [expanded, setExpanded] = useState(false);
  const bodyText = post.body || '';
  const lines = bodyText.split('\n').filter(Boolean);
  const isLong = lines.length > 2 || bodyText.length > 220;
  const preview = lines.slice(0, 2).join(' ');

  return (
    <section className="post" style={{ marginBottom: 16 }}>
      <div className="post-header" style={{ alignItems: 'flex-start', paddingBottom: 6 }}>
        <div style={{ flex: 1 }}>
          <div className="post-title" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
            {post.is_sticky && (
              <span className="sticky-post-star" title="Bài viết được ghim" style={{ color: '#ffaa00', fontSize: '1rem', fontWeight: 'bold' }}>
                ★
              </span>
            )}
            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {post.title}
            </span>

            {post.contest_id && (
              <Link
                to={`/contests/${post.contest_id}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: '0.74rem',
                  padding: '2px 8px',
                  background: 'rgba(91, 155, 213, 0.12)',
                  color: '#5b9bd5',
                  border: '1px solid rgba(91, 155, 213, 0.3)',
                  borderRadius: 3,
                  fontWeight: 600,
                  textDecoration: 'none'
                }}
              >
                🏆 Kỳ thi: {post.contest_name || `#${post.contest_id}`}
              </Link>
            )}
          </div>

          <div className="post-meta" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            <span className="rate-admin" style={{ fontWeight: 600 }}>
              {post.author_username || post.author?.username || 'admin'}
            </span>
            <span style={{ margin: '0 6px' }}>·</span>
            <span>Đăng lúc {formatDate(post.created_at)}</span>
          </div>
        </div>
      </div>

      <div className="post-body" style={{ marginTop: 4, lineHeight: 1.6, fontSize: '0.88rem' }}>
        {expanded || !isLong ? (
          <div>
            {bodyText.split('\n').map((line, i) =>
              line ? <p key={i} style={{ margin: '0 0 8px 0' }}>{line}</p> : <br key={i} />
            )}
            {isLong && (
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setExpanded(false); }}
                style={{ color: '#5b9bd5', fontSize: '0.8rem', fontWeight: 600 }}
              >
                ▲ Thu gọn
              </a>
            )}
          </div>
        ) : (
          <p style={{ margin: 0 }}>
            {preview}...{' '}
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); setExpanded(true); }}
              style={{ color: '#5b9bd5', fontSize: '0.8rem', fontWeight: 600 }}
            >
              Đọc tiếp »
            </a>
          </p>
        )}
      </div>

      <div className="post-footer" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border-secondary)', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
        <span>
          Người đăng: <strong style={{ color: 'var(--text-secondary)' }}>{post.author_username || post.author?.username || 'Ban Quản Trị'}</strong>
        </span>
        <span style={{ margin: '0 6px' }}>·</span>
        <span>
          {post.contest_name ? `Thông báo kỳ thi: ${post.contest_name}` : 'Thông báo toàn hệ thống'}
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
  const [blogs, setBlogs] = useState([]);
  const [loadingBlogs, setLoadingBlogs] = useState(true);
  const [activeTab, setActiveTab] = useState('newsfeed');
  const [topUsers, setTopUsers] = useState([]);
  const [newProblems, setNewProblems] = useState([]);
  const [recentSubmissions, setRecentSubmissions] = useState([]);

  useEffect(() => {
    API.getBlogs()
      .then(data => setBlogs(data || []))
      .catch(() => setBlogs([]))
      .finally(() => setLoadingBlogs(false));

    API.getTopUsers().then(setTopUsers).catch(() => {});
    API.getProblems({ page: 1, page_size: 6 }).then(d => setNewProblems(d.items || [])).catch(() => {});
    API.getSubmissions({ page: 1, page_size: 5 }).then(d => setRecentSubmissions(d.items || [])).catch(() => {});
  }, []);

  return (
    <div id="page-container">
      <WelcomeBox />

      <div className="content-row">
        {/* Main content (Blogs / Announcements) */}
        <div className="content-left">
          <Tabs
            tabs={[
              { id: 'newsfeed', label: 'Bảng tin & Thông báo' },
            ]}
            active={activeTab}
            onChange={setActiveTab}
          />

          <div className="sidebox">
            <div className="sidebox-content" style={{ border: 'unset', padding: '12px 14px' }}>
              {loadingBlogs ? (
                <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Đang tải thông báo từ Ban tổ chức...
                </div>
              ) : blogs.length === 0 ? (
                <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Chưa có thông báo hoặc bài viết nào từ Ban tổ chức.
                </div>
              ) : (
                blogs.map(post => (
                  <BlogPost key={post.id} post={post} />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="content-right">
          {/* Top users sidebox (Không có tab Contribute, không có Stats) */}
          <div className="sidebox">
            <h3>Bảng xếp hạng Top Users</h3>
            <div style={{ padding: 0 }}>
              <table className="table users-table" style={{ marginBottom: 0 }}>
                <thead>
                  <tr>
                    <th style={{ width: 36, padding: '6px 8px' }}>#</th>
                    <th>Thí sinh</th>
                    <th style={{ textAlign: 'right', paddingRight: 10 }}>Rating</th>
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
                    topUsers.slice(0, 10).map(u => (
                      <tr key={u.rank}>
                        <td style={{ padding: '5px 8px', fontFamily: 'monospace' }}>{u.rank}</td>
                        <td>
                          <span className={u.is_admin ? 'admin' : 'rate-specialist'}>
                            <Link to="/users" style={{ fontWeight: 600 }}>{u.username}</Link>
                          </span>
                        </td>
                        <td className="user-points" style={{ paddingRight: 10 }}>
                          {u.rating}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div style={{ fontSize: '0.78rem', padding: '8px 10px', borderTop: '1px solid var(--border-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Cập nhật tự động</span>
                <Link to="/users">Xem toàn bộ bảng xếp hạng &gt;&gt;</Link>
              </div>
            </div>
          </div>

          {/* Recent submissions activity */}
          <SidebarSection title="Hoạt động nộp bài gần đây">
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
