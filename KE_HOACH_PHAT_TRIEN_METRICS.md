# 🚀 KẾ HOẠCH PHÁT TRIỂN & MỞ RỘNG AI JUDGE (ROADMAP)

Tài liệu này tổng hợp toàn bộ đánh giá hệ thống, phân tích tính khả thi kỹ thuật và hướng dẫn chi tiết để nâng cấp nền tảng **AI Judge** trong tương lai, đặc biệt là mở rộng sang **Computer Vision (Thị giác máy tính)**, **Audio (Âm thanh)** và **Generative AI**.

---

## 1. ĐÁNH GIÁ HIỆN TRẠNG HỆ THỐNG (GÓC NHÌN NGƯỜI DÙNG)

### 1.1. Ưu điểm nổi bật
- **Mô hình Black-box Output Evaluation:** Thí sinh tự do huấn luyện trên máy cá nhân, Google Colab hoặc Kaggle GPU, sau đó chỉ nộp file `predictions.csv`. Hệ thống không đòi hỏi GPU hay hạ tầng server đắt tiền.
- **Tốc độ phản hồi tức thì (Instant Feedback):** Thời gian chấm điểm chỉ mất từ `0.2 - 1.0 giây`, cập nhật thứ hạng bảng xếp hạng (Leaderboard) ngay lập tức.
- **Chuẩn thi đấu Kaggle:** Cơ chế chia tách tập kiểm thử tự động thành **Public Score (30%)** và **Private Score (70%)** để chống overfit và bảo lưu kết quả công bằng khi kết thúc kỳ thi.
- **Bộ phân tích CSV linh hoạt (Smart Parser):** Tự động nhận diện dấu phân cách (`,`, `;`, `\t`), nhận diện dòng tiêu đề (Header), thông báo lỗi định dạng/lệch dòng bằng tiếng Việt chi tiết.
- **15+ Metrics tích hợp sẵn:** Phục vụ hầu hết các bài toán Tabular Classification (Accuracy, F1-macro/binary/weighted, AUC-ROC, MCC, Log Loss) và Regression (RMSE, MAE, R², RMSLE, MAPE).

### 1.2. Hạn chế hiện tại
- **Chưa hỗ trợ định dạng phi cấu trúc nâng cao:** Chưa tích hợp sẵn các bài toán phát hiện vật thể (Object Detection) hoặc phân đoạn ảnh (Segmentation).
- **Chưa có công cụ phân tích lỗi chi tiết:** Thí sinh chỉ thấy điểm số duy nhất, chưa có trực quan hóa Confusion Matrix hoặc phân bố sai số theo nhóm dữ liệu.
- **Chưa có chế độ Đội thi (Team Contest):** Mỗi người dùng chỉ nộp với tư cách cá nhân.

---

## 2. PHÂN TÍCH TÍNH KHẢ THI MỞ RỘNG BÀI TOÁN

| Dạng bài toán | Định dạng nộp bài | Metrics chính | Độ khả thi | Tài nguyên Server | Mức độ ưu tiên |
| :--- | :---: | :--- | :---: | :---: | :---: |
| **Object Detection** | File `.csv` | `IoU`, `mAP@0.5`, `mAP@0.5:0.95` | 🟢 Rất cao (Dễ) | CPU nhẹ (~1s) | **Ưu tiên 1 (Làm trước)** |
| **Image Segmentation** | File `.csv` (RLE) | `Dice Coefficient`, `IoU (Jaccard)` | 🟢 Rất cao (Dễ) | CPU nhẹ (~1s) | **Ưu tiên 1 (Làm trước)** |
| **Speech-to-Text (STT)** | File `.csv` | `WER`, `CER` | 🟢 Rất cao (Dễ) | CPU cực nhẹ (<0.5s) | **Ưu tiên 2** |
| **Image Super-Res / Denoise** | File `.zip` (Ảnh) | `PSNR`, `SSIM` | 🟡 Khá (Cần ZIP upload) | CPU vừa (3 - 5s) | **Ưu tiên 3** |
| **Audio Quality / Separation**| File `.zip` (WAV) | `SNR`, `PESQ`, `STOI` | 🟡 Khá (Cần ZIP upload) | CPU vừa (5 - 10s) | **Ưu tiên 3** |
| **Generative AI (Diffusion/GANs)**| File `.zip` (Ảnh) | `FID`, `IS`, `CLIP-Score` | 🔴 Khó (Cần Deep Learning) | Rất nặng (Cần GPU/RAM) | Cân nhắc sau |

---

## 3. THIẾT KẾ KỸ THUẬT CHO CÁC BÀI TOÁN KHẢ THI CAO

### 3.1. Object Detection (Phát hiện vật thể)
Không cần nộp ảnh, toàn bộ tọa độ Bounding Box được nén thành chuỗi theo chuẩn Kaggle trong file CSV.

* **Cấu trúc File nộp (`submission.csv`):**
  ```csv
  image_id,PredictionString
  image_001.jpg,0.95 50 100 200 300 0.88 120 150 250 400
  image_002.jpg,0.72 10 20 80 90
  ```
  *(Mỗi box gồm 5 số: `confidence xmin ymin xmax ymax`, ngăn cách bởi khoảng trắng)*

* **Thuật toán cần bổ sung vào `scorer.py`:**
  1. Parse chuỗi `PredictionString` thành danh sách các box `[confidence, x1, y1, x2, y2]`.
  2. Tính chỉ số diện tích giao trên diện tích hợp (IoU):
     $$\text{IoU} = \frac{\text{Area of Overlap}}{\text{Area of Union}}$$
  3. Tính **mAP (Mean Average Precision)** theo ngưỡng IoU (thường là 0.50).

---

### 3.2. Image Segmentation (Phân đoạn ảnh ngữ nghĩa)
Sử dụng chuẩn mã hóa chuỗi chạy dài **RLE (Run-Length Encoding)** để biểu diễn mask nhị phân dưới dạng chuỗi số nguyên.

* **Cấu trúc File nộp (`submission.csv`):**
  ```csv
  image_id,EncodedPixels
  patient_001.png,1 3 10 5 35 10
  patient_002.png,100 50 250 80
  ```
  *(Ý nghĩa cặp số: `vị_trí_bắt_đầu độ_dài_điểm_ảnh_trắng`)*

* **Thuật toán cần bổ sung vào `scorer.py`:**
  1. Hàm giải mã RLE (`rle_decode`) chuyển chuỗi thành mảng boolean 1D.
  2. Tính hệ số tương đồng **Dice Coefficient** hoặc **IoU (Jaccard)**:
     $$\text{Dice} = \frac{2 \times |P \cap G|}{|P| + |G|}$$
  3. Hoàn toàn xử lý bằng toán mảng phẳng (không cần reshape thành ảnh 2D), chạy cực nhanh.

---

### 3.3. Speech-to-Text / NLP Tự do
* **Cấu trúc File nộp (`submission.csv`):**
  ```csv
  audio_id,transcript
  audio_001.wav,xin chao viet nam
  audio_002.wav,he thong cham diem ai judge
  ```
* **Thuật toán cần bổ sung vào `scorer.py`:**
  - **WER (Word Error Rate):** Khoảng cách Levenshtein giữa chuỗi các từ.
    $$\text{WER} = \frac{S + D + I}{N}$$
    *(Substitutions, Deletions, Insertions trên tổng số từ $N$)*
  - **CER (Character Error Rate):** Khoảng cách Levenshtein ở cấp độ ký tự.

---

## 4. LỘ TRÌNH TRIỂN KHAI ĐỀ XUẤT (ACTION PLAN)

### 🔹 Giai đoạn 1: Triển khai Object Detection & Segmentation (1 - 2 ngày)
1. Thêm các hàm toán học thuần túy vào `backend/scorer.py`:
   - `iou_score()`, `map50_score()`
   - `rle_dice_score()`, `rle_iou_score()`
2. Đăng ký các metric này vào từ điển `METRICS` trong `scorer.py`:
   - `"map50"`, `"map_0.5"`, `"dice"`, `"rle_iou"`
3. Cập nhật giao diện Admin (`AdminProblemsPage.jsx`) để cho phép chọn 2 loại metric này trong danh sách Dropdown.
4. Tạo bộ bài tập mẫu (demo dataset) cho sinh viên/thí sinh thực hành.

### 🔹 Giai đoạn 2: Hỗ trợ nộp file ZIP cho Phục hồi ảnh & Âm thanh
1. Cập nhật endpoint `/api/submissions/upload`: Cho phép nhận cả file `.csv` và `.zip`.
2. Viết module giải nén an toàn (kiểm tra dung lượng max 50MB, quét đường dẫn tránh zip-slip).
3. Tích hợp `scikit-image` tính `PSNR` / `SSIM` cho bài toán Super-Resolution.
4. Tích hợp `python-Levenshtein` tính `WER` / `CER` cho bài toán Speech/Text.

### 🔹 Giai đoạn 3: Tính năng cộng đồng & Phân tích chuyên sâu
1. **Confusion Matrix Preview:** Cho phép thí sinh xem ma trận nhầm lẫn của tập Public để biết mô hình đang yếu ở lớp nào.
2. **Team / Group Contest:** Cho phép tạo đội thi từ 2 - 4 thành viên cùng nộp bài dưới một tên nhóm.
3. **Leaderboard Timeline:** Biểu đồ đường thể hiện lịch sử leo rank của các thí sinh theo thời gian thực.
