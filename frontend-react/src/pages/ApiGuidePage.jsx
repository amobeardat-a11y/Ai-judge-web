import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API } from "../api";

const BASE = API.base;

const FULL_SCRIPT = `import requests
import pandas as pd

# ====== CẤU HÌNH ======
BASE = "${BASE}"
PROBLEM = "AI-001"          # <-- đổi thành mã bài bạn muốn nộp
USERNAME = "your_username"  # <-- tài khoản do Ban tổ chức cấp
PASSWORD = "your_password"

# ====== 1. Đăng nhập lấy token ======
resp = requests.post(f"{BASE}/api/auth/login",
                     json={"username": USERNAME, "password": PASSWORD})
resp.raise_for_status()
TOKEN = resp.json()["access_token"]
HEADERS = {"Authorization": f"Bearer {TOKEN}"}
print("Đăng nhập thành công.")

# ====== 2. Tải dataset ======
for ft, fname in [("train", "train.csv"),
                  ("test", "X_test.csv"),
                  ("sample", "sample_submission.csv")]:
    r = requests.get(f"{BASE}/api/problems/{PROBLEM}/download/{ft}",
                     headers=HEADERS, allow_redirects=True)
    r.raise_for_status()
    with open(fname, "wb") as f:
        f.write(r.content)
    print("Đã tải", fname)

# ====== 3. Train model của bạn ======
train = pd.read_csv("train.csv")
test = pd.read_csv("X_test.csv")
sample = pd.read_csv("sample_submission.csv")

# TODO: huấn luyện mô hình, dự đoán trên test, tạo predictions.csv
submission = sample.copy()  # baseline: nộp thử theo mẫu
submission.to_csv("predictions.csv", index=False)

# ====== 4. Nộp bài ======
with open("predictions.csv", "rb") as f:
    res = requests.post(f"{BASE}/api/problems/{PROBLEM}/submit",
        headers=HEADERS,
        files={"file": ("predictions.csv", f, "text/csv")},
        data={"description": "Nộp từ Colab / API"})
print(res.status_code, res.json())`;

const ENDPOINTS = [
  {
    method: "POST",
    path: "/api/auth/login",
    desc: "Đăng nhập, trả về access_token dùng cho các request sau.",
    body: 'JSON: { "username": "...", "password": "..." }',
  },
  {
    method: "GET",
    path: "/api/problems/{code}/download/{train|test|sample}",
    desc: "Tải train.csv, X_test.csv hoặc sample_submission.csv. Cần header Authorization.",
    body: "Header: Authorization: Bearer <token>",
  },
  {
    method: "POST",
    path: "/api/problems/{code}/submit",
    desc: "Nộp file dự đoán. Gửi dạng multipart/form-data.",
    body: 'files: file=predictions.csv | data: description="..."',
  },
];

function CodeBlock({ code, label }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div style={{ position: "relative", marginBottom: 20 }}>
      {label && (
        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 6, fontWeight: 600 }}>
          {label}
        </div>
      )}
      <button
        type="button"
        onClick={copy}
        className="btn"
        style={{
          position: "absolute",
          top: label ? 26 : 8,
          right: 8,
          zIndex: 2,
          padding: "3px 10px",
          fontSize: "0.72rem",
          fontWeight: 600,
          background: copied ? "rgba(0, 204, 102, 0.18)" : "var(--bg-button)",
          color: copied ? "#00cc66" : "var(--text-secondary)",
          border: "1px solid var(--border-primary)",
        }}
      >
        {copied ? "Đã copy ✓" : "Copy"}
      </button>
      <pre
        style={{
          background: "var(--bg-code, #0d1117)",
          color: "var(--text-code, #c9d1d9)",
          padding: "14px 16px",
          borderRadius: 6,
          overflowX: "auto",
          fontSize: "0.82rem",
          lineHeight: 1.55,
          border: "1px solid var(--border-primary)",
          margin: 0,
        }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ApiGuidePage() {
  useEffect(() => {
    document.title = "Hướng dẫn nộp bài qua API — AI Judge";
  }, []);

  return (
    <div id="page-container" style={{ maxWidth: 820 }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 10 }}>
          Nộp bài qua API / Google Colab
        </h1>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.75 }}>
          Bạn có thể đăng nhập, tải dataset, huấn luyện mô hình và nộp bài hoàn toàn bằng code
          Python — chạy trên máy cá nhân hoặc trên <strong>Google Colab miễn phí</strong>.
          Copy đoạn script bên dưới, điền tài khoản và mã bài, rồi chạy.
        </p>
      </div>

      {/* Cách nhanh: tải notebook */}
      <div
        style={{
          background: "rgba(246, 173, 60, 0.08)",
          border: "1px solid rgba(246, 173, 60, 0.3)",
          borderRadius: 6,
          padding: "14px 16px",
          marginBottom: 28,
        }}
      >
        <h3 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 8, color: "#f6ad3c" }}>
          Cách nhanh nhất
        </h3>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, fontSize: "0.9rem", margin: 0 }}>
          Vào trang của một bài tập bất kỳ, bấm nút{" "}
          <strong>“Tải notebook Colab (.ipynb)”</strong> để tải notebook starter đã điền sẵn code.
          Sau đó lên{" "}
          <a href="https://colab.research.google.com" target="_blank" rel="noopener noreferrer" style={{ color: "#5b9bd5" }}>
            colab.research.google.com
          </a>{" "}
          → <em>File → Upload notebook</em> → chọn file vừa tải, điền tài khoản và chạy lần lượt các cell.
        </p>
        <Link
          to="/problems"
          className="btn btn-primary"
          style={{ marginTop: 12, display: "inline-block", padding: "6px 14px", fontSize: "0.85rem" }}
        >
          Đi tới danh sách bài tập →
        </Link>
      </div>

      {/* Script đầy đủ */}
      <h2 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 12 }}>
        Script Python đầy đủ (copy & chạy)
      </h2>
      <CodeBlock code={FULL_SCRIPT} />

      {/* Bảng endpoint */}
      <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "28px 0 12px" }}>
        Các endpoint chính
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
        {ENDPOINTS.map((ep) => (
          <div
            key={ep.path}
            style={{
              border: "1px solid var(--border-primary)",
              borderRadius: 6,
              padding: "12px 14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 3,
                  background: ep.method === "GET" ? "rgba(91, 155, 213, 0.15)" : "rgba(0, 204, 102, 0.15)",
                  color: ep.method === "GET" ? "#5b9bd5" : "#00cc66",
                }}
              >
                {ep.method}
              </span>
              <code style={{ fontSize: "0.84rem", color: "var(--text-primary)", fontFamily: "monospace" }}>
                {ep.path}
              </code>
            </div>
            <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
              {ep.desc}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4, fontFamily: "monospace" }}>
              {ep.body}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          fontSize: "0.85rem",
          color: "var(--text-muted)",
          borderTop: "1px solid var(--border-primary)",
          paddingTop: 16,
          lineHeight: 1.7,
        }}
      >
        <strong>Lưu ý:</strong> Token có hiệu lực 7 ngày. Base URL hiện tại của hệ thống là{" "}
        <code style={{ color: "#5b9bd5" }}>{BASE}</code>. Số dòng của{" "}
        <code>predictions.csv</code> phải khớp với <code>X_test.csv</code> và tên cột phải giống{" "}
        <code>sample_submission.csv</code>.
      </div>
    </div>
  );
}
