# 🖥️ Hướng Dẫn Chạy AI Judge Ở Local

Tài liệu này hướng dẫn cách chạy hệ thống **AI Judge** trên máy tính cá nhân (localhost) để phát triển và kiểm thử.

- **Backend**: FastAPI (Python) — chạy ở `http://localhost:8000`
- **Frontend**: React + Vite — chạy ở `http://localhost:5173`
- **Database**: SQLite (tự tạo file `aijudge.db`, không cần cài đặt gì thêm)

---

## 📦 Yêu Cầu Cài Đặt

Trước khi bắt đầu, hãy đảm bảo máy bạn đã cài:

| Phần mềm | Phiên bản khuyến nghị | Kiểm tra |
| :--- | :--- | :--- |
| **Python** | 3.11.x | `python --version` |
| **Node.js** | 18.x trở lên | `node --version` |
| **npm** | Đi kèm Node.js | `npm --version` |

---

## 🚀 Cách 1: Chạy Nhanh Bằng File `.bat` (Windows — Khuyên dùng)

Dự án đã có sẵn 2 file batch tự động:

### Chạy chế độ Development (2 cửa sổ riêng, có hot-reload)
Nhấp đúp vào file **`run_dev.bat`** hoặc chạy trong terminal:
```cmd
run_dev.bat
```
Lệnh này sẽ:
- Tự cài đặt thư viện Python (`requirements.txt`)
- Khởi động Backend ở `http://localhost:8000` (có `--reload`)
- Khởi động Frontend ở `http://localhost:5173`

Truy cập giao diện tại: **http://localhost:5173**

### Chạy chế độ Production (build sẵn, gộp chung 1 port)
```cmd
build_and_serve.bat
```
Lệnh này build Frontend React rồi để Backend phục vụ toàn bộ ở `http://localhost:8000`.

---

## 🔧 Cách 2: Chạy Thủ Công Từng Bước

Cách này áp dụng cho mọi hệ điều hành (Windows / macOS / Linux).

### Bước 1: Chạy Backend (FastAPI)

Mở một terminal:

```bash
# Di chuyển vào thư mục backend
cd backend

# (Khuyên dùng) Tạo và kích hoạt môi trường ảo Python
python -m venv .venv

# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

# Cài đặt thư viện
pip install -r requirements.txt

# Khởi động server (có hot-reload)
uvicorn main:app --reload --port 8000
```

Backend sẽ chạy ở: **http://localhost:8000**
Tài liệu API (Swagger): **http://localhost:8000/docs**

> Lần chạy đầu tiên, hệ thống tự tạo database SQLite, khởi tạo bảng và seed sẵn tài khoản admin + 11 bài toán mẫu.

### Bước 2: Chạy Frontend (React + Vite)

Mở một terminal **thứ hai** (giữ terminal backend đang chạy):

```bash
# Di chuyển vào thư mục frontend
cd frontend-react

# Cài đặt thư viện Node (chỉ cần chạy lần đầu)
npm install

# Khởi động dev server
npm run dev
```

Frontend sẽ chạy ở: **http://localhost:5173**

> Mặc định frontend gọi API tới `http://localhost:8000`. Nếu backend chạy ở cổng khác, tạo file `frontend-react/.env` với nội dung:
> ```env
> VITE_API_BASE=http://localhost:8000
> ```

---

## 🔑 Tài Khoản Đăng Nhập Mặc Định

Sau khi hệ thống khởi động, truy cập **http://localhost:5173** và đăng nhập:

- **Username**: `admin`
- **Password**: `admin123456`

---

## 🌐 Các Địa Chỉ Quan Trọng

| Dịch vụ | URL |
| :--- | :--- |
| Giao diện web (Frontend) | http://localhost:5173 |
| API Backend | http://localhost:8000 |
| API Docs (Swagger UI) | http://localhost:8000/docs |
| Health check | http://localhost:8000/health |

---

## ❓ Xử Lý Lỗi Thường Gặp

**1. Lỗi `port 8000 already in use` (cổng bị chiếm)**
Đổi sang cổng khác, ví dụ:
```bash
uvicorn main:app --reload --port 8001
```
Nhớ cập nhật `VITE_API_BASE=http://localhost:8001` trong `frontend-react/.env`.

**2. Frontend không gọi được API (lỗi CORS hoặc Network)**
- Kiểm tra backend đang chạy chưa (mở `http://localhost:8000/health`).
- Đảm bảo `VITE_API_BASE` trỏ đúng cổng backend.

**3. `npm run dev` báo thiếu module**
Chạy lại `npm install` trong thư mục `frontend-react`.

**4. Muốn reset database về ban đầu**
Xóa file `backend/aijudge.db` (hoặc file `.db` tương ứng) rồi khởi động lại backend — hệ thống sẽ tự tạo và seed lại dữ liệu.

---

Chúc bạn phát triển AI Judge thuận lợi! 🎉
