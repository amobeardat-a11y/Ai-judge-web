# Báo cáo lỗi: Trang Submissions lỗi 500 / CORS trên production

**Ngày:** 2026-10-01
**Môi trường:** Production (Render + Vercel + Neon PostgreSQL)
**Mức độ:** Nghiêm trọng (người dùng không xem được danh sách bài nộp)
**Trạng thái:** Đã khắc phục

---

## 1. Mô tả hiện tượng

- Trên frontend (Vercel), khi mở trang danh sách bài nộp, trình duyệt báo lỗi CORS:
  > Access to fetch ... has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
- Endpoint bị lỗi: `GET /api/submissions`.
- Môi trường **local (SQLite)** chạy bình thường, **không tái hiện** được lỗi.

## 2. Nguyên nhân gốc (Root cause)

Lỗi CORS chỉ là **triệu chứng phụ**, không phải nguyên nhân thật.

- Khi FastAPI ném ra lỗi **500 không được xử lý**, response trả về **không kèm header CORS**. Vì vậy trình duyệt hiển thị thành lỗi CORS, che mất lỗi 500 thật bên dưới.
- Nguyên nhân thật: database Postgres trên production có các dòng trong bảng `submissions` với **giá trị NULL** ở cột `description` và `status`.
- Trong khi đó, schema `SubmissionOut` (Pydantic v2) khai báo hai trường này là kiểu `str` **bắt buộc (không nullable)**. Khi serialize dữ liệu có NULL → Pydantic **validation thất bại** → ném 500.
- Local SQLite không lỗi vì dữ liệu test đầy đủ, không có NULL.

## 3. Phạm vi ảnh hưởng

- Mọi người dùng truy cập trang danh sách bài nộp đều bị chặn.
- Chỉ xảy ra trên production (dữ liệu Postgres có NULL), không xảy ra ở local.

## 4. Cách khắc phục (3 lớp phòng NULL)

### Lớp 1 — Đọc dữ liệu an toàn (`backend/main.py`)
Thêm `field_validator(mode="before")` vào `SubmissionOut` để ép NULL về giá trị mặc định khi serialize:

```python
@field_validator("description", mode="before")
@classmethod
def _desc_default(cls, v):
    return v if v is not None else ""

@field_validator("status", mode="before")
@classmethod
def _status_default(cls, v):
    return v if v is not None else "pending"
```

### Lớp 2 — Chặn NULL ngay khi ghi (`backend/main.py` + `backend/models.py`)
- Khi tạo bài nộp: `description=(description or "").strip()[:255]`.
- Model thêm `server_default` để DB tự điền mặc định lúc INSERT:

```python
file_path   = Column(String(512), default="", server_default="")
description = Column(String(255), default="", server_default="")
status      = Column(String(20),  default="pending", server_default="pending")
error_msg   = Column(Text,         default="", server_default="")
```

### Lớp 3 — Dọn dữ liệu cũ lúc khởi động (`backend/main.py`, trong `lifespan`)
Mỗi lần deploy, chạy UPDATE để vá các dòng NULL đang tồn tại (cho cả SQLite lẫn Postgres):

```python
conn.execute(text("UPDATE submissions SET description = '' WHERE description IS NULL"))
conn.execute(text("UPDATE submissions SET status = 'pending' WHERE status IS NULL"))
conn.execute(text("UPDATE submissions SET error_msg = '' WHERE error_msg IS NULL"))
conn.execute(text("UPDATE submissions SET file_path = '' WHERE file_path IS NULL"))
conn.commit()
```

## 5. Kiểm thử

- `python -c "import main"` → import OK sau mỗi thay đổi.
- `TestClient(app)` với lifespan: `GET /api/submissions?page=1&page_size=30&mine=false` → **HTTP 200**.
- Kiểm tra DB local: 13 bài nộp, **0 dòng NULL** ở `description` / `status` / `created_at`.

## 6. Commit liên quan

| Commit | Nội dung |
|--------|----------|
| `42074cb` | Thêm validator chống NULL cho `SubmissionOut` |
| `81f8ad4` | Phòng NULL 3 lớp (main.py + models.py) |

## 7. Bài học rút ra

1. **Lỗi 500 có thể "giả dạng" lỗi CORS** — khi gặp CORS trên endpoint vốn đã cấu hình đúng, hãy kiểm tra log server để tìm lỗi 500 thật.
2. **Chống NULL phải làm ở nhiều lớp** — không chỉ ở phía đọc (validator), mà cả lúc ghi (insert + server_default) và dọn dữ liệu cũ (migration), vì dữ liệu bẩn có thể đã tồn tại từ trước.
3. **Local không lỗi ≠ production không lỗi** — khác biệt dữ liệu (SQLite đầy đủ vs Postgres có NULL) khiến bug chỉ xuất hiện trên production.
