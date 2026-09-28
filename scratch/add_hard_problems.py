"""
AI Judge — Script THÊM 5 BÀI KHÓ (Phương án A: chạy 1 lần, KHÔNG đụng seed.py)
================================================================================
Mục đích:
  - seed_database() chỉ chạy khi DB rỗng, nên KHÔNG thể thêm bài vào DB đã có dữ liệu (production).
  - Script này chạy độc lập, sinh dataset (cố định seed) + chèn 5 bài toán KHÓ mới vào DB
    hiện tại (dù local SQLite hay production PostgreSQL qua biến môi trường DATABASE_URL).

Cách chạy:
  1) Thêm vào DB LOCAL (SQLite dev):
        cd backend
        python ../scratch/add_hard_problems.py

  2) Thêm vào DB PRODUCTION (Neon / Render):
        # Windows PowerShell:
        $env:DATABASE_URL = "postgresql://user:pass@host/db"
        cd backend
        python ../scratch/add_hard_problems.py

     Hoặc chạy trực tiếp trên Render Shell (DATABASE_URL đã có sẵn):
        cd backend && python ../scratch/add_hard_problems.py

Đặc điểm an toàn:
  - Idempotent: nếu bài (theo `code`) đã tồn tại thì BỎ QUA, không tạo trùng.
  - Dataset sinh bằng random.Random(seed) cố định => commit .csv vào repo để Render có sẵn file.
  - Tự động gắn 5 bài mới vào Contest đầu tiên (nếu có) mà không tạo trùng liên kết.

5 bài KHÓ được thêm (khó hơn AI-001..AI-011):
  - AI-012: Phân loại chất lượng rượu (ordinal)      -> metric quadratic_weighted_kappa
  - AI-013: Hồi quy nhiễu đa biến (giá bất động sản)  -> metric r2
  - AI-014: Phân loại đa lớp bằng xác suất (tín hiệu) -> metric log_loss
  - AI-015: Phát hiện gian lận (mất cân bằng nặng)    -> metric auc_roc
  - AI-016: Dự báo doanh số chuỗi thời gian           -> metric smape
"""
import os
import sys
import csv
import io
import math
import random
from pathlib import Path
from datetime import datetime

# ── Cho phép import các module trong thư mục backend/ ─────────────────────────
BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import SessionLocal, DATASET_DIR  # noqa: E402
from models import Problem, Contest, ContestProblem  # noqa: E402
from seed import _split_and_save_dataset  # noqa: E402


# ==============================================================================
# 1. HÀM SINH DATASET TỔNG HỢP (cố định seed => tái lập 100%)
# ==============================================================================
def _to_csv(header, rows) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return buf.getvalue()


def gen_wine_quality(n=1000, seed=101) -> str:
    """AI-012: Chất lượng rượu (ordinal 3..8). Nhiễu cao, ranh giới lớp mờ."""
    rng = random.Random(seed)
    header = [
        "fixed_acidity", "volatile_acidity", "citric_acid", "residual_sugar",
        "chlorides", "free_sulfur_dioxide", "total_sulfur_dioxide", "density",
        "pH", "sulphates", "alcohol", "quality",
    ]
    rows = []
    for _ in range(n):
        alcohol = round(rng.uniform(8.0, 14.5), 2)
        volatile = round(rng.uniform(0.1, 1.2), 3)
        sulphates = round(rng.uniform(0.3, 1.5), 3)
        citric = round(rng.uniform(0.0, 1.0), 3)
        resid = round(rng.uniform(0.9, 15.5), 2)
        chlor = round(rng.uniform(0.01, 0.2), 4)
        fsd = round(rng.uniform(1, 70), 1)
        tsd = round(fsd + rng.uniform(5, 150), 1)
        density = round(rng.uniform(0.990, 1.004), 5)
        ph = round(rng.uniform(2.8, 3.9), 2)
        fixed = round(rng.uniform(4.5, 15.5), 2)
        # Điểm ẩn quyết định chất lượng + nhiễu mạnh
        base = (alcohol - 8) * 0.55 + sulphates * 1.3 + citric * 0.8 \
            - volatile * 2.1 - chlor * 3.0 + rng.gauss(0, 0.9)
        q = int(round(5 + base * 0.4))
        q = max(3, min(8, q))
        rows.append([fixed, volatile, citric, resid, chlor, fsd, tsd,
                     density, ph, sulphates, alcohol, q])
    return _to_csv(header, rows)


def gen_house_regression(n=1200, seed=202) -> str:
    """AI-013: Hồi quy giá nhà đa biến, nhiễu lớn + tương tác phi tuyến."""
    rng = random.Random(seed)
    header = [
        "area_m2", "n_rooms", "n_bathrooms", "age_years", "dist_center_km",
        "crime_index", "school_rating", "has_garage", "floor_level", "price",
    ]
    rows = []
    for _ in range(n):
        area = round(rng.uniform(30, 320), 1)
        rooms = rng.randint(1, 7)
        baths = rng.randint(1, 4)
        age = rng.randint(0, 90)
        dist = round(rng.uniform(0.3, 35.0), 2)
        crime = round(rng.uniform(0, 100), 1)
        school = round(rng.uniform(1, 10), 1)
        garage = rng.randint(0, 1)
        floor = rng.randint(0, 30)
        price = (
            area * 3200
            + rooms * 18000
            + baths * 12000
            + school * 9000
            + garage * 15000
            - age * 900
            - dist * 4200
            - crime * 700
            + (area * school) * 20          # tương tác phi tuyến
            + rng.gauss(0, 45000)           # nhiễu lớn
        )
        price = round(max(20000, price), 0)
        rows.append([area, rooms, baths, age, dist, crime, school, garage, floor, price])
    return _to_csv(header, rows)


def gen_signal_multiclass(n=1100, seed=303) -> str:
    """AI-014: Phân loại đa lớp (4 lớp tín hiệu) — nộp XÁC SUẤT lớp dương, chấm log_loss.
    Để tương thích scorer log_loss (nhị phân hoá), nhãn dạng 0/1 khó (mất cân bằng nhẹ)."""
    rng = random.Random(seed)
    header = ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "label"]
    rows = []
    for _ in range(n):
        feats = [round(rng.gauss(0, 1), 4) for _ in range(8)]
        z = (0.9 * feats[0] - 1.1 * feats[1] + 0.7 * feats[2]
             - 0.5 * feats[4] + 0.6 * feats[6] + rng.gauss(0, 1.3))
        prob = 1.0 / (1.0 + math.exp(-z))
        label = 1 if rng.random() < prob else 0
        rows.append(feats + [label])
    return _to_csv(header, rows)


def gen_fraud_imbalanced(n=2000, seed=404) -> str:
    """AI-015: Phát hiện gian lận — mất cân bằng nặng (~4% dương). Chấm auc_roc."""
    rng = random.Random(seed)
    header = [
        "amount", "hour", "n_tx_1h", "avg_amount_30d", "device_risk",
        "country_risk", "acct_age_days", "is_fraud",
    ]
    rows = []
    for _ in range(n):
        amount = round(rng.uniform(1, 5000), 2)
        hour = rng.randint(0, 23)
        n_tx = rng.randint(0, 40)
        avg30 = round(rng.uniform(5, 800), 2)
        dev_risk = round(rng.uniform(0, 1), 3)
        ctry_risk = round(rng.uniform(0, 1), 3)
        acct_age = rng.randint(1, 3000)
        z = (
            (amount / 5000) * 1.4
            + dev_risk * 2.2
            + ctry_risk * 1.8
            + (n_tx / 40) * 1.1
            - (acct_age / 3000) * 1.6
            + (1.0 if hour < 5 else 0.0) * 0.8
            + rng.gauss(0, 1.0)
            - 3.4                       # dịch ngưỡng để hiếm dương
        )
        prob = 1.0 / (1.0 + math.exp(-z))
        is_fraud = 1 if rng.random() < prob else 0
        rows.append([amount, hour, n_tx, avg30, dev_risk, ctry_risk, acct_age, is_fraud])
    return _to_csv(header, rows)


def gen_sales_forecast(n=1000, seed=505) -> str:
    """AI-016: Dự báo doanh số theo ngày — mùa vụ + xu hướng + nhiễu. Chấm smape."""
    rng = random.Random(seed)
    header = ["day_index", "day_of_week", "month", "promo", "holiday",
              "temperature", "prev_sales", "sales"]
    rows = []
    prev = 500.0
    for i in range(n):
        dow = i % 7
        month = (i // 30) % 12 + 1
        promo = 1 if rng.random() < 0.25 else 0
        holiday = 1 if rng.random() < 0.08 else 0
        temp = round(20 + 10 * math.sin(i / 30.0) + rng.gauss(0, 3), 1)
        trend = i * 0.35
        seasonal = 120 * math.sin(i / 45.0) + 60 * (1 if dow in (5, 6) else 0)
        sales = (
            420 + trend + seasonal
            + promo * 180 + holiday * 90
            + (temp - 20) * 4
            + rng.gauss(0, 55)
        )
        sales = round(max(10, sales), 1)
        rows.append([i, dow, month, promo, holiday, temp, round(prev, 1), sales])
        prev = sales
    return _to_csv(header, rows)


# ==============================================================================
# 2. ĐỊNH NGHĨA 5 BÀI TOÁN MỚI
# ==============================================================================
PROBLEMS = [
    {
        "code": "AI-012",
        "name": "Đánh giá chất lượng rượu vang (Ordinal Classification — Quadratic Weighted Kappa)",
        "problem_type": "classification",
        "metric": "quadratic_weighted_kappa",
        "ac_threshold": 0.55,
        "target_col": "quality",
        "gen": gen_wine_quality,
        "description": """### Mô tả bài toán
Dựa trên **11 chỉ số hoá – lý** của mẫu rượu vang (độ cồn `alcohol`, độ chua bay hơi `volatile_acidity`, sulphates, citric acid, pH, density...), hãy dự đoán **điểm chất lượng** của rượu theo thang **thứ bậc (ordinal)** từ `3` đến `8`.

Đây là bài **phân loại có thứ bậc**: đoán `7` khi đáp án `8` được chấp nhận tốt hơn nhiều so với đoán `3`. Do đó hệ thống dùng metric phạt sai lệch xa.

### Bộ dữ liệu
- **train.csv**: ~750 mẫu rượu có nhãn `quality`.
- **X_test.csv**: ~250 mẫu kiểm thử (không có `quality`).

### Định dạng nộp bài (predictions.csv)
```csv
quality
6
5
7
...
```

### Đánh giá
Metric: **Quadratic Weighted Kappa (QWK)** — thang `[-1, 1]`, càng cao càng tốt (phạt bình phương theo khoảng cách nhãn). 🟢 **Cao (≥ 0.55)**, 🟡 **Vừa (0.30 – 0.549)**, 🔴 **Thấp (< 0.30)**.""",
    },
    {
        "code": "AI-013",
        "name": "Dự đoán giá bất động sản (Robust Regression — R² Score)",
        "problem_type": "regression",
        "metric": "r2",
        "ac_threshold": 0.75,
        "target_col": "price",
        "gen": gen_house_regression,
        "description": """### Mô tả bài toán
Dự đoán **giá bán** (`price`, đơn vị tiền) của bất động sản từ 9 đặc trưng: diện tích `area_m2`, số phòng, số phòng tắm, tuổi nhà, khoảng cách tới trung tâm, chỉ số tội phạm khu vực, xếp hạng trường học, có gara hay không, tầng.

Dữ liệu có **nhiễu lớn** và **tương tác phi tuyến** (ví dụ diện tích × xếp hạng trường), đòi hỏi mô hình mạnh (Gradient Boosting, Random Forest, hồi quy đa thức...).

### Bộ dữ liệu
- **train.csv**: ~900 mẫu có nhãn `price`.
- **X_test.csv**: ~300 mẫu kiểm thử.

### Định dạng nộp bài (predictions.csv)
```csv
price
352000
128500
...
```

### Đánh giá
Metric: **R² Score (Hệ số xác định)** — càng gần `1.0` càng tốt. 🟢 **Cao (≥ 0.75)**, 🟡 **Vừa (0.50 – 0.749)**, 🔴 **Thấp (< 0.50)**.""",
    },
    {
        "code": "AI-014",
        "name": "Phân loại tín hiệu bằng xác suất (Probabilistic Classification — Log Loss)",
        "problem_type": "classification",
        "metric": "log_loss",
        "ac_threshold": 0.45,
        "target_col": "label",
        "gen": gen_signal_multiclass,
        "description": """### Mô tả bài toán
Cho **8 đặc trưng số** (`f1`..`f8`) đã chuẩn hoá của một tín hiệu, hãy dự đoán **xác suất** mẫu thuộc lớp dương (`label = 1`). Bài toán yêu cầu **hiệu chỉnh xác suất tốt** (calibration), không chỉ đoán nhãn cứng.

### Bộ dữ liệu
- **train.csv**: ~825 mẫu có nhãn `label` (0/1).
- **X_test.csv**: ~275 mẫu kiểm thử.

### Định dạng nộp bài (predictions.csv)
Nộp **xác suất** thuộc lớp `1` (số thực trong khoảng `[0, 1]`), một cột `label`:
```csv
label
0.82
0.13
0.57
...
```

### Đánh giá
Metric: **Log Loss (Binary Cross-Entropy)** — **càng THẤP càng tốt**. 🟢 **Tốt (≤ 0.45)**, 🟡 **Vừa (0.45 – 0.60)**, 🔴 **Kém (> 0.60)**.""",
    },
    {
        "code": "AI-015",
        "name": "Phát hiện giao dịch gian lận (Imbalanced Detection — AUC-ROC)",
        "problem_type": "classification",
        "metric": "auc_roc",
        "ac_threshold": 0.85,
        "target_col": "is_fraud",
        "gen": gen_fraud_imbalanced,
        "description": """### Mô tả bài toán
Phát hiện **giao dịch gian lận** (`is_fraud = 1`) trong dữ liệu **mất cân bằng nặng** (chỉ khoảng ~4% là gian lận). Đặc trưng gồm số tiền, giờ giao dịch, số giao dịch trong 1 giờ, mức chi tiêu trung bình 30 ngày, rủi ro thiết bị, rủi ro quốc gia, tuổi tài khoản.

Vì lớp dương rất hiếm, cần dùng kỹ thuật xử lý mất cân bằng (class weight, SMOTE, threshold tuning...) và nộp **điểm rủi ro / xác suất** để xếp hạng.

### Bộ dữ liệu
- **train.csv**: ~1500 mẫu có nhãn `is_fraud`.
- **X_test.csv**: ~500 mẫu kiểm thử.

### Định dạng nộp bài (predictions.csv)
Nộp **điểm rủi ro** hoặc **xác suất gian lận** (số thực), một cột `is_fraud`:
```csv
is_fraud
0.03
0.91
0.12
...
```

### Đánh giá
Metric: **AUC-ROC** — càng gần `1.0` càng tốt. 🟢 **Cao (≥ 0.85)**, 🟡 **Vừa (0.70 – 0.849)**, 🔴 **Thấp (< 0.70)**.""",
    },
    {
        "code": "AI-016",
        "name": "Dự báo doanh số chuỗi thời gian (Time-Series Forecasting — sMAPE)",
        "problem_type": "regression",
        "metric": "smape",
        "ac_threshold": 15.0,
        "target_col": "sales",
        "gen": gen_sales_forecast,
        "description": """### Mô tả bài toán
Dự báo **doanh số bán hàng theo ngày** (`sales`) dựa trên chỉ số ngày, thứ trong tuần, tháng, có khuyến mãi không, có ngày lễ không, nhiệt độ và doanh số ngày trước. Dữ liệu mang tính **mùa vụ (seasonality)** và **xu hướng (trend)** rõ rệt.

### Bộ dữ liệu
- **train.csv**: ~750 ngày có nhãn `sales`.
- **X_test.csv**: ~250 ngày kiểm thử.

### Định dạng nộp bài (predictions.csv)
```csv
sales
612.5
588.0
...
```

### Đánh giá
Metric: **sMAPE (Symmetric Mean Absolute Percentage Error, %)** — **càng THẤP càng tốt**. 🟢 **Tốt (≤ 15.0%)**, 🟡 **Vừa (15.0% – 30.0%)**, 🔴 **Kém (> 30.0%)**.""",
    },
]


# ==============================================================================
# 3. THỰC THI
# ==============================================================================
def main():
    db = SessionLocal()
    added = []
    skipped = []
    try:
        for spec in PROBLEMS:
            code = spec["code"]
            existing = db.query(Problem).filter(Problem.code == code).first()
            if existing:
                skipped.append(code)
                print(f"[=] Bo qua {code}: da ton tai trong DB.")
                continue

            # 1) Sinh dataset (cố định seed) và ghi ra DATASET_DIR/CODE/
            print(f"[>] Dang sinh dataset cho {code} ...")
            raw_csv = spec["gen"]()
            _split_and_save_dataset(
                DATASET_DIR / code,
                raw_csv,
                target_col=spec["target_col"],
                train_ratio=0.75,
            )

            # 2) Chèn bản ghi Problem
            prob = Problem(
                code=code,
                name=spec["name"],
                description=spec["description"],
                problem_type=spec["problem_type"],
                metric=spec["metric"],
                ac_threshold=spec["ac_threshold"],
                max_submissions_per_day=10,
                public_ratio=0.30,
                train_file=f"{code}/train.csv",
                test_file=f"{code}/X_test.csv",
                answer_file=f"{code}/y_answer.csv",
                is_active=True,
                is_public=True,
            )
            db.add(prob)
            db.commit()
            db.refresh(prob)
            added.append(prob)
            print(f"[+] Da them {code}: {spec['name']}")

        # 3) Gắn các bài mới vào Contest đầu tiên (nếu có), tránh trùng liên kết
        if added:
            contest = db.query(Contest).order_by(Contest.id.asc()).first()
            if contest:
                max_order = (
                    db.query(ContestProblem)
                    .filter(ContestProblem.contest_id == contest.id)
                    .count()
                )
                for prob in added:
                    link = (
                        db.query(ContestProblem)
                        .filter(
                            ContestProblem.contest_id == contest.id,
                            ContestProblem.problem_id == prob.id,
                        )
                        .first()
                    )
                    if not link:
                        max_order += 1
                        db.add(ContestProblem(
                            contest_id=contest.id,
                            problem_id=prob.id,
                            order=max_order,
                        ))
                db.commit()
                print(f"[+] Da gan {len(added)} bai moi vao contest '{contest.name}'.")
            else:
                print("[!] Khong tim thay contest nao — bo qua buoc gan contest.")

        print("\n================ KET QUA ================")
        print(f"  Da them moi : {len(added)} bai {[p.code for p in added]}")
        print(f"  Da bo qua   : {len(skipped)} bai {skipped}")
        print(f"  DATASET_DIR : {DATASET_DIR}")
        print("=========================================")
    except Exception as e:
        db.rollback()
        print(f"[X] Loi khi them bai: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
