import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const FAQS = [
  {
    category: "Tổng quát",
    items: [
      {
        q: "AI Judge là gì?",
        a: "AI Judge là nền tảng chấm bài Machine Learning tự động. Thay vì chấm code, hệ thống chấm file predictions.csv chứa kết quả dự đoán của mô hình bạn đã train."
      },
      {
        q: "Tôi cần phần cứng gì để tham gia?",
        a: "Chỉ cần máy tính cá nhân. Không cần GPU. Bạn có thể dùng Google Colab miễn phí để train model, sau đó nộp file dự đoán lên hệ thống."
      },
      {
        q: "Làm sao để có tài khoản tham gia?",
        a: "Tài khoản do Ban tổ chức cấp phát. Bạn có thể liên hệ admin hoặc tự đăng ký nếu hệ thống cho phép."
      },
    ]
  },
  {
    category: "Nộp bài",
    items: [
      {
        q: "Định dạng file nộp bài như thế nào?",
        a: "File phải là CSV với cột Id và cột nhãn (ví dụ: Survived, Species...). Tải sample_submission.csv trong từng bài để xem đúng định dạng."
      },
      {
        q: "Tôi nộp bài được bao nhiêu lần?",
        a: "Không giới hạn số lần nộp trong giai đoạn thi. Điểm Public Leaderboard cập nhật ngay sau mỗi lần nộp."
      },
      {
        q: "Public và Private Leaderboard khác nhau thế nào?",
        a: "Public Leaderboard dùng 30% test set, hiển thị trong quá trình thi. Private Leaderboard dùng 70% test set còn lại, công bố sau khi kỳ thi kết thúc — đây là điểm chính thức."
      },
      {
        q: "File nộp của tôi bị lỗi, phải làm gì?",
        a: "Kiểm tra: (1) File đúng định dạng CSV, (2) Đủ số dòng so với X_test.csv, (3) Tên cột đúng với sample_submission.csv, (4) Không có giá trị null/NaN."
      },
    ]
  },
  {
    category: "Chấm điểm",
    items: [
      {
        q: "Các metric chấm điểm là gì?",
        a: "Tùy bài toán: Classification dùng Accuracy, F1-Score, AUC-ROC. Regression dùng RMSE, MAE. Mỗi bài hiển thị rõ metric đang dùng."
      },
      {
        q: "Tại sao điểm Public khác Private?",
        a: "Vì 2 tập test khác nhau. Mô hình overfit trên public test có thể cho điểm private thấp hơn. Nên ưu tiên mô hình có khả năng tổng quát hóa tốt."
      },
    ]
  },
  {
    category: "Tài khoản",
    items: [
      {
        q: "Tôi quên mật khẩu thì làm thế nào?",
        a: "Liên hệ admin để được reset mật khẩu. Hệ thống hiện chưa hỗ trợ tự reset qua email."
      },
      {
        q: "Tài khoản có hết hạn không?",
        a: "Admin có thể đặt thời hạn cho tài khoản thí sinh. Sau kỳ thi, tài khoản có thể bị xóa theo lịch dọn dẹp."
      },
    ]
  },
];

function FAQItem({ item, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <div style={{ borderBottom: "1px solid var(--border-primary)" }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          width: "100%",
          textAlign: "left",
          padding: "13px 0",
          background: "none",
          border: "none",
          cursor: "pointer",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          color: "var(--text-primary)",
          fontWeight: 600,
          fontSize: "0.9rem",
        }}
      >
        <span>{item.q}</span>
        <span style={{
          fontSize: "0.75rem",
          color: "var(--text-muted)",
          flexShrink: 0,
          transition: "transform 0.18s",
          transform: open ? "rotate(180deg)" : "none",
          display: "inline-block",
        }}>
          ▾
        </span>
      </button>
      {open && (
        <div style={{
          paddingBottom: 14,
          color: "var(--text-secondary)",
          fontSize: "0.875rem",
          lineHeight: 1.7,
        }}>
          {item.a}
        </div>
      )}
    </div>
  );
}

export default function FAQPage() {
  const [activeCategory, setActiveCategory] = useState("Tất cả");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    document.title = "FAQ — AI Judge";
  }, []);

  const categories = ["Tất cả", ...FAQS.map(f => f.category)];

  const visibleFAQs = FAQS
    .filter(g => activeCategory === "Tất cả" || g.category === activeCategory)
    .map(g => ({
      ...g,
      items: g.items.filter(item =>
        searchQuery === "" ||
        item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.a.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }))
    .filter(g => g.items.length > 0);

  return (
    <div id="page-container" style={{ maxWidth: 780 }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 8 }}>Câu hỏi thường gặp</h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
          Không tìm thấy câu trả lời? Liên hệ{" "}
          <Link to="/about" style={{ color: "var(--text-accent, #5b9bd5)" }}>admin</Link>.
        </p>
      </div>

      {/* Search */}
      <input
        id="faq-search"
        type="text"
        placeholder="Tìm kiếm câu hỏi..."
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        style={{
          width: "100%",
          padding: "8px 12px",
          borderRadius: 4,
          border: "1px solid var(--border-primary)",
          background: "var(--bg-secondary)",
          color: "var(--text-primary)",
          fontSize: "0.875rem",
          marginBottom: 14,
          outline: "none",
          boxSizing: "border-box",
        }}
      />

      {/* Category filter */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 28 }}>
        {categories.map(cat => (
          <button
            key={cat}
            id={"faq-cat-" + cat.replace(/\s/g, "-").toLowerCase()}
            className={"btn" + (activeCategory === cat ? " btn-primary" : "")}
            onClick={() => setActiveCategory(cat)}
            style={{ padding: "5px 12px", fontSize: "0.8rem" }}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* FAQ groups */}
      {visibleFAQs.length === 0 ? (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)", fontSize: "0.875rem" }}>
          Không tìm thấy câu hỏi phù hợp.
        </div>
      ) : (
        visibleFAQs.map((group, gi) => (
          <div key={gi} style={{ marginBottom: 32 }}>
            <div style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: "var(--text-muted)",
              marginBottom: 4,
              paddingBottom: 10,
              borderBottom: "2px solid var(--border-primary)",
            }}>
              {group.category}
            </div>
            {group.items.map((item, ii) => (
              <FAQItem
                key={ii}
                item={item}
                defaultOpen={gi === 0 && ii === 0 && !searchQuery}
              />
            ))}
          </div>
        ))
      )}

      <div style={{ marginTop: 32, paddingTop: 20, borderTop: "1px solid var(--border-primary)", display: "flex", gap: 10 }}>
        <Link to="/about" className="btn" id="faq-to-about" style={{ padding: "7px 16px", fontSize: "0.875rem" }}>
          About
        </Link>
        <Link to="/problems" className="btn btn-primary" id="faq-to-problems" style={{ padding: "7px 16px", fontSize: "0.875rem" }}>
          Xem bài tập
        </Link>
      </div>
    </div>
  );
}
