import React, { useEffect } from "react";
import { Link } from "react-router-dom";

const STEPS = [
  {
    step: "1",
    title: "Đăng nhập",
    desc: "Đăng nhập bằng tài khoản do Ban tổ chức cấp phát. Nếu chưa có tài khoản, liên hệ admin để được tạo.",
  },
  {
    step: "2",
    title: "Chọn bài tập",
    desc: 'Vào mục Bài tập, chọn bài muốn giải. Tải về file train.csv (dữ liệu huấn luyện) và X_test.csv (dữ liệu cần dự đoán).',
  },
  {
    step: "3",
    title: "Huấn luyện mô hình",
    desc: "Dùng Python, Jupyter Notebook hoặc Google Colab để train model trên train.csv. Không cần GPU — Logistic Regression hay Random Forest đều đủ để bắt đầu.",
  },
  {
    step: "4",
    title: "Tạo file dự đoán",
    desc: "Chạy mô hình trên X_test.csv, xuất kết quả ra file predictions.csv đúng định dạng (có cột Id và cột nhãn như sample_submission.csv).",
  },
  {
    step: "5",
    title: "Nộp bài",
    desc: "Vào trang bài tập, chọn Upload và nộp file predictions.csv. Hệ thống chấm điểm ngay lập tức và cập nhật lên Leaderboard.",
  },
  {
    step: "6",
    title: "Theo dõi kết quả",
    desc: "Xem điểm Public Leaderboard (30% test set) ngay sau khi nộp. Điểm Private (70% test set) được công bố sau khi kỳ thi kết thúc.",
  },
];


export default function AboutPage() {
  useEffect(() => {
    document.title = "About — AI Judge";
  }, []);

  return (
    <div id="page-container" style={{ maxWidth: 780 }}>

      {/* Giới thiệu ngắn */}
      <div style={{ marginBottom: 36 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 10 }}>Về AI Judge</h1>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.75 }}>
          <strong>AI Judge</strong> là hệ thống chấm bài Machine Learning tự động trực tuyến dành cho
          các kỳ thi lập trình AI. Thí sinh tự huấn luyện mô hình trên máy cá nhân và nộp file
          dự đoán để được chấm điểm tức thì — không cần GPU, không cần server riêng.
        </p>
      </div>

      <hr style={{ border: "none", borderTop: "1px solid var(--border-primary)", marginBottom: 36 }} />

      {/* Hướng dẫn sử dụng */}
      <div style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 20 }}>Hướng dẫn sử dụng</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {STEPS.map((s, i) => (
            <div key={i} style={{ display: "flex", gap: 20, paddingBottom: 24, position: "relative" }}>
              {/* Step number + line */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%",
                  border: "2px solid var(--border-primary)",
                  background: "var(--bg-secondary)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 700, fontSize: "0.85rem", color: "var(--text-primary)",
                  flexShrink: 0,
                }}>
                  {s.step}
                </div>
                {i < STEPS.length - 1 && (
                  <div style={{ width: 1, flex: 1, marginTop: 6, background: "var(--border-primary)" }} />
                )}
              </div>
              {/* Content */}
              <div style={{ paddingTop: 4 }}>
                <div style={{ fontWeight: 600, marginBottom: 4, fontSize: "0.9rem" }}>{s.title}</div>
                <div style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: 1.65 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 8 }}>
          <Link to="/faq" style={{ fontSize: "0.875rem", color: "#5b9bd5" }}>
            Xem thêm câu hỏi thường gặp (FAQ)
          </Link>
        </div>
      </div>

      <hr style={{ border: "none", borderTop: "1px solid var(--border-primary)", marginBottom: 36 }} />

      {/* Tác giả */}
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 16 }}>Nhóm phát triển</h2>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
          Made with ♥ by <strong>Nguyễn Hữu Đạt</strong>
        </p>
      </div>

      {/* Footer links */}
      <div style={{ paddingTop: 4, display: "flex", gap: 10 }}>
        <a
          href="https://github.com/amobeardat-a11y/Ai-judge-web"
          target="_blank"
          rel="noreferrer"
          className="btn"
          id="about-github"
          style={{ padding: "7px 16px", fontSize: "0.875rem" }}
        >
          GitHub
        </a>
        <Link to="/problems" className="btn btn-primary" id="about-problems" style={{ padding: "7px 16px", fontSize: "0.875rem" }}>
          Xem bài tập
        </Link>
      </div>
    </div>
  );
}
