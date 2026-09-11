import React, { useEffect, useState } from "react";
import { API } from "../api";

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("solved");
  const [totalProblems, setTotalProblems] = useState(11);

  useEffect(() => {
    document.title = "Users — AI Judge";
    loadUsers();
  }, []);

  async function loadUsers() {
    setLoading(true);
    API.getProblems({ page: 1, page_size: 1 }).then(d => {
      if (d && typeof d.total === "number" && d.total > 0) {
        setTotalProblems(d.total);
      }
    }).catch(() => {});

    try {
      let data = [];
      try {
        const r = await fetch(API.base + "/api/users");
        if (r.ok) data = await r.json();
        else data = await API.getTopUsers();
      } catch {
        data = await API.getTopUsers();
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch {
      setUsers([]);
    }
    setLoading(false);
  }

  const filtered = users
    .filter(u => u.username?.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === "solved") {
        const sa = a.solved_count ?? a.solved ?? 0;
        const sb = b.solved_count ?? b.solved ?? 0;
        return sb - sa || (a.username || "").localeCompare(b.username || "");
      }
      return (b.submission_count ?? b.submissions ?? 0) - (a.submission_count ?? a.submissions ?? 0);
    });

  return (
    <div id="page-container">
      <h2 style={{ fontSize: "1.3rem", fontWeight: 700, marginBottom: 18 }}>
        Bảng xếp hạng người dùng
      </h2>

      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <input
          id="user-search"
          type="text"
          placeholder="Tìm tên người dùng..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1, minWidth: 180, padding: "6px 10px",
            borderRadius: 4, border: "1px solid var(--border-primary)",
            background: "var(--bg-secondary)", color: "var(--text-primary)",
            fontSize: "0.875rem", outline: "none",
          }}
        />
        <button
          id="sort-solved"
          className={"btn" + (sortBy === "solved" ? " btn-primary" : "")}
          onClick={() => setSortBy("solved")}
          style={{ padding: "6px 12px", fontSize: "0.82rem" }}
        >
          Bài giải được
        </button>
        <button
          id="sort-submissions"
          className={"btn" + (sortBy === "submissions" ? " btn-primary" : "")}
          onClick={() => setSortBy("submissions")}
          style={{ padding: "6px 12px", fontSize: "0.82rem" }}
        >
          Bài nộp
        </button>
      </div>

      <div className="sidebox" style={{ width: "100%", overflow: "hidden" }}>
        <div style={{ overflowX: "auto", width: "100%" }}>
          <table className="table striped" style={{ width: "100%", borderCollapse: "collapse", margin: 0 }}>
            <thead>
              <tr>
                <th style={{ width: 60, textAlign: "center" }}>#</th>
                <th style={{ minWidth: 200 }}>Người dùng</th>
                <th style={{ textAlign: "center", width: 120 }}>Bài giải</th>
                <th style={{ textAlign: "center", width: 120 }}>Bài nộp</th>
                <th style={{ textAlign: "center", width: 120 }}>Tỷ lệ AC</th>
                <th style={{ textAlign: "center", width: 320, minWidth: 240 }}>Tiến độ</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>Đang tải...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                  {search ? "Không tìm thấy người dùng \"" + search + "\"" : "Chưa có người dùng nào"}
                </td></tr>
              ) : (
                filtered.map((user, idx) => {
                  const solved = user.solved_count ?? user.solved ?? 0;
                  const submissions = user.submission_count ?? user.submissions ?? 0;
                  const rate = submissions > 0 ? ((solved / submissions) * 100).toFixed(0) : null;
                  const pct = Math.round((solved / Math.max(1, totalProblems)) * 100);
                  const rank = idx + 1;
                  return (
                    <tr key={user.id ?? user.username} id={"user-row-" + rank}>
                      <td style={{ textAlign: "center", fontWeight: 700, color: rank <= 3 ? ["#f5a623", "#aaa", "#cd7f32"][rank-1] : "var(--text-muted)", fontSize: "0.9rem" }}>
                        {rank}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{
                            width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                            background: "hsl(" + ((user.username?.charCodeAt(0) ?? 65) * 17 % 360) + ", 55%, 38%)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#fff", fontWeight: 700, fontSize: "0.8rem",
                          }}>
                            {(user.username || "?").charAt(0).toUpperCase()}
                          </div>
                          <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{user.username}</span>
                          {user.is_admin && (
                            <span style={{ fontSize: "0.65rem", background: "#c00", color: "#fff", padding: "1px 5px", borderRadius: 2, fontWeight: 700 }}>
                              admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: "center", fontWeight: 700, color: solved > 0 ? "#00cc66" : "var(--text-muted)" }}>
                        {solved}
                      </td>
                      <td style={{ textAlign: "center", color: "var(--text-secondary)" }}>{submissions}</td>
                      <td style={{ textAlign: "center", color: rate >= 50 ? "#00cc66" : rate >= 20 ? "#ffaa00" : "var(--text-muted)", fontWeight: 600 }}>
                        {rate !== null ? rate + "%" : "—"}
                      </td>
                      <td style={{ padding: "8px 24px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--border-primary)", overflow: "hidden" }}>
                            <div style={{
                              width: pct + "%", height: "100%", borderRadius: 4,
                              background: rank === 1 ? "#f5a623" : rank === 2 ? "#aaa" : rank === 3 ? "#cd7f32" : "#5b9bd5",
                              transition: "width 0.5s ease",
                            }} />
                          </div>
                          <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", minWidth: 38, textAlign: "right" }}>{pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!loading && (
        <div style={{ marginTop: 8, color: "var(--text-muted)", fontSize: "0.8rem", textAlign: "right" }}>
          {filtered.length} / {users.length} người dùng
        </div>
      )}
    </div>
  );
}
