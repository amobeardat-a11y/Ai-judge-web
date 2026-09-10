# BÁO CÁO KIỂM TRA TỐI ƯU TÍNH TOÁN (PERFORMANCE & COMPUTATION AUDIT)
*Dự án: AI Judge — Nền tảng chấm bài AI/ML Kaggle-style*
*Ngày lập: 10/09/2026*

---

## I. TỔNG QUAN HIỆU NĂNG HỆ THỐNG

Hệ thống hiện tại hoạt động chính xác về mặt logic, an toàn về mặt bảo mật và đáp ứng đầy đủ các tiêu chuẩn kiểm thử. Tuy nhiên, khi hệ thống bước vào môi trường thực tế (có nhiều thí sinh nộp bài cùng lúc hoặc dữ liệu lớn), có **4 nhóm vấn đề tính toán** có thể gây nghẽn:

| Nhóm vấn đề | Vị trí | Mức độ ảnh hưởng | Hiện tượng khi chịu tải |
| :--- | :--- | :---: | :--- |
| **1. Vấn nạn N+1 Query & Quét cạn bảng (Full Table Scan)** | `models.py`, `main.py` | 🔴 **Nghiêm trọng (Critical)** | DB bị nghẽn (1 trang web bắn tới 200+ queries), CPU DB tăng cao. |
| **2. Thuật toán $O(K \times N)$ lặp lại chuỗi trong Scorer** | `scorer.py` | 🟡 **Trung bình - Cao** | Chấm điểm chậm khi số lớp (classes) lớn hoặc dataset dài hàng chục ngàn dòng. |
| **3. Đọc đĩa I/O & Parse CSV lặp đi lặp lại file đáp án** | `main.py` | 🟡 **Trung bình** | Mỗi bài nộp đều đọc lại file CSV đáp án từ ổ cứng và chạy lại sniffer nhận diện header. |
| **4. Blocking Event Loop & CPU Spikes** | `main.py` | 🟡 **Trung bình** | Dùng synchronous Pandas trong route `async def` làm treo Event Loop của Uvicorn. |

---

## II. CHI TIẾT CÁC ĐIỂM NGHẼN VÀ ĐỀ XUẤT TỐI ƯU

---

### 1. Database & ORM: Vấn nạn N+1 Query và Thiếu Index

#### 🔴 Điểm nghẽn 1.1: Endpoint `/api/top-users` bắn tới $1 + 2U$ queries
- **Vị trí**: `backend/main.py` (dòng ~309 - 340)
- **Thực trạng**:
  ```python
  users = db.query(User).filter(User.is_active == True).all()
  for u in users:
      sub_count = db.query(Submission).filter(Submission.user_id == u.id).count() # Query 1
      ac_count = db.query(Submission).filter(
          Submission.user_id == u.id,
          Submission.status.in_(["accepted", "high", "medium"])
      ).count() # Query 2
  ```
  Nếu hệ thống có **1,000 thí sinh**, 1 lần tải trang chủ sẽ kích hoạt **2,001 câu lệnh SQL riêng biệt** vào database. Sau đó lại sort toàn bộ trong RAM Python rồi chỉ lấy 10 người.
- **Tối ưu đề xuất**:
  Thay thế toàn bộ bằng **1 câu lệnh SQL duy nhất** sử dụng `JOIN`, `GROUP BY`, `COUNT(*)` và `CASE WHEN`:
  ```sql
  SELECT u.username, u.is_admin,
         COUNT(s.id) AS submissions,
         SUM(CASE WHEN s.status IN ('accepted', 'high', 'medium') THEN 1 ELSE 0 END) AS solved
  FROM users u
  LEFT JOIN submissions s ON u.id = s.user_id
  WHERE u.is_active = true
  GROUP BY u.id
  ORDER BY solved DESC, submissions DESC
  LIMIT 10;
  ```
  *(Tiết kiệm: từ 2,001 queries → đúng 1 query duy nhất).*

---

#### 🔴 Điểm nghẽn 1.2: Bảng `submissions` hoàn toàn không có Index cho Foreign Keys
- **Vị trí**: `backend/models.py` (dòng ~52 - 72)
- **Thực trạng**:
  Trong `Submission`, các cột:
  - `user_id` (không có `index=True`)
  - `problem_id` (không có `index=True`)
  - `created_at` (không có `index=True`)
  - `public_score` / `status` (không có `index=True`)
- **Hậu quả**:
  - Khi thí sinh nộp bài hoặc xem lịch sử bài nộp cá nhân (`Submission.user_id == user.id`), Database phải **Full Table Scan (quét cạn)** toàn bộ bảng submissions từ dòng đầu đến dòng cuối.
  - Khi có 100,000 bài nộp trong kỳ thi, mỗi thao tác tra cứu bài nộp sẽ duyệt qua 100,000 dòng.
- **Tối ưu đề xuất**:
  1. Thêm `index=True` vào `user_id`, `problem_id`, `created_at`.
  2. Tạo **Composite Index (Index kết hợp)** cho bảng xếp hạng:
     `Index('ix_submissions_lb', 'problem_id', 'public_score')`
     Giúp truy vấn Leaderboard chạy tức thì qua B-Tree Index thay vì quét toàn bộ bảng.

---

#### 🟡 Điểm nghẽn 1.3: N+1 Query tại `/api/submissions` và `/api/problems`
- **Vị trí**:
  - `all_submissions`: `backend/main.py` (dòng ~559 - 580)
  - `list_problems`: `backend/main.py` (dòng ~360 - 378)
  - `leaderboard`: `backend/main.py` (dòng ~618 - 627)
- **Thực trạng**:
  - Trang xem tất cả bài nộp (`/api/submissions`): Lấy 30 submissions, sau đó chạy vòng lặp 30 lần, mỗi lần gọi 2 queries tìm `User` và `Problem` → **61 queries/trang**.
  - Danh sách bài tập (`/api/problems`): Lấy 50 problems, vòng lặp 50 lần đếm submissions và tính điểm trung bình → **101 queries/trang**.
  - Bảng xếp hạng (`/api/leaderboard`): Group by lấy 100 users, sau đó loop 100 lần để query username → **101 queries**.
- **Tối ưu đề xuất**:
  - Dùng `options(joinedload(Submission.user), joinedload(Submission.problem))` để nạp trong 1 query.
  - Trong Leaderboard, join trực tiếp `User` vào câu lệnh aggregate để lấy luôn `username`.

---

#### 🟡 Điểm nghẽn 1.4: Vòng lặp Delete tuần tự trong `/api/admin/users/cleanup-expired`
- **Vị trí**: `backend/main.py` (dòng ~1219 - 1222)
- **Thực trạng**:
  ```python
  for u in expired_users:
      db.query(Submission).filter(Submission.user_id == u.id).delete()
      db.delete(u)
  ```
  Nếu có 300 tài khoản hết hạn, backend sẽ gửi 300 câu lệnh DELETE `submissions` + 300 câu lệnh DELETE `users`.
- **Tối ưu đề xuất**:
  Xóa theo lô (bulk delete) bằng 1 câu lệnh duy nhất:
  ```python
  expired_ids = [u.id for u in expired_users]
  db.query(Submission).filter(Submission.user_id.in_(expired_ids)).delete(synchronize_session=False)
  db.query(User).filter(User.id.in_(expired_ids)).delete(synchronize_session=False)
  ```

---

### 2. Thuật toán chấm điểm (`scorer.py`): CPU & Memory Optimization

#### 🔴 Điểm nghẽn 2.1: Thuật toán tính F1 Đa lớp (`f1_macro`, `f1_weighted`) có độ phức tạp $O(K \times N)$ với thao tác chuỗi dư thừa
- **Vị trí**: `backend/scorer.py` (dòng ~236 - 255)
- **Thực trạng**:
  ```python
  def _calc_class_f1(preds, truth, cls):
      tp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == cls and str(g).strip().lower() == cls)
      fp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == cls and str(g).strip().lower() != cls)
      fn = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() != cls and str(g).strip().lower() == cls)
  ```
  Với bài toán phân loại có $K$ nhãn (ví dụ $K=10$ classes, dataset $N=10,000$ mẫu):
  - Với **mỗi class**, hàm duyệt qua toàn bộ $N$ dòng đến **4 lần riêng biệt** qua 4 generator expressions.
  - Trong mỗi lần so sánh, lại gọi `str(x).strip().lower()` liên tục.
  - Tổng số lần lặp: $4 \times K \times N = 400,000$ lần.
  - Tổng số lần cấp phát và chuẩn hóa chuỗi: $800,000$ lần trên mỗi bài nộp.
- **Tối ưu đề xuất**:
  1. Chuẩn hóa chuỗi trước 1 lần duy nhất ($2N$ operations).
  2. Sử dụng **Confusion Matrix 1-pass (duyệt 1 lượt duy nhất $O(N)$)** bằng `collections.Counter`:
     ```python
     tp = Counter(); fp = Counter(); fn = Counter(); support = Counter()
     for p, g in zip(preds_clean, truth_clean):
         support[g] += 1
         if p == g:
             tp[p] += 1
         else:
             fp[p] += 1
             fn[g] += 1
     ```
  - **Kết quả tối ưu**: Từ $400,000$ vòng lặp giảm xuống còn đúng $10,000$ vòng lặp (**tăng tốc ~40 lần**, giảm triệt để áp lực lên Garbage Collector của Python).

---

#### 🟡 Điểm nghẽn 2.2: Phân tách tập Public/Private bị tính 2 lần (Redundant Shuffle & Set Filtering)
- **Vị trí**: `backend/scorer.py` (dòng ~210 - 223)
- **Thực trạng**:
  ```python
  pub_idx  = _get_public_indices(n_total, public_ratio, seed)
  priv_idx = _get_private_indices(n_total, public_ratio, seed)
  ```
  Bên trong `_get_private_indices`, hàm này lại gọi lại `_get_public_indices` lần thứ 2:
  - Khởi tạo lại RNG, sinh lại dãy số, shuffle ngẫu nhiên lại từ đầu lần 2.
  - Chuyển thành `set()`, rồi duyệt qua toàn bộ `range(n_total)` để lọc `if i not in public`.
- **Tối ưu đề xuất**:
  Chỉ cần shuffle 1 lần duy nhất và cắt lát (slice):
  ```python
  def split_public_private_indices(n_total: int, public_ratio: float, seed: int):
      rng = random.Random(seed)
      indices = list(range(n_total))
      rng.shuffle(indices)
      n_public = max(1, int(n_total * public_ratio))
      return sorted(indices[:n_public]), sorted(indices[n_public:])
  ```
  *(Tiết kiệm: Giảm 50% thời gian tạo chỉ mục, loại bỏ hoàn toàn việc tạo set và lookup phụ).*

---

#### 🟡 Điểm nghẽn 2.3: Đọc và parse lại file đáp án (`y_answer.csv`) trên từng bài nộp
- **Vị trí**: `backend/main.py` (dòng ~479 - 483) & `backend/scorer.py` (dòng ~377)
- **Thực trạng**:
  File đáp án `y_answer.csv` của mỗi bài toán là **cố định và không thay đổi**. Tuy nhiên:
  - Mỗi khi thí sinh nộp bài: Hệ thống đọc file từ ổ cứng `read_text()` → gọi `_detect_and_parse_csv()` → gọi `csv.Sniffer()` → parse từng dòng CSV → bóc tách nhãn `extract_ground_truth_values()`.
  - Trong một kỳ thi có nhiều thí sinh nộp bài cùng lúc, ổ cứng và CPU phải làm lại cùng một công việc giống nhau liên tục.
- **Tối ưu đề xuất**:
  Sử dụng **In-Memory Cache** (lưu sẵn mảng nhãn đáp án đã bóc tách trong RAM, chỉ đọc lại nếu file trên đĩa có thay đổi `mtime`):
  - Tốc độ lấy đáp án chuẩn: từ ~15ms (I/O + sniff + parse) giảm xuống **0.0001ms** (truy cập RAM trực tiếp).

---

### 3. Concurrency, I/O & CPU Locking (`main.py`)

#### 🟡 Điểm nghẽn 3.1: Chạy Pandas đồng bộ trong route `async def` làm khóa Event Loop
- **Vị trí**: `backend/main.py` (dòng ~714 - 726)
  ```python
  @app.post("/api/admin/datasets/inspect-csv", tags=["admin"])
  async def admin_inspect_csv(...):
      ...
      df = pd.read_csv(io.BytesIO(content), nrows=500)
  ```
- **Thực trạng**:
  Trong kiến trúc FastAPI/Uvicorn, một hàm khai báo `async def` sẽ chạy trực tiếp trên **luồng chính (Main Event Loop)**.
  Khi admin tải lên một file CSV lớn để inspect, `pd.read_csv()` chiếm trọn CPU luồng chính trong vài trăm mili-giây. Trong suốt khoảng thời gian đó, **toàn bộ request của tất cả thí sinh khác gửi lên server đều bị đóng băng (block)**.
- **Tối ưu đề xuất**:
  Đổi từ `async def` thành `def` thông thường:
  ```python
  @app.post("/api/admin/datasets/inspect-csv", tags=["admin"])
  def admin_inspect_csv(...):
  ```
  FastAPI sẽ tự động đưa hàm này sang ThreadPool riêng (`anyio.to_thread`), giải phóng hoàn toàn Event Loop chính.

---

#### 🟡 Điểm nghẽn 3.2: Khóa CPU khi Batch Generate tài khoản
- **Vị trí**: `backend/main.py` (dòng ~1042 - 1097)
- **Thực trạng**:
  Mỗi mật khẩu băm qua `bcrypt.hashpw` mất khoảng $100 - 150\text{ms}$ (theo tiêu chuẩn bảo mật).
  Khi admin yêu cầu sinh hàng loạt 200 tài khoản trong 1 HTTP request:
  $$200 \times 150\text{ms} = 30\text{ giây}$$
  Luồng xử lý sẽ bị CPU 100% liên tục 30s, dễ dẫn tới lỗi **HTTP 504 Gateway Timeout** trên Render hoặc Vercel.
- **Tối ưu đề xuất**:
  - Giảm `max count` cho mỗi lần sinh tức thì xuống 50 tài khoản/lần, hoặc
  - Sử dụng background task xử lý nếu số lượng lớn.

---

#### 🟢 Điểm nghẽn 3.3: Tải nén Dataset dùng Buffer RAM `io.BytesIO`
- **Vị trí**: `backend/main.py` (dòng ~991 - 997)
- **Thực trạng**:
  Hàm `/api/admin/problems/export-dataset/{code}` gom tất cả file của bài tập và nén trực tiếp vào `io.BytesIO()`. Nếu bài tập chứa file hình ảnh hoặc dataset lớn (ví dụ 100MB+), RAM của tiến trình Python sẽ bị đội lên đột ngột.
- **Tối ưu đề xuất**:
  Ghi file zip ra thư mục tạm (`tempfile.NamedTemporaryFile`) rồi trả về `FileResponse(background=cleanup_task)` thay vì gánh toàn bộ dữ liệu nhị phân trong RAM.

---

### 4. Client-Side & Network Waterfall (`frontend-react`)

#### 🟡 Điểm nghẽn 4.1: Tải Trang Chủ kích hoạt hiệu ứng "Thác nước" (Waterfall)
- **Vị trí**: `frontend-react/src/pages/HomePage.jsx` (dòng ~140 - 144)
- **Thực trạng**:
  Khi người dùng truy cập trang chủ `/`:
  ```javascript
  API.getStats();            // 4 queries
  API.getTopUsers();         // 1 + 2U queries (~201 queries với 100 users)
  API.getProblems(page=1);   // 1 + 2*6 = 13 queries
  API.getSubmissions(page=1);// 1 + 2*5 = 11 queries
  ```
  Tổng cộng 1 lượt vào trang chủ kích hoạt tới **hơn 220 queries** vào database.
- **Tối ưu đề xuất**:
  - Caching phía Backend: Thêm `Cache-Control: public, max-age=30` hoặc lưu cache in-memory 30 giây cho `stats` và `top_users`.
  - Phía React: Tránh re-fetch khi chuyển qua lại giữa các tab nếu dữ liệu đã được nạp gần đó.

---

## III. BẢNG TỔNG HỢP & ĐỀ XUẤT THỨ TỰ ƯU TIÊN NÂNG CẤP

| Độ ưu tiên | Khu vực | Hành động tối ưu | Tác động đạt được |
| :---: | :--- | :--- | :--- |
| **P1** 🔴 | **Database Models** | Thêm Index cho `user_id`, `problem_id`, `created_at` trong `submissions` | Tránh quét cạn toàn bộ bảng, tra cứu tăng tốc $100\times - 1000\times$. |
| **P1** 🔴 | **Top Users Endpoint** | Viết lại `/api/top-users` dùng SQL `GROUP BY` thay vì loop 2,000 queries | Giảm từ hàng ngàn query xuống 1 query duy nhất, tải trang chủ cực nhanh. |
| **P2** 🟡 | **Scorer F1-Score** | Chuyển `_calc_class_f1` từ $O(K \times N)$ sang Confusion Matrix 1-pass $O(N)$ | Chấm bài F1 Macro/Weighted nhanh hơn $40\times$, tiết kiệm bộ nhớ GC. |
| **P2** 🟡 | **Answer Cache** | Cache mảng đáp án `y_answer.csv` trên RAM | Cắt giảm 100% thao tác đọc đĩa và parse lại CSV đáp án khi chấm bài. |
| **P3** 🟡 | **Submissions & Problems** | Dùng `joinedload` trong SQLAlchemy cho `/api/submissions` | Giảm từ 61 queries xuống 1 query trên mỗi trang xem bài nộp. |
| **P3** 🟢 | **FastAPI Event Loop** | Đổi `async def admin_inspect_csv` → `def` thường | Tránh treo Event Loop Uvicorn khi Admin inspect CSV. |
