const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

export const API = {
  base: API_BASE,

  async getStats() {
    try {
      const r = await fetch(`${API_BASE}/api/stats`);
      return r.json();
    } catch {
      return { problems: 0, users: 0, submissions: 0, contests: 0 };
    }
  },

  async getProblems(params = {}) {
    try {
      const qs = new URLSearchParams(params).toString();
      const r = await fetch(`${API_BASE}/api/problems?${qs}`);
      return r.json();
    } catch {
      return { total: 0, items: [] };
    }
  },

  async getProblem(code, contestId = null, token = null) {
    const qs = contestId ? `?contest_id=${contestId}` : '';
    const headers = {};
    const authToken = token || localStorage.getItem('aijudge_token');
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const r = await fetch(`${API_BASE}/api/problems/${code}${qs}`, { headers });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không tìm thấy bài tập');
    return r.json();
  },

  async getSubmissions(params = {}, token = null) {
    try {
      const cleanParams = {};
      Object.keys(params).forEach(k => {
        if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
          cleanParams[k] = params[k];
        }
      });
      const qs = new URLSearchParams(cleanParams).toString();
      const headers = {};
      const authToken = token || localStorage.getItem('aijudge_token');
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const r = await fetch(`${API_BASE}/api/submissions?${qs}`, { headers });
      return r.json();
    } catch {
      return { total: 0, items: [] };
    }
  },

  getSubmissionDownloadUrl(subId, token = null) {
    let url = `${API_BASE}/api/submissions/${subId}/download`;
    const authToken = token || localStorage.getItem('aijudge_token');
    if (authToken) url += `?token=${encodeURIComponent(authToken)}`;
    return url;
  },

  getDatasetDownloadUrl(code, fileType, token = null) {
    let url = `${API_BASE}/api/problems/${code}/download/${fileType}`;
    const authToken = token || localStorage.getItem('aijudge_token');
    if (authToken) url += `?token=${encodeURIComponent(authToken)}`;
    return url;
  },

  getStarterNotebookUrl(code) {
    return `${API_BASE}/api/problems/${code}/starter-notebook`;
  },

  async previewSubmission(subId, token = null) {
    const headers = {};
    const authToken = token || localStorage.getItem('aijudge_token');
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const r = await fetch(`${API_BASE}/api/submissions/${subId}/preview`, { headers });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể xem nội dung bài nộp');
    return r.json();
  },

  async getLeaderboard(code, type = 'public', token = null) {
    try {
      const headers = {};
      const authToken = token || localStorage.getItem('aijudge_token');
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const r = await fetch(`${API_BASE}/api/problems/${code}/leaderboard?type=${type}`, { headers });
      return r.json();
    } catch {
      return { entries: [], metric: 'accuracy', type };
    }
  },

  async getContests() {
    try {
      const r = await fetch(`${API_BASE}/api/contests`);
      return r.json();
    } catch {
      return [];
    }
  },

  async getContest(id, token = null) {
    const headers = {};
    const authToken = token || localStorage.getItem('aijudge_token');
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const r = await fetch(`${API_BASE}/api/contests/${id}`, { headers });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không tìm thấy thông tin kỳ thi');
    return r.json();
  },

  async getContestLeaderboard(id, type = 'public', token = null) {
    try {
      const headers = {};
      const authToken = token || localStorage.getItem('aijudge_token');
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const r = await fetch(`${API_BASE}/api/contests/${id}/leaderboard?type=${type}`, { headers });
      return r.json();
    } catch {
      return { entries: [], type, problems: [] };
    }
  },

  async getContestSubmissions(id, token) {
    try {
      const r = await fetch(`${API_BASE}/api/contests/${id}/submissions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return r.json();
    } catch {
      return [];
    }
  },

  async getTopUsers() {
    try {
      const r = await fetch(`${API_BASE}/api/top-users`);
      return r.json();
    } catch {
      return [];
    }
  },

  async login(username, password) {
    const r = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!r.ok) throw new Error((await r.json()).detail);
    return r.json();
  },

  async register(username, email, password) {
    const r = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
    if (!r.ok) throw new Error((await r.json()).detail);
    return r.json();
  },

  async me(token) {
    const r = await fetch(`${API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unauthorized');
    return r.json();
  },

  async chatWithAI(message, token, sessionUsedTokens = 0) {
    const r = await fetch(`${API_BASE}/api/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        message,
        session_used_tokens: sessionUsedTokens
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const error = new Error(data?.detail?.message || data?.detail || 'Không thể kết nối trợ lý AI');
      error.attempts = data?.detail?.attempts || [];
      throw error;
    }
    return data;
  },

  async submitProblem(code, formData, token) {
    const r = await fetch(`${API_BASE}/api/problems/${code}/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail);
    return r.json();
  },

  async mySubmissions(code, token) {
    const r = await fetch(`${API_BASE}/api/problems/${code}/submissions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error();
    return r.json();
  },

  // ===== Admin APIs =====
  async getAdminProblems(token) {
    const r = await fetch(`${API_BASE}/api/admin/problems`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể lấy danh sách bài tập');
    return r.json();
  },

  async toggleProblemActive(code, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/toggle-active/${code}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi đổi trạng thái');
    return r.json();
  },

  async toggleProblemPublic(code, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/toggle-public/${code}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi đổi chế độ bài tập');
    return r.json();
  },

  async inspectCsv(formData, token) {
    const r = await fetch(`${API_BASE}/api/admin/datasets/inspect-csv`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi đọc file CSV');
    return r.json();
  },

  async createProblemAutoSplit(formData, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/create-auto-split`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi tạo bài tập');
    return r.json();
  },

  async createProblemManual(formData, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/create-manual`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi tạo bài tập');
    return r.json();
  },

  async createProblemExternal(formData, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/create-external`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi tạo bài tập liên kết ngoài');
    return r.json();
  },

  async updateProblem(code, formData, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/${code}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi cập nhật bài tập');
    return r.json();
  },

  async deleteProblem(code, token) {
    const r = await fetch(`${API_BASE}/api/admin/problems/${code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi xóa bài tập');
    return r.json();
  },

  // ===== Admin User Management =====
  async getAdminUsers(token) {
    const r = await fetch(`${API_BASE}/api/admin/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể lấy danh sách người dùng');
    return r.json();
  },

  async batchGenerateUsers(data, token) {
    const r = await fetch(`${API_BASE}/api/admin/users/batch-generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi tạo tài khoản hàng loạt');
    return r.json();
  },

  async exportUsersExcel(usersList, token) {
    const r = await fetch(`${API_BASE}/api/admin/users/export-excel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ users: usersList }),
    });
    if (!r.ok) throw new Error('Lỗi khi xuất file Excel');
    const blob = await r.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `danh_sach_tai_khoan_${Date.now()}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  async deleteUser(userId, token) {
    const r = await fetch(`${API_BASE}/api/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi xóa người dùng');
    return r.json();
  },

  async cleanupExpiredUsers(token) {
    const r = await fetch(`${API_BASE}/api/admin/users/cleanup-expired`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi dọn dẹp tài khoản');
    return r.json();
  },

  // ===== Admin Contest Management =====
  async getAdminContests(token) {
    const r = await fetch(`${API_BASE}/api/admin/contests`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể tải danh sách kỳ thi');
    return r.json();
  },

  async createContest(data, token) {
    const r = await fetch(`${API_BASE}/api/admin/contests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi tạo kỳ thi');
    return r.json();
  },

  async updateContest(contestId, data, token) {
    const r = await fetch(`${API_BASE}/api/admin/contests/${contestId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi cập nhật kỳ thi');
    return r.json();
  },

  async deleteContest(contestId, token) {
    const r = await fetch(`${API_BASE}/api/admin/contests/${contestId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi xóa kỳ thi');
    return r.json();
  },

  async toggleContestPublic(contestId, token) {
    const r = await fetch(`${API_BASE}/api/admin/contests/${contestId}/toggle-public`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi đổi trạng thái kỳ thi');
    return r.json();
  },

  async toggleContestReveal(contestId, token) {
    const r = await fetch(`${API_BASE}/api/admin/contests/${contestId}/toggle-reveal`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Lỗi khi đổi trạng thái công bố điểm');
    return r.json();
  },

  // ===== Blogs & Announcements =====
  async getBlogs(params = {}) {
    try {
      const qs = new URLSearchParams(params).toString();
      const r = await fetch(`${API_BASE}/api/blogs${qs ? `?${qs}` : ''}`);
      if (!r.ok) return [];
      return r.json();
    } catch {
      return [];
    }
  },

  async getBlog(id) {
    const r = await fetch(`${API_BASE}/api/blogs/${id}`);
    if (!r.ok) throw new Error((await r.json()).detail || 'Không tìm thấy bài viết');
    return r.json();
  },

  async createBlog(data, token) {
    const r = await fetch(`${API_BASE}/api/admin/blogs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể tạo bài viết');
    return r.json();
  },

  async updateBlog(id, data, token) {
    const r = await fetch(`${API_BASE}/api/admin/blogs/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể cập nhật bài viết');
    return r.json();
  },

  async deleteBlog(id, token) {
    const r = await fetch(`${API_BASE}/api/admin/blogs/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) throw new Error((await r.json()).detail || 'Không thể xóa bài viết');
    return r.json();
  }
};

// ===== Empty fallbacks (No fake data) =====
export const MOCK_PROBLEMS = [];
export const MOCK_SUBMISSIONS = [];
export const MOCK_LEADERBOARD = [];
export const MOCK_POSTS = [];
export const MOCK_CONTESTS = [];

// ===== Helpers =====
export function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60) return `${Math.floor(diff)} giây trước`;
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return `${Math.floor(diff / 86400)} ngày trước`;
}

export function formatDate(dateStr) {
  const d = new Date(dateStr);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}, ${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
}

export function contestStatus(contest) {
  const now = Date.now();
  const start = new Date(contest.start_time).getTime();
  const end = new Date(contest.end_time).getTime();
  if (now < start) return 'upcoming';
  if (now > end) return 'ended';
  return 'ongoing';
}

const LOWER_IS_BETTER_METRICS = new Set([
  'rmse', 'mae', 'rmsle', 'mape', 'smape', 'log_loss', 'binary_crossentropy'
]);

export function isLowerBetterMetric(metric = '') {
  return LOWER_IS_BETTER_METRICS.has(metric.toLowerCase().replaceAll('-', '_').replaceAll(' ', '_'));
}

export function getRatingClass(rating, isAdmin = false, isStaff = false) {
  if (isAdmin) return 'admin';
  if (isStaff) return 'staff';
  if (!rating) return 'rate-none';
  if (rating >= 3200) return 'rate-legendary-grandmaster';
  if (rating >= 2600) return 'rate-international-grandmaster';
  if (rating >= 2400) return 'rate-grandmaster';
  if (rating >= 2300) return 'rate-international-master';
  if (rating >= 2100) return 'rate-master';
  if (rating >= 1900) return 'rate-candidate-master';
  if (rating >= 1600) return 'rate-expert';
  if (rating >= 1400) return 'rate-specialist';
  if (rating >= 1200) return 'rate-pupil';
  return 'rate-newbie';
}

export function getScoreLevel(score, metric = 'accuracy') {
  if (score === null || score === undefined) {
    return { level: 'none', color: '#888888', label: '—', pct: 0, text: 'Chưa có điểm' };
  }

  const m = (metric || '').toLowerCase();
  const isRegression = isLowerBetterMetric(m);

  if (isRegression) {
    let good = 3.0;
    let medium = 6.0;
    if (m.includes('smape') || m.includes('mape')) [good, medium] = [10, 25];
    if (m.includes('log_loss') || m.includes('binary_crossentropy') || m.includes('rmsle')) [good, medium] = [0.5, 1.0];
    if (score <= good) return { level: 'high', color: '#00cc66', label: 'Cao', pct: 90, text: 'Sai số thấp (Cao)' };
    if (score <= medium) return { level: 'medium', color: '#ffaa00', label: 'Vừa', pct: 60, text: 'Sai số trung bình (Vừa)' };
    return { level: 'low', color: '#ff4444', label: 'Thấp', pct: 30, text: 'Sai số cao (Thấp)' };
  }

  // 0.0 - 1.0 metrics (Accuracy, F1, AUC)
  const pct = Math.max(0, Math.min(100, Math.round(score * 1000) / 10));
  if (pct >= 80) {
    return { level: 'high', color: '#00cc66', label: 'Cao', pct, text: `${pct}% (Cao)` };
  } else if (pct >= 50) {
    return { level: 'medium', color: '#ffaa00', label: 'Vừa', pct, text: `${pct}% (Vừa)` };
  } else {
    return { level: 'low', color: '#ff4444', label: 'Thấp', pct, text: `${pct}% (Thấp)` };
  }
}

export function formatScore(score, metric = '') {
  if (score === null || score === undefined) return '—';
  const m = (metric || '').toLowerCase();
  if (m.includes('smape') || m.includes('mape')) {
    return score.toFixed(2) + '%';
  }
  if (isLowerBetterMetric(m)) {
    return score.toFixed(3);
  }
  return (score * 100).toFixed(1) + '%';
}

export function getStatusClass(status, score = null, metric = '') {
  if (score !== null && score !== undefined) {
    const sl = getScoreLevel(score, metric);
    return sl.level; // 'high' | 'medium' | 'low'
  }
  return 'high';
}

export function getStatusLabel(status, score = null, metric = '') {
  if (score !== null && score !== undefined) {
    return formatScore(score, metric);
  }
  return 'Hoàn thành';
}
