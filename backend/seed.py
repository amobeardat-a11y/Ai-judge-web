"""
AI Judge — Database Seeder & Complete Dataset Builder
Tự động tải/khởi tạo các bộ dataset chuẩn (Titanic, Iris, Penguins, Diabetes, Boston Housing, NLP)
và tách riêng rẽ thành:
  - train.csv: Chứa đầy đủ các đặc trưng (features) và cột mục tiêu (target/label).
  - X_test.csv: Chỉ chứa các đặc trưng đầu vào (KHÔNG CÓ nhãn, dùng để thí sinh dự đoán).
  - y_answer.csv: Chứa đáp án chuẩn ẩn (ground truth) dùng cho hệ thống chấm điểm.
  - sample_submission.csv: File nộp bài mẫu để người dùng tham khảo cấu trúc.
"""
import os
import csv
import io
import random
import bcrypt
import urllib.request
from pathlib import Path
from datetime import datetime, timedelta
from models import Base, User, Problem, Submission, Contest, ContestProblem, Blog


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _download_csv(url: str, fallback_data: str) -> str:
    """Tải CSV từ URL hoặc dùng fallback nếu không có mạng."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=8) as response:
            return response.read().decode("utf-8", errors="replace")
    except Exception as e:
        print(f"[!] Khong the tai tu {url} ({e}), su dung fallback dataset.")
        return fallback_data


def _split_and_save_dataset(
    prob_dir: Path,
    raw_csv: str,
    target_col: str,
    train_ratio: float = 0.75,
    seed: int = 42
):
    """
    Tách dataset thành train.csv (có nhãn) và X_test.csv (không có nhãn), y_answer.csv (đáp án ẩn).
    """
    prob_dir.mkdir(parents=True, exist_ok=True)
    reader = list(csv.reader(io.StringIO(raw_csv.strip())))
    if not reader:
        return

    header = [h.strip() for h in reader[0]]
    rows = [r for r in reader[1:] if len(r) == len(header) and any(x.strip() for x in r)]

    if target_col not in header:
        # Fallback to last column
        target_idx = len(header) - 1
        target_col = header[target_idx]
    else:
        target_idx = header.index(target_col)

    feature_indices = [i for i in range(len(header)) if i != target_idx]
    feature_header = [header[i] for i in feature_indices]

    # Shuffle deterministically
    rng = random.Random(seed)
    rng.shuffle(rows)

    n_train = max(1, int(len(rows) * train_ratio))
    train_rows = rows[:n_train]
    test_rows = rows[n_train:]

    # 1. Write train.csv (full columns)
    with open(prob_dir / "train.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(train_rows)

    # 2. Write X_test.csv (feature columns only)
    with open(prob_dir / "X_test.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(feature_header)
        for r in test_rows:
            writer.writerow([r[i] for i in feature_indices])

    # 3. Write y_answer.csv (target column only)
    with open(prob_dir / "y_answer.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([target_col])
        for r in test_rows:
            writer.writerow([r[target_idx]])

    # 4. Write sample_submission.csv (template for participants)
    with open(prob_dir / "sample_submission.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([target_col])
        for r in test_rows:
            # Baseline dummy value
            writer.writerow([train_rows[0][target_idx]])


# ==============================================================================
# Fallback Datasets (phòng khi không có kết nối internet)
# ==============================================================================
FALLBACK_TITANIC = """PassengerId,Survived,Pclass,Sex,Age,SibSp,Parch,Fare,Embarked
1,0,3,male,22,1,0,7.25,S
2,1,1,female,38,1,0,71.28,C
3,1,3,female,26,0,0,7.925,S
4,1,1,female,35,1,0,53.1,S
5,0,3,male,35,0,0,8.05,S
6,0,3,male,28,0,0,8.458,Q
7,0,1,male,54,0,0,51.862,S
8,0,3,male,2,3,1,21.075,S
9,1,3,female,27,0,2,11.133,S
10,1,2,female,14,1,0,30.07,C
11,1,3,female,4,1,1,16.7,S
12,1,1,female,58,0,0,26.55,S
13,0,3,male,20,0,0,8.05,S
14,0,3,male,39,1,5,31.275,S
15,0,3,female,14,0,0,7.854,S
16,1,2,female,55,0,0,16.0,S
17,0,3,male,2,4,1,29.125,Q
18,1,2,male,29,0,0,13.0,S
19,0,3,female,31,1,0,18.0,S
20,1,3,female,22,0,0,7.225,C
"""

FALLBACK_IRIS = """sepal_length,sepal_width,petal_length,petal_width,species
5.1,3.5,1.4,0.2,setosa
4.9,3.0,1.4,0.2,setosa
4.7,3.2,1.3,0.2,setosa
4.6,3.1,1.5,0.2,setosa
5.0,3.6,1.4,0.2,setosa
7.0,3.2,4.7,1.4,versicolor
6.4,3.2,4.5,1.5,versicolor
6.9,3.1,4.9,1.5,versicolor
5.5,2.3,4.0,1.3,versicolor
6.5,2.8,4.6,1.5,versicolor
6.3,3.3,6.0,2.5,virginica
5.8,2.7,5.1,1.9,virginica
7.1,3.0,5.9,2.1,virginica
6.3,2.9,5.6,1.8,virginica
6.5,3.0,5.8,2.2,virginica
"""

FALLBACK_DIABETES = """Pregnancies,Glucose,BloodPressure,SkinThickness,Insulin,BMI,DiabetesPedigreeFunction,Age,Outcome
6,148,72,35,0,33.6,0.627,50,1
1,85,66,29,0,26.6,0.351,31,0
8,183,64,0,0,23.3,0.672,32,1
1,89,66,23,94,28.1,0.167,21,0
0,137,40,35,168,43.1,2.288,33,1
5,116,74,0,0,25.6,0.201,30,0
3,78,50,32,88,31.0,0.248,26,1
10,115,0,0,0,35.3,0.134,29,0
2,197,70,45,543,30.5,0.158,53,1
8,125,96,0,0,0.0,0.232,54,1
4,110,92,0,0,37.6,0.191,30,0
10,168,74,0,0,38.0,0.537,34,1
"""


def seed_database(db, dataset_dir: Path, upload_dir: Path):
    """Seed data if database is empty."""
    # Đảm bảo có blog mẫu nếu bảng Blog còn trống
    if db.query(Blog).count() == 0:
        admin_user = db.query(User).filter(User.username == "admin").first()
        contest_obj = db.query(Contest).first()
        if admin_user:
            blog1 = Blog(
                title="Khởi động Hệ thống Chấm thi Học máy Tự động AI Judge",
                body="""AI Judge là nền tảng chấm thi học máy tự động trực tuyến theo tiêu chuẩn Kaggle.
Thí sinh tự huấn luyện mô hình Machine Learning (Logistic Regression, Random Forest, Decision Tree, Neural Networks...) trên máy tính cá nhân hoặc Google Colab, sau đó nộp file predictions.csv để hệ thống chấm điểm tức thì.
Điểm số Public Leaderboard (30% test set) được cập nhật ngay lập tức sau mỗi lần nộp. Điểm Private Leaderboard (70% test set) sẽ được công bố sau khi kỳ thi kết thúc.""",
                author_id=admin_user.id,
                contest_id=contest_obj.id if contest_obj else None,
                is_sticky=True,
                is_published=True
            )
            blog2 = Blog(
                title="Quy định định dạng file nộp bài (predictions.csv)",
                body="""Để kết quả nộp bài được ghi nhận chính xác và tránh lỗi hệ thống, thí sinh cần lưu ý:
1. File nộp phải ở định dạng CSV (UTF-8) hoặc dán trực tiếp nội dung CSV vào khung nộp bài.
2. Khớp đúng tên cột kết quả (ví dụ: Survived cho Titanic, Species cho Iris, Outcome cho Tiểu đường...).
3. Số dòng dự đoán phải khớp chính xác số dòng của file test (không tính dòng tiêu đề).
4. Mỗi thí sinh có giới hạn số lần nộp mỗi ngày để rèn luyện tư duy tránh Overfitting trên Public test.""",
                author_id=admin_user.id,
                contest_id=None,
                is_sticky=False,
                is_published=True
            )
            db.add_all([blog1, blog2])
            db.commit()
            print("[+] Da tao cac blog mac dinh cho AI Judge!")

    if db.query(Problem).count() > 0:
        # DB đã có bài gốc: chỉ bổ sung 5 bài khó nếu còn thiếu (idempotent).
        try:
            from hard_problems import ensure_hard_problems
            added = ensure_hard_problems(db, dataset_dir)
            if added:
                print(f"[+] Da bo sung {len(added)} bai kho: {added}")
        except Exception as e:
            db.rollback()
            print(f"[!] Khong the bo sung bai kho: {e}")

        # Bổ sung các bài thi IOAI 2024 nếu có repo trong scratch/ (idempotent)
        try:
            from ioai_problems import ensure_ioai_problems
            added_ioai = ensure_ioai_problems(db, dataset_dir)
            if added_ioai:
                print(f"[+] Da bo sung {len(added_ioai)} bai IOAI 2024: {added_ioai}")
        except Exception as e:
            db.rollback()
            print(f"[!] Khong the bo sung bai IOAI 2024: {e}")

        # Bổ sung các bài thi Olympic AI Việt Nam (OLP'AI 2026, OLP'AI 2025, VOAI 2025)
        try:
            from vn_olympiad_problems import ensure_vn_olympiad_problems
            added_vn = ensure_vn_olympiad_problems(db, dataset_dir)
            if added_vn:
                print(f"[+] Da bo sung {len(added_vn)} bai Olympic AI Viet Nam: {added_vn}")
        except Exception as e:
            db.rollback()
            print(f"[!] Khong the bo sung bai Olympic AI Viet Nam: {e}")
        return

    print("[+] Dang khoi tao du lieu mau va tai dataset cho AI Judge...")

    # 1. Tạo User Admin duy nhất
    init_pwd = os.getenv("ADMIN_INIT_PASSWORD", "admin123456")
    admin = User(
        username="admin",
        email="admin@aijudge.vn",
        password_hash=hash_password(init_pwd),
        is_admin=True,
        is_active=True
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    # 2. Xây dựng và chia tập dữ liệu chuẩn cho từng bài tập
    
    # ── AI-001: Logistic Regression — Titanic Survival Prediction
    print("  [>] Dang chuan bi dataset AI-001 (Titanic - Logistic Regression)...")
    titanic_raw = _download_csv(
        "https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv",
        FALLBACK_TITANIC
    )
    _split_and_save_dataset(dataset_dir / "AI-001", titanic_raw, target_col="Survived", train_ratio=0.75)

    prob1 = Problem(
        code="AI-001",
        name="Dự đoán sống sót Titanic (Logistic Regression / Binary Classifier)",
        description="""### Mô tả bài toán
Dựa trên thông tin nhân khẩu học và vé tàu của hành khách trên chuyến tàu Titanic (hạng vé `Pclass`, giới tính `Sex`, tuổi `Age`, giá vé `Fare`, số người thân đi cùng `SibSp`/`Parch`, cảng lên tàu `Embarked`), hãy xây dựng mô hình **Logistic Regression** hoặc mô hình phân loại để dự đoán hành khách đó có sống sót hay không (`1`: Sống sót, `0`: Không qua khỏi).

### Bộ dữ liệu
- **train.csv**: Chứa 668 dòng dữ liệu hành khách có kèm nhãn `Survived`.
- **X_test.csv**: Chứa 223 dòng dữ liệu hành khách kiểm thử (KHÔNG có cột `Survived`).

### Định dạng nộp bài (predictions.csv)
File nộp là file CSV (có 223 dòng dự đoán tương ứng với thứ tự của `X_test.csv`):
```csv
Survived
1
0
0
1
...
```

### Đánh giá
Metric tính điểm là **Accuracy (Độ chính xác %)**. Thang điểm: 🟢 **Cao (≥ 80.0%)**, 🟡 **Vừa (50.0% - 79.9%)**, 🔴 **Thấp (< 50.0%)**.""",
        problem_type="classification",
        metric="accuracy",
        ac_threshold=0.80,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-001/train.csv",
        test_file="AI-001/X_test.csv",
        answer_file="AI-001/y_answer.csv",
        is_active=True
    )

    # ── AI-002: K-Nearest Neighbors (KNN) — Iris Flower Multi-class
    print("  [>] Dang chuan bi dataset AI-002 (Iris Flower - KNN)...")
    iris_raw = _download_csv(
        "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv",
        FALLBACK_IRIS
    )
    _split_and_save_dataset(dataset_dir / "AI-002", iris_raw, target_col="species", train_ratio=0.75)

    prob2 = Problem(
        code="AI-002",
        name="Phân loại hoa Iris (K-Nearest Neighbors - KNN)",
        description="""### Mô tả bài toán
Bài toán kinh điển trong Machine Learning: Dựa vào 4 đặc trưng hình thái học của hoa gồm chiều dài/rộng đài hoa (`sepal_length`, `sepal_width`) và chiều dài/rộng cánh hoa (`petal_length`, `petal_width`), hãy áp dụng thuật toán **K-Nearest Neighbors (KNN)** để phân loại chính xác loài hoa vào 1 trong 3 loài:
- `setosa`
- `versicolor`
- `virginica`

### Bộ dữ liệu
- **train.csv**: 112 mẫu hoa có nhãn `species`.
- **X_test.csv**: 38 mẫu hoa kiểm tra (4 đặc trưng số).

### Định dạng nộp bài (predictions.csv)
File nộp gồm 38 dòng nhãn loài hoa dự đoán:
```csv
species
setosa
versicolor
virginica
...
```

### Đánh giá
Metric tính điểm là **Macro F1-Score (%)**. Thang điểm: 🟢 **Cao (≥ 80.0%)**, 🟡 **Vừa (50.0% - 79.9%)**, 🔴 **Thấp (< 50.0%)**.""",
        problem_type="classification",
        metric="f1_macro",
        ac_threshold=0.80,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-002/train.csv",
        test_file="AI-002/X_test.csv",
        answer_file="AI-002/y_answer.csv",
        is_active=True
    )

    # ── AI-003: Decision Tree — Palmer Penguins Species Classification
    print("  [>] Dang chuan bi dataset AI-003 (Palmer Penguins - Decision Tree)...")
    penguins_raw = _download_csv(
        "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/penguins.csv",
        ""
    )
    _split_and_save_dataset(dataset_dir / "AI-003", penguins_raw, target_col="species", train_ratio=0.75)

    prob3 = Problem(
        code="AI-003",
        name="Phân loại loài chim cánh cụt (Decision Tree Classifier)",
        description="""### Mô tả bài toán
Dựa trên các chỉ số sinh trắc học của chim cánh cụt ở quần đảo Palmer (`bill_length_mm`, `bill_depth_mm`, `flipper_length_mm`, `body_mass_g`, `island`, `sex`), xây dựng mô hình **Cây quyết định (Decision Tree)** để phân loại loài chim thành một trong 3 loài: `Adelie`, `Chinstrap`, hoặc `Gentoo`.

### Bộ dữ liệu
- **train.csv**: 258 mẫu chim cánh cụt kèm nhãn `species`.
- **X_test.csv**: 86 mẫu kiểm thử cần phân loại.

### Định dạng nộp bài (predictions.csv)
```csv
species
Adelie
Gentoo
Chinstrap
...
```

### Đánh giá
Metric: **Macro F1-Score (%)**. Thang điểm: 🟢 **Cao (≥ 80.0%)**, 🟡 **Vừa (50.0% - 79.9%)**, 🔴 **Thấp (< 50.0%)**.""",
        problem_type="classification",
        metric="f1_macro",
        ac_threshold=0.80,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-003/train.csv",
        test_file="AI-003/X_test.csv",
        answer_file="AI-003/y_answer.csv",
        is_active=True
    )

    # ── AI-004: Random Forest & Ensemble — Pima Indians Diabetes Prediction
    print("  [>] Dang chuan bi dataset AI-004 (Diabetes - Random Forest)...")
    diabetes_raw = _download_csv(
        "https://raw.githubusercontent.com/plotly/datasets/master/diabetes.csv",
        FALLBACK_DIABETES
    )
    _split_and_save_dataset(dataset_dir / "AI-004", diabetes_raw, target_col="Outcome", train_ratio=0.75)

    prob4 = Problem(
        code="AI-004",
        name="Dự đoán nguy cơ bệnh tiểu đường (Random Forest / Ensemble Learning)",
        description="""### Mô tả bài toán
Dự đoán bệnh nhân nữ người Pima có nguy cơ mắc bệnh tiểu đường hay không (`1`: Có bệnh, `0`: Bình thường) dựa trên 8 chỉ số xét nghiệm y tế: số lần mang thai (`Pregnancies`), nồng độ đường huyết (`Glucose`), huyết áp (`BloodPressure`), độ dày nếp gấp da (`SkinThickness`), lượng insulin (`Insulin`), chỉ số khối cơ thể (`BMI`), hệ số phả hệ tiểu đường (`DiabetesPedigreeFunction`) và tuổi (`Age`).

Áp dụng thuật toán **Random Forest (Rừng ngẫu nhiên)** để tổng hợp nhiều cây quyết định, giảm phương sai và tối ưu khả năng tổng quát hóa.

### Bộ dữ liệu
- **train.csv**: 576 mẫu bệnh án kèm nhãn `Outcome`.
- **X_test.csv**: 192 mẫu kiểm thử y khoa.

### Định dạng nộp bài (predictions.csv)
```csv
Outcome
1
0
0
1
...
```

### Đánh giá
Metric đánh giá: **AUC-ROC (%)**. Thang điểm: 🟢 **Cao (≥ 80.0%)**, 🟡 **Vừa (50.0% - 79.9%)**, 🔴 **Thấp (< 50.0%)**.""",
        problem_type="classification",
        metric="auc_roc",
        ac_threshold=0.80,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-004/train.csv",
        test_file="AI-004/X_test.csv",
        answer_file="AI-004/y_answer.csv",
        is_active=True
    )

    # ── AI-005: Regression — Boston Housing Price Prediction
    print("  [>] Dang chuan bi dataset AI-005 (Boston Housing - Regression)...")
    housing_raw = _download_csv(
        "https://raw.githubusercontent.com/selva86/datasets/master/BostonHousing.csv",
        ""
    )
    _split_and_save_dataset(dataset_dir / "AI-005", housing_raw, target_col="medv", train_ratio=0.75)

    prob5 = Problem(
        code="AI-005",
        name="Dự đoán giá nhà Boston (Regression / Random Forest Regressor)",
        description="""### Mô tả bài toán
Xây dựng mô hình hồi quy (Linear Regression / Random Forest Regressor) để dự đoán giá trị trung bình của các ngôi nhà tại vùng ngoại ô Boston (`medv` tính bằng $1000 USD) dựa trên 13 đặc trưng khu vực như tỷ lệ tội phạm `crim`, số phòng trung bình `rm`, độ tuổi nhà `age`, thuế bất động sản `tax`, tỷ lệ học sinh-giáo viên `ptratio`...

### Bộ dữ liệu
- **train.csv**: 380 khu nhà với đầy đủ đặc trưng và giá bán thực tế.
- **X_test.csv**: 126 khu nhà cần dự báo giá.

### Định dạng nộp bài (predictions.csv)
File nộp là giá dự đoán dạng số thực:
```csv
medv
24.5
18.2
33.0
...
```

### Đánh giá
Metric: **RMSE (Root Mean Squared Error)**. Càng nhỏ càng tốt. Thang điểm: 🟢 **Cao (≤ 3.0)**, 🟡 **Vừa (3.0 - 6.0)**, 🔴 **Thấp (> 6.0)**.""",
        problem_type="regression",
        metric="rmse",
        ac_threshold=3.0,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-005/train.csv",
        test_file="AI-005/X_test.csv",
        answer_file="AI-005/y_answer.csv",
        is_active=True
    )

    # ── AI-006: NLP — Phân loại cảm xúc tiếng Việt
    print("  [>] Dang chuan bi dataset AI-006 (NLP Sentiment Analysis)...")
    p6_dir = dataset_dir / "AI-006"
    p6_dir.mkdir(parents=True, exist_ok=True)
    p6_train_data = [
        ("Sản phẩm rất tốt, đóng gói cẩn thận, giao hàng siêu nhanh!", "positive"),
        ("Chất lượng tạm ổn, giá thành hợp lý trong tầm giá.", "neutral"),
        ("Hàng lỗi, không giống mô tả, rất thất vọng và không hài lòng.", "negative"),
        ("Tuyệt vời, 5 sao cho shop, sẽ ủng hộ tiếp!", "positive"),
        ("Dịch vụ kém, nhân viên tư vấn thiếu nhiệt tình.", "negative"),
        ("Giao hàng đúng hẹn, hàng nguyên seal nhưng màu hơi nhạt hơn ảnh.", "neutral"),
        ("Dùng rất mượt, pin trâu và camera chụp nét căng.", "positive"),
        ("Mới mua về đã hỏng nút nguồn, yêu cầu đổi trả ngay.", "negative"),
        ("Bình thường, không có gì nổi bật so với các sản phẩm cùng loại.", "neutral"),
        ("Đáng tiền, trải nghiệm vượt mong đợi!", "positive"),
    ] * 6  # 60 rows
    p6_test_data = [
        ("Giao hàng nhanh nhưng chất lượng vải hơi mỏng.", "neutral"),
        ("Shop phục vụ rất nhiệt tình, giải đáp chu đáo từng câu hỏi.", "positive"),
        ("Quá tệ, vừa dùng được 2 ngày đã chập điện, không bao giờ mua lại!", "negative"),
        ("Sản phẩm đẹp xuất sắc, đóng gói kỹ càng 3 lớp.", "positive"),
        ("Màu sắc hơi khác so với ảnh chụp một chút nhưng vẫn dùng được.", "neutral"),
        ("Đóng gói cẩu thả làm móp hộp, may mà đồ bên trong không sao.", "neutral"),
        ("Rất hài lòng về chất âm tai nghe, bass đập căng đét!", "positive"),
        ("Hàng giả, không quét được mã vạch, lừa đảo!", "negative"),
        ("Giá cả phải chăng, phù hợp túi tiền học sinh sinh viên.", "positive"),
        ("Tạm chấp nhận được với mức giá này.", "neutral"),
    ] * 3  # 30 rows

    (p6_dir / "train.csv").write_text("text,label\n" + "\n".join(f'"{t}",{l}' for t, l in p6_train_data), encoding="utf-8")
    (p6_dir / "X_test.csv").write_text("text\n" + "\n".join(f'"{t}"' for t, _ in p6_test_data), encoding="utf-8")
    (p6_dir / "y_answer.csv").write_text("label\n" + "\n".join(l for _, l in p6_test_data), encoding="utf-8")
    (p6_dir / "sample_submission.csv").write_text("label\n" + "\n".join(["positive"] * len(p6_test_data)), encoding="utf-8")

    prob6 = Problem(
        code="AI-006",
        name="Phân loại cảm xúc văn bản tiếng Việt (NLP / TF-IDF)",
        description="""### Mô tả bài toán
Phân loại cảm xúc các đánh giá sản phẩm (Reviews) bằng tiếng Việt thành 1 trong 3 nhãn: `positive`, `neutral`, `negative`.

### Bộ dữ liệu
- **train.csv**: 60 mẫu đánh giá có nhãn.
- **X_test.csv**: 30 mẫu đánh giá kiểm thử cần phân loại.

### Định dạng nộp bài (predictions.csv)
```csv
label
positive
neutral
negative
...
```

### Đánh giá
Metric: **Macro F1-Score**. Ngưỡng AC: >= 0.75.""",
        problem_type="nlp",
        metric="f1_macro",
        ac_threshold=0.75,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-006/train.csv",
        test_file="AI-006/X_test.csv",
        answer_file="AI-006/y_answer.csv",
        is_active=True
    )

    # ── AI-008: Medical Insurance Cost Prediction
    prob8 = Problem(
        code="AI-008",
        name="Dự đoán chi phí bảo hiểm y tế cá nhân (Medical Insurance Cost Prediction)",
        description="""### Mô tả bài toán
Bài toán hồi quy nổi tiếng trên Kaggle: Dựa trên các yếu tố nhân khẩu học và sức khỏe của người tham gia bảo hiểm (`age`, `sex`, `bmi`, `children`, `smoker`, `region`), hãy xây dựng mô hình hồi quy (Linear Regression, Ridge/Lasso, Random Forest Regressor hoặc XGBoost) để dự đoán chính xác chi phí khám chữa bệnh bảo hiểm (`charges` tính bằng USD).

### Bộ dữ liệu
- **train.csv**: 1003 hồ sơ khách hàng bảo hiểm kèm chi phí thực tế `charges`.
- **X_test.csv**: 335 hồ sơ kiểm thử cần dự báo chi phí (KHÔNG có cột `charges`).

### Định dạng nộp bài (predictions.csv)
File nộp là file CSV gồm 335 dòng dự đoán chi phí số thực:
```csv
charges
16884.92
1725.55
4449.46
...
```

### Đánh giá
Metric tính điểm là **RMSE (Root Mean Squared Error)**. Giá trị RMSE càng nhỏ mô hình càng chính xác.
Thang điểm đánh giá:
- 🟢 **Cao (RMSE ≤ 4500.0)**
- 🟡 **Vừa (4500.0 < RMSE ≤ 7000.0)**
- 🔴 **Thấp (RMSE > 7000.0)**""",
        problem_type="regression",
        metric="rmse",
        ac_threshold=4500.0,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-008/train.csv",
        test_file="AI-008/X_test.csv",
        answer_file="AI-008/y_answer.csv",
        is_active=True
    )

    # ── AI-009: California Housing Prices Regression
    prob9 = Problem(
        code="AI-009",
        name="Dự đoán giá nhà California (California Housing Prices Regression)",
        description="""### Mô tả bài toán
Dựa trên bộ dữ liệu điều tra dân số California nổi tiếng trên Kaggle, hãy xây dựng mô hình hồi quy để dự đoán giá trị trung bình của các khu nhà ở (`MedHouseVal` tính theo đơn vị $100,000 USD) dựa trên 8 đặc trưng không gian và kinh tế:
- `MedInc`: Thu nhập trung bình của hộ gia đình ($10,000s)
- `HouseAge`: Tuổi trung bình của các ngôi nhà trong khu vực
- `AveRooms`: Số phòng bình quân mỗi căn hộ
- `AveBedrms`: Số phòng ngủ bình quân mỗi căn hộ
- `Population`: Mật độ dân số khu vực
- `AveOccup`: Số nhân khẩu trung bình trên mỗi hộ
- `Latitude` / `Longitude`: Tọa độ địa lý của khu nhà

### Bộ dữ liệu
- **train.csv**: 750 khu nhà với đầy đủ đặc trưng và giá bán trung bình.
- **X_test.csv**: 250 khu nhà kiểm thử cần dự báo giá.

### Định dạng nộp bài (predictions.csv)
```csv
MedHouseVal
2.345
1.890
4.521
...
```

### Đánh giá
Metric đánh giá: **RMSE (Root Mean Squared Error)**.
Thang điểm đánh giá:
- 🟢 **Cao (RMSE ≤ 0.65)**
- 🟡 **Vừa (0.65 < RMSE ≤ 0.90)**
- 🔴 **Thấp (RMSE > 0.90)**""",
        problem_type="regression",
        metric="rmse",
        ac_threshold=0.65,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-009/train.csv",
        test_file="AI-009/X_test.csv",
        answer_file="AI-009/y_answer.csv",
        is_active=True
    )

    # ── AI-010: Breast Cancer Wisconsin Diagnostic
    prob10 = Problem(
        code="AI-010",
        name="Chẩn đoán ung thư vú Wisconsin (Breast Cancer Wisconsin Diagnostic)",
        description="""### Mô tả bài toán
Bài toán phân loại y tế kinh điển được nghiên cứu nhiều nhất trên Kaggle: Dựa trên các đặc tính hình thái nhân tế bào đo đạc từ hình ảnh chụp sinh thiết chọc hút kim nhỏ (FNA), hãy xây dựng mô hình phân loại (Support Vector Machine - SVM, Logistic Regression hoặc Gradient Boosting) để chẩn đoán khối u là **Ác tính (Malignant - 1)** hay **Lành tính (Benign - 0)**.

Các đặc trưng hình thái gồm:
- `radius_mean`: Bán kính trung bình của nhân tế bào
- `texture_mean`: Độ biến thiên mức xám
- `perimeter_mean`: Chu vi trung bình
- `area_mean`: Diện tích trung bình
- `smoothness_mean`: Độ mịn cục bộ
- `compactness_mean`: Độ nén chặt (`perimeter^2 / area - 1.0`)
- `concavity_mean`: Mức độ nghiêm trọng của các phần lõm trên đường bao
- `concave_points_mean`: Số lượng điểm lõm trên đường bao tế bào
- `symmetry_mean`: Tính đối xứng
- `fractal_dimension_mean`: Kích thước fractal

### Bộ dữ liệu
- **train.csv**: 426 ca bệnh có nhãn chẩn đoán `diagnosis`.
- **X_test.csv**: 143 ca bệnh kiểm thử cần dự đoán (0 hoặc 1).

### Định dạng nộp bài (predictions.csv)
```csv
diagnosis
1
0
0
1
...
```

### Đánh giá
Metric tính điểm là **Binary F1-Score (%)**.
Thang điểm đánh giá:
- 🟢 **Cao (F1 ≥ 92.0%)**
- 🟡 **Vừa (80.0% ≤ F1 < 92.0%)**
- 🔴 **Thấp (F1 < 80.0%)**""",
        problem_type="classification",
        metric="f1_binary",
        ac_threshold=0.92,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-010/train.csv",
        test_file="AI-010/X_test.csv",
        answer_file="AI-010/y_answer.csv",
        is_active=True
    )

    # ── AI-011: Bank Customer Churn Prediction
    prob11 = Problem(
        code="AI-011",
        name="Dự đoán khách hàng rời bỏ dịch vụ ngân hàng (Bank Customer Churn)",
        description="""### Mô tả bài toán
Bài toán giữ chân khách hàng (Customer Retention) thực tế phổ biến hàng đầu trong ngành tài chính - ngân hàng: Dự đoán xem khách hàng có khả năng ngừng sử dụng dịch vụ ngân hàng (`Exited = 1`) hay tiếp tục duy trì tài khoản (`Exited = 0`) dựa trên 10 thông tin tài chính và nhân khẩu:
- `CreditScore`: Điểm tín dụng cá nhân
- `Geography`: Quốc gia sinh sống (`France`, `Spain`, `Germany`)
- `Gender`: Giới tính (`Male` / `Female`)
- `Age`: Độ tuổi
- `Tenure`: Số năm đã mở tài khoản tại ngân hàng
- `Balance`: Số dư tài khoản hiện tại (USD)
- `NumOfProducts`: Số lượng sản phẩm/gói dịch vụ đang sử dụng
- `HasCrCard`: Có sở hữu thẻ tín dụng hay không (`1` / `0`)
- `IsActiveMember`: Trạng thái thành viên hoạt động tích cực (`1` / `0`)
- `EstimatedSalary`: Mức lương ước tính hàng năm

### Bộ dữ liệu
- **train.csv**: 750 mẫu khách hàng ngân hàng kèm nhãn `Exited`.
- **X_test.csv**: 250 khách hàng kiểm thử cần dự báo nguy cơ rời bỏ.

### Định dạng nộp bài (predictions.csv)
```csv
Exited
1
0
0
1
...
```

### Đánh giá
Metric đánh giá là **AUC-ROC (%)**.
Thang điểm đánh giá:
- 🟢 **Cao (AUC ≥ 82.0%)**
- 🟡 **Vừa (65.0% ≤ AUC < 82.0%)**
- 🔴 **Thấp (AUC < 65.0%)**""",
        problem_type="classification",
        metric="auc_roc",
        ac_threshold=0.82,
        max_submissions_per_day=10,
        public_ratio=0.30,
        train_file="AI-011/train.csv",
        test_file="AI-011/X_test.csv",
        answer_file="AI-011/y_answer.csv",
        is_active=True
    )

    all_problems = [prob1, prob2, prob3, prob4, prob5, prob6, prob8, prob9, prob10, prob11]
    db.add_all(all_problems)
    db.commit()
    for p in all_problems:
        db.refresh(p)

    # 3. Contest
    now = datetime.utcnow()
    contest = Contest(
        name="VNOI AI Cup 2026 - Machine Learning Challenge",
        description="Kỳ thi lập trình Trí tuệ Nhân tạo trực tuyến VNOI AI Cup 2026 với 10 bài toán Machine Learning đa dạng",
        start_time=now - timedelta(days=2),
        end_time=now + timedelta(days=28),
        is_public=True,
        private_revealed=False
    )
    db.add(contest)
    db.commit()
    db.refresh(contest)

    for idx, p in enumerate(all_problems):
        cp = ContestProblem(contest_id=contest.id, problem_id=p.id, order=idx + 1)
        db.add(cp)
    db.commit()

    # 4. Blogs & Announcements
    if db.query(Blog).count() == 0:
        blog1 = Blog(
            title="Khởi động Hệ thống Chấm thi Học máy Tự động AI Judge",
            body="""AI Judge là nền tảng chấm thi học máy tự động trực tuyến theo tiêu chuẩn Kaggle.
Thí sinh tự huấn luyện mô hình Machine Learning (Logistic Regression, Random Forest, Decision Tree, Neural Networks...) trên máy tính cá nhân hoặc Google Colab, sau đó nộp file predictions.csv để hệ thống chấm điểm tức thì.
Điểm số Public Leaderboard (30% test set) được cập nhật ngay lập tức sau mỗi lần nộp. Điểm Private Leaderboard (70% test set) sẽ được công bố sau khi kỳ thi kết thúc.""",
            author_id=admin.id,
            contest_id=contest.id,
            is_sticky=True,
            is_published=True
        )
        blog2 = Blog(
            title="Quy định định dạng file nộp bài (predictions.csv)",
            body="""Để kết quả nộp bài được ghi nhận chính xác và tránh lỗi hệ thống, thí sinh cần lưu ý:
1. File nộp phải ở định dạng CSV (UTF-8) hoặc dán trực tiếp nội dung CSV vào khung nộp bài.
2. Khớp đúng tên cột kết quả (ví dụ: Survived cho Titanic, Species cho Iris, Outcome cho Tiểu đường...).
3. Số dòng dự đoán phải khớp chính xác số dòng của file test (không tính dòng tiêu đề).
4. Mỗi thí sinh có giới hạn số lần nộp mỗi ngày để rèn luyện tư duy tránh Overfitting trên Public test.""",
            author_id=admin.id,
            contest_id=None,
            is_sticky=False,
            is_published=True
        )
        db.add_all([blog1, blog2])
        db.commit()

    # 5. Thêm 5 bài khó AI-012..AI-016 (dùng chung module hard_problems)
    try:
        from hard_problems import ensure_hard_problems
        added = ensure_hard_problems(db, dataset_dir)
        if added:
            print(f"[+] Da them {len(added)} bai kho: {added}")
    except Exception as e:
        db.rollback()
        print(f"[!] Khong the them bai kho: {e}")

    # 6. Thêm các bài thi IOAI 2024 (On-Site Round)
    try:
        from ioai_problems import ensure_ioai_problems
        added_ioai = ensure_ioai_problems(db, dataset_dir)
        if added_ioai:
            print(f"[+] Da them {len(added_ioai)} bai IOAI 2024: {added_ioai}")
    except Exception as e:
        db.rollback()
        print(f"[!] Khong the them bai IOAI 2024: {e}")

    # 7. Thêm các bài thi Olympic AI Việt Nam (OLP'AI 2026, OLP'AI 2025, VOAI 2025)
    try:
        from vn_olympiad_problems import ensure_vn_olympiad_problems
        added_vn = ensure_vn_olympiad_problems(db, dataset_dir)
        if added_vn:
            print(f"[+] Da them {len(added_vn)} bai Olympic AI Viet Nam: {added_vn}")
    except Exception as e:
        db.rollback()
        print(f"[!] Khong the them bai Olympic AI Viet Nam: {e}")

    print("[+] Da tao xong toan bo cac bai tap AI, contest va blog hoan thien!")


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    from main import SessionLocal
    data_dir = Path(__file__).parent / "datasets"
    up_dir = Path(__file__).parent / "uploads"
    s = SessionLocal()
    try:
        seed_database(s, data_dir, up_dir)
    finally:
        s.close()


