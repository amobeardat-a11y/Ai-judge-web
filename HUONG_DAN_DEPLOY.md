# 🚀 Hướng Dẫn Chi Tiết Triển Khai AI Judge (Vercel + Render + Neon Postgres)

Tài liệu này hướng dẫn chi tiết từng bước đưa hệ thống **AI Judge** lên môi trường Production trên Internet hoàn toàn **miễn phí 100%**, hiệu năng cao và ổn định cho các kỳ thi học máy / AI:
- **Frontend**: [Vercel](https://vercel.com) (CDN toàn cầu, tốc độ tải trang cực nhanh, tự động SSL).
- **Backend**: [Render.com](https://render.com) (Web Service Python FastAPI, tự động build & deploy khi push GitHub).
- **Database**: [Neon.tech](https://neon.tech) (Serverless PostgreSQL miễn phí, bền bỉ, kết nối siêu tốc).

---

## 📋 Mục Lục
1. [Chuẩn bị mã nguồn lên GitHub](#1-chuẩn-bị-mã-nguồn-lên-github)
2. [Bước 1: Khởi tạo Database Neon PostgreSQL](#bước-1-khởi-tạo-database-neon-postgresql-5-phút)
3. [Bước 2: Triển khai Backend lên Render.com](#bước-2-triển-khai-backend-lên-rendercom-10-phút)
4. [Bước 3: Triển khai Frontend lên Vercel](#bước-3-triển-khai-frontend-lên-vercel-5-phút)
5. [Bước 4: Kiểm tra và Vận hành hệ thống](#bước-4-kiểm-tra-và-vận-hành-hệ-thống)
6. [Xử lý lỗi thường gặp & Tối ưu miễn phí](#xử-lý-lỗi-thường-gặp--mẹo-tối-ưu)

---

## 1. Chuẩn bị mã nguồn lên GitHub

Nếu bạn chưa đưa dự án lên GitHub, hãy thực hiện các lệnh sau trên terminal tại thư mục gốc của dự án:

```bash
# 1. Kiểm tra trạng thái git
git status

# 2. Thêm toàn bộ file vào git (đảm bảo .gitignore đã loại bỏ aijudge.db và node_modules)
git add .

# 3. Commit mã nguồn
git commit -m "feat: complete AI Judge platform ready for deployment"

# 4. Đẩy mã nguồn lên repository GitHub của bạn (thay URL bên dưới bằng repo của bạn)
git remote add origin https://github.com/YOUR_USERNAME/ai-judge.git
git branch -M main
git push -u origin main
```

---

## Bước 1: Khởi tạo Database Neon PostgreSQL (5 phút)

[Neon](https://neon.tech) cung cấp cơ sở dữ liệu PostgreSQL Serverless miễn phí 0.5 GB, tự động sao lưu và cực kỳ phù hợp cho AI Judge.

1. Truy cập [https://neon.tech](https://neon.tech) và chọn **Sign Up** (đăng nhập bằng tài khoản GitHub hoặc Google).
2. Nhấp vào **New Project**:
   - **Name**: `ai-judge-db`
   - **Region**: Chọn **Singapore (ap-southeast-1)** (để có tốc độ kết nối nhanh nhất về Việt Nam).
   - **PostgreSQL Version**: `16` (hoặc mặc định).
   - Nhấp **Create Project**.
3. Sau khi tạo xong, màn hình Dashboard sẽ hiện mục **Connection Details**:
   - Chọn kiểu: **Connection string**
   - Đánh dấu chọn **Pooled connection** (khuyên dùng để chịu tải nhiều kết nối đồng thời).
   - Nhấp nút **Copy** chuỗi kết nối.
   - Chuỗi kết nối sẽ có định dạng:
     ```text
     postgresql://neondb_owner:AbCdEf123456@ep-cool-cloud-123456-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     ```
   *(Lưu chuỗi kết nối này lại để dùng ở Bước 2).*

---

## Bước 2: Triển khai Backend lên Render.com (10 phút)

1. Truy cập [https://render.com](https://render.com) và đăng nhập bằng tài khoản **GitHub**.
2. Tại trang Dashboard, nhấp vào nút **New +** ở góc trên bên phải $\rightarrow$ Chọn **Web Service**.
3. Chọn tùy chọn **Build and deploy from a Git repository** $\rightarrow$ Nhấp **Next**.
4. Chọn repository `ai-judge` của bạn (nếu chưa thấy, nhấp *Configure access on GitHub* để cấp quyền truy cập repository).
5. Điền thông tin cấu hình dịch vụ như sau:

| Trường cấu hình | Giá trị điền | Ghi chú |
| :--- | :--- | :--- |
| **Name** | `aijudge-backend` | Tên dịch vụ (sẽ tạo thành subdomain URL) |
| **Region** | **Singapore (Southeast Asia)** | Cùng region với Neon Postgres |
| **Branch** | `main` | Nhánh chứa code chính thức |
| **Root Directory** | `backend` | ⚠️ **BẮT BUỘC ĐIỀN**: Trỏ vào thư mục backend |
| **Runtime** | `Python 3` | |
| **Build Command** | `pip install -r requirements.txt` | Cài đặt các thư viện Python |
| **Start Command** | `uvicorn main:app --host 0.0.0.0 --port $PORT` | Khởi chạy máy chủ FastAPI |
| **Instance Type** | **Free** ($0/month) | |

6. Kéo xuống phần **Environment Variables** (Biến môi trường) $\rightarrow$ Nhấp **Add Environment Variable**:

| Key | Value | Ý nghĩa |
| :--- | :--- | :--- |
| `DATABASE_URL` | *(Dán chuỗi kết nối Neon Postgres đã copy ở Bước 1)* | Kết nối cơ sở dữ liệu |
| `SECRET_KEY` | *(Xem hướng dẫn tạo bên dưới* ⬇️*)* | 🔐 Mã hóa JWT token — **BẮT BUỘC** |
| `ALLOWED_ORIGINS` | `https://ai-judge.vercel.app` | 🔐 Giới hạn CORS chỉ cho domain Vercel |
| `PYTHON_VERSION` | `3.11.9` | Cố định phiên bản Python ổn định |

> **🔐 Cách tạo `SECRET_KEY` an toàn** — Chạy lệnh này trên terminal của bạn:
> ```bash
> python -c "import secrets; print(secrets.token_hex(32))"
> ```
> Kết quả sẽ là một chuỗi 64 ký tự ngẫu nhiên, ví dụ:
> ```
> a3f8d2e1c7b946f05e123d4a8e9c0b2f7d5e6a1b3c4d5e6f7a8b9c0d1e2f3a4
> ```
> Copy chuỗi đó và dán vào ô Value của `SECRET_KEY` trên Render.
>
> ⚠️ **CẢNH BÁO**: Nếu bạn **không set `SECRET_KEY`**, server sẽ **từ chối khởi động** khi kết nối với PostgreSQL (production mode) để bảo vệ hệ thống.

7. Nhấp vào **Create Web Service**.
8. Render sẽ tự động tải source code, cài đặt `requirements.txt`, kết nối đến Neon Postgres, tự động tạo các bảng và chạy `seed_database()` khởi tạo sẵn tài khoản admin cùng toàn bộ 11 bài toán.
9. Khi quá trình hoàn tất, góc trên bên trái sẽ hiện huy hiệu xanh **Live**.
10. Copy URL backend do Render cấp phát, ví dụ:
    ```text
    https://aijudge-backend.onrender.com
    ```
11. **Kiểm tra nhanh**: Mở tab mới trên trình duyệt và truy cập `https://aijudge-backend.onrender.com/health`, nếu thấy:
    ```json
    {"status": "healthy"}
    ```
    tức là Backend đã hoạt động hoàn hảo!

---

## Bước 3: Triển khai Frontend lên Vercel (5 phút)

1. Truy cập [https://vercel.com](https://vercel.com) và đăng nhập bằng tài khoản **GitHub**.
2. Tại màn hình Dashboard, nhấp **Add New...** $\rightarrow$ Chọn **Project**.
3. Tại danh sách repository, tìm repository `ai-judge` và nhấp **Import**.
4. Cấu hình các thông số triển khai:
   - **Project Name**: `ai-judge` (hoặc tên bạn muốn).
   - **Framework Preset**: `Vite` (Vercel tự động nhận diện).
   - **Root Directory**: Nhấp vào nút **Edit** $\rightarrow$ Chọn thư mục `frontend-react` $\rightarrow$ Nhấp **Continue**. *(⚠️ Bắt buộc chọn thư mục `frontend-react`)*.
   - **Build Command**: Giữ mặc định `npm run build`
   - **Output Directory**: Giữ mặc định `dist`
5. Mở mục **Environment Variables**:
   - **Name**: `VITE_API_BASE`
   - **Value**: Dán URL Render Backend ở Bước 2 (ví dụ: `https://aijudge-backend.onrender.com`).
   - *(Lưu ý quan trọng: Không để dấu gạch chéo `/` ở cuối URL)*.
   - Nhấp **Add**.
6. Nhấp nút **Deploy**.
7. Chờ khoảng 1 phút, Vercel sẽ thông báo **Congratulations! Your project has been deployed**.
8. Nhấp vào ảnh thumbnail hoặc đường link để truy cập trang web của bạn (ví dụ: `https://ai-judge.vercel.app`).

---

## Bước 4: Kiểm tra và Vận hành hệ thống

Sau khi deploy thành công:

1. **Đăng nhập Quản trị viên**:
   - Truy cập URL Vercel của bạn, nhấp **Đăng nhập**.
   - Tài khoản mặc định:
     - **Username**: `admin`
     - **Password**: `admin123456`
2. **Khám phá và Nộp bài**:
   - Truy cập tab **Bài tập**: Xem 11 bài toán từ Titanic, Iris, Penguins, Diabetes, Boston Housing, Tiếng Việt NLP đến các bài mới như Bảo hiểm y tế, Giá nhà California, Ung thư vú, Rời bỏ ngân hàng.
   - Tải về `train.csv` và `X_test.csv`.
   - Nộp thử file dự đoán và xem kết quả tính điểm tức thì trên Leaderboard.
3. **Quản lý Thí sinh cho Kỳ thi**:
   - Vào mục **Admin** $\rightarrow$ **Quản lý tài khoản**:
   - Chọn số lượng tài khoản cần tạo (ví dụ: 30 hoặc 50 tài khoản).
   - Đặt tiền tố (ví dụ: `vnoi_team_`).
   - Chọn thời hạn sử dụng: **3 tháng** (mặc định), **Theo số ngày** hoặc **Vĩnh viễn**.
   - Nhấp **Tạo tài khoản**. Hệ thống sẽ tự động tạo và xuất ra file **Excel (.xlsx)** gồm Username, Password và Ngày hết hạn để gửi cho thí sinh.

---

## Xử lý lỗi thường gặp & Mẹo tối ưu

### 1. Khắc phục độ trễ khởi động của Render (Render Cold Start)
- **Hiện tượng**: Gói Free của Render sẽ tạm "ngủ" (spin down) nếu không có lượt truy cập nào trong 15 phút. Khi có người dùng mới truy cập, trang web có thể mất khoảng 30–50 giây để khởi động lại máy chủ backend.
- **Giải pháp giữ backend luôn thức 24/7 (Miễn phí 100%)**:
  1. Đăng ký tài khoản miễn phí tại [https://cron-job.org](https://cron-job.org) hoặc [https://uptimerobot.com](https://uptimerobot.com).
  2. Tạo một cron job ping định kỳ mỗi **10 phút một lần** đến URL health check:
     ```text
     https://aijudge-backend.onrender.com/health
     ```
  3. Máy chủ Render sẽ luôn nhận được request định kỳ và không bao giờ bị rơi vào trạng thái ngủ!

### 2. Cấu hình CORS cho domain Vercel
- Biến môi trường `ALLOWED_ORIGINS` kiểm soát domain nào được phép gọi API.
- Khi **không set** (dev local): server chấp nhận mọi domain (`*`), thuận tiện cho phát triển.
- Khi đã **set trên Render** (production): server chỉ chấp nhận đúng domain bạn khai báo.
- **Nếu bạn đổi domain Vercel** (ví dụ thêm custom domain `.vn`), hãy cập nhật `ALLOWED_ORIGINS` trên Render thành:
  ```text
  https://ai-judge.vercel.app,https://aijudge.edu.vn
  ```
  *(Phân tách nhiều domain bằng dấu phẩy, không có khoảng trắng đầu/cuối)*.

### 3. Lỗi 404 khi tải lại trang (F5) trên Vercel
- File `frontend-react/vercel.json` đã được cài đặt sẵn cấu hình rewrite toàn bộ URL về `index.html`:
  ```json
  {
    "rewrites": [
      { "source": "/(.*)", "destination": "/index.html" }
    ]
  }
  ```
  Nhờ đó bạn có thể F5 ở bất kỳ route nào (`/problems`, `/submissions`, `/problem/AI-001`, `/admin/users`) mà không bao giờ gặp lỗi 404.

### 4. Thay đổi biến môi trường sau khi đã Deploy
- **Nếu đổi URL Backend**: Vào Vercel $\rightarrow$ Chọn project $\rightarrow$ **Settings** $\rightarrow$ **Environment Variables** $\rightarrow$ Cập nhật `VITE_API_BASE` $\rightarrow$ Vào tab **Deployments** $\rightarrow$ Nhấp dấu ba chấm `...` ở bản deploy mới nhất $\rightarrow$ Chọn **Redeploy**.
- **Nếu đổi Database**: Vào Render $\rightarrow$ Chọn service `aijudge-backend` $\rightarrow$ **Environment** $\rightarrow$ Sửa `DATABASE_URL` $\rightarrow$ Render sẽ tự động restart và kết nối đến DB mới.

---

Chúc bạn triển khai thành công hệ thống AI Judge và tổ chức các kỳ thi AI/ML tuyệt vời! 🏆
