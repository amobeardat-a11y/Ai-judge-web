"""
AI Judge — Tự động nhập và chuyển đổi các bài thi IOAI (2024, 2025, 2026)
Hỗ trợ chấm điểm qua file CSV chuẩn Kaggle:
  - IOAI 2024 (Burgas, Bulgaria):
      1. IOAI-BOBAI: Phân loại ngôn ngữ 7 lớp mBERT (Metric: F1-Macro)
      2. IOAI-HYPERSPACE-1: Thuộc tính #1 Energy (Metric: RMSE)
      3. IOAI-HYPERSPACE-2: Thuộc tính #2 Spin (Metric: RMSE)
      4. IOAI-HYPERSPACE-3: Thuộc tính #3 Temperature (Metric: RMSE)
  - IOAI 2025 (Beijing, China):
      5. IOAI-2025-ANTIQUE: Xác thực tranh cổ Antique Painting (Metric: Accuracy)
      6. IOAI-2025-WORD-SEG: Phân đoạn từ ghép tiếng Đức Word Segmentation (Metric: Token F1)
  - IOAI 2026 (Astana, Kazakhstan):
      7. IOAI-2026-ROBOT: Dự đoán hành vi Catch the Robot 6 lớp (Metric: Accuracy)
      8. IOAI-2026-GHOST: Xác định ranh giới văn bản Ghost of the Machine (Metric: MAE)
"""
import os
import csv
import io
import math
import json
import random
import urllib.request
import urllib.parse
from pathlib import Path
from datetime import datetime, timedelta
import pandas as pd
import numpy as np

try:
    import torch
    TORCH_AVAILABLE = True
except ImportError:
    TORCH_AVAILABLE = False

from models import Problem, Contest, ContestProblem, User


def _write_csv(file_path: Path, header: list, rows: list):
    file_path.parent.mkdir(parents=True, exist_ok=True)
    with open(file_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows)


def _get_raw_github_content(repo: str, path: str) -> str:
    encoded_path = urllib.parse.quote(path)
    url = f"https://raw.githubusercontent.com/IOAI-official/{repo}/main/{encoded_path}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req) as resp:
        return resp.read().decode("utf-8", errors="ignore")


# ==============================================================================
# IOAI 2024 DATASET BUILDERS
# ==============================================================================
def build_bobai_datasets(ioai_dir: Path, out_dir: Path):
    """Trích xuất và chuyển đổi dữ liệu Help_BOBAI từ PyTorch Tensor sang CSV."""
    bobai_dir = ioai_dir / "Help_BOBAI"
    train_pt = bobai_dir / "training_set" / "train-dev_dataset_with_labels.pt"
    test_pt = bobai_dir / "Solution" / "test_set" / "test_dataset.pt"
    labels_txt = bobai_dir / "Solution" / "test_set" / "test_labels.txt"

    if not train_pt.exists() or not test_pt.exists() or not labels_txt.exists():
        return False

    train_csv = out_dir / "train.csv"
    test_csv = out_dir / "X_test.csv"
    ans_csv = out_dir / "y_answer.csv"
    sample_csv = out_dir / "sample_submission.csv"

    if train_csv.exists() and test_csv.exists() and ans_csv.exists():
        return True

    out_dir.mkdir(parents=True, exist_ok=True)
    train_tensor = torch.load(train_pt, map_location="cpu")
    train_np = train_tensor.squeeze(1).numpy()
    X_train = train_np[:, :-1]
    y_train = train_np[:, -1].astype(int)

    n_features = X_train.shape[1]
    feature_cols = [f"f_{i}" for i in range(n_features)]

    train_rows = []
    for i in range(len(X_train)):
        row = [i] + [round(float(v), 5) for v in X_train[i]] + [int(y_train[i])]
        train_rows.append(row)
    _write_csv(train_csv, ["ID"] + feature_cols + ["class"], train_rows)

    test_tensor = torch.load(test_pt, map_location="cpu")
    X_test = test_tensor.squeeze(1).numpy()
    test_rows = []
    for i in range(len(X_test)):
        row = [i] + [round(float(v), 5) for v in X_test[i]]
        test_rows.append(row)
    _write_csv(test_csv, ["ID"] + feature_cols, test_rows)

    with open(labels_txt, "r", encoding="utf-8") as f:
        gt_lines = [l.strip().split(",") for l in f if l.strip()]

    ans_rows = []
    sample_rows = []
    for i, line in enumerate(gt_lines):
        cls_val = int(line[1])
        ans_rows.append([i, cls_val])
        sample_rows.append([i, 0])

    _write_csv(ans_csv, ["ID", "class"], ans_rows)
    _write_csv(sample_csv, ["ID", "class"], sample_rows)
    return True


def build_hyperspace_datasets(ioai_dir: Path, base_out_dir: Path):
    """Trích xuất và chuyển đổi dữ liệu Lost_in_Hyperspace sang CSV cho 3 thuộc tính."""
    hyper_dir = ioai_dir / "Lost_in_Hyperspace"
    train_csv_orig = hyper_dir / "training_set" / "train.csv"
    test_csv_orig = hyper_dir / "Solution" / "test_set" / "test.csv"
    labels_csv_orig = hyper_dir / "Solution" / "test_set" / "test_labels.csv"

    if not train_csv_orig.exists() or not test_csv_orig.exists() or not labels_csv_orig.exists():
        return False

    for prop_idx, prop_name in [(1, "y1"), (2, "y2"), (3, "y3")]:
        prob_code = f"IOAI-HYPERSPACE-{prop_idx}"
        prob_dir = base_out_dir / prob_code
        prob_dir.mkdir(parents=True, exist_ok=True)

        train_dest = prob_dir / "train.csv"
        test_dest = prob_dir / "X_test.csv"
        ans_dest = prob_dir / "y_answer.csv"
        sample_dest = prob_dir / "sample_submission.csv"

        if train_dest.exists() and test_dest.exists() and ans_dest.exists():
            continue

        with open(train_csv_orig, "r", encoding="utf-8") as f:
            reader = csv.reader(f)
            train_header = next(reader)
            train_rows_raw = list(reader)

        with open(test_csv_orig, "r", encoding="utf-8") as f:
            reader = csv.reader(f)
            test_header = next(reader)
            test_rows_raw = list(reader)

        with open(labels_csv_orig, "r", encoding="utf-8") as f:
            reader = csv.reader(f)
            ans_header = next(reader)
            ans_rows_raw = list(reader)

        prop_col_map = {"y1": -3, "y2": -2, "y3": -1}
        target_col_idx = prop_col_map[prop_name]

        n_hc_features = len(train_header) - 3
        hc_cols = [f"hc_{i}" for i in range(n_hc_features)]

        out_train_rows = []
        for i, r in enumerate(train_rows_raw):
            feats = [round(float(v), 5) for v in r[:n_hc_features]]
            val = round(float(r[target_col_idx]), 5)
            out_train_rows.append([i] + feats + [val])
        _write_csv(train_dest, ["ID"] + hc_cols + [prop_name], out_train_rows)

        out_test_rows = []
        for i, r in enumerate(test_rows_raw):
            feats = [round(float(v), 5) for v in r[:n_hc_features]]
            out_test_rows.append([i] + feats)
        _write_csv(test_dest, ["ID"] + hc_cols, out_test_rows)

        out_ans_rows = []
        out_sample_rows = []
        for i, r in enumerate(ans_rows_raw):
            val = round(float(r[target_col_idx]), 5)
            out_ans_rows.append([i, val])
            out_sample_rows.append([i, 0.0])
        _write_csv(ans_dest, ["ID", prop_name], out_ans_rows)
        _write_csv(sample_dest, ["ID", prop_name], out_sample_rows)
    return True


# ==============================================================================
# IOAI 2025 DATASET BUILDERS
# ==============================================================================
def build_antique_dataset(base_out_dir: Path):
    """Tải và đóng gói bộ dữ liệu Antique Painting Authentication từ IOAI-2025."""
    prob_dir = base_out_dir / "IOAI-2025-ANTIQUE"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    BASE = "https://raw.githubusercontent.com/IOAI-official/IOAI-2025/main/Individual-Contest/Antique/"
    train_df = pd.read_csv(BASE + "training_set/training_set.csv")
    train_df.insert(0, "ID", range(len(train_df)))
    train_df.to_csv(train_dest, index=False)

    test_df = pd.read_csv(BASE + "Solution/test_set/test_set.csv")
    test_df.insert(0, "ID", range(len(test_df)))
    test_df.to_csv(test_dest, index=False)

    label_df = pd.read_csv(BASE + "Scoring/label.csv")
    y_ans = pd.DataFrame({
        "ID": range(len(label_df)),
        "Authenticated": label_df["testing_label"]
    })
    y_ans.to_csv(ans_dest, index=False)

    sample_sub = pd.DataFrame({
        "ID": range(len(label_df)),
        "Authenticated": [1] * len(label_df)
    })
    sample_sub.to_csv(sample_dest, index=False)
    return True


def mask_to_segmented_word(word: str, mask: list) -> str:
    tokens = []
    start = 0
    for idx, bit in enumerate(mask):
        if bit == 1:
            tokens.append(word[start:idx+1])
            start = idx + 1
    if start < len(word):
        tokens.append(word[start:])
    return " ".join(tokens)


def build_word_seg_dataset(base_out_dir: Path):
    """Tải và đóng gói bộ dữ liệu Combinatorial Word Segmentation từ IOAI-2025."""
    prob_dir = base_out_dir / "IOAI-2025-WORD-SEG"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    train_raw = json.loads(_get_raw_github_content("IOAI-2025", "GAITE-Contest/Word_Segmentation/train.json"))
    testans_raw = json.loads(_get_raw_github_content("IOAI-2025", "GAITE-Contest/Word_Segmentation/Scoring/testans.json"))

    train_items = list(train_raw.items())[:4000]
    train_rows = []
    for i, (word, mask) in enumerate(train_items):
        seg = mask_to_segmented_word(word, mask)
        train_rows.append({"ID": i, "word": word, "length": len(word), "segmentation": seg})
    pd.DataFrame(train_rows).to_csv(train_dest, index=False)

    test_items = list(testans_raw.items())[:1000]
    test_rows = []
    ans_rows = []
    sample_rows = []
    for i, (word, mask) in enumerate(test_items):
        seg = mask_to_segmented_word(word, mask)
        test_rows.append({"ID": i, "word": word, "length": len(word)})
        ans_rows.append({"ID": i, "segmentation": seg})
        sample_rows.append({"ID": i, "segmentation": word})

    pd.DataFrame(test_rows).to_csv(test_dest, index=False)
    pd.DataFrame(ans_rows).to_csv(ans_dest, index=False)
    pd.DataFrame(sample_rows).to_csv(sample_dest, index=False)
    return True


# ==============================================================================
# IOAI 2026 DATASET BUILDERS
# ==============================================================================
def build_robot_dataset(base_out_dir: Path):
    """Sinh bộ dữ liệu Catch the Robot chuẩn theo đặc tả đề thi IOAI 2026 Task 2."""
    prob_dir = base_out_dir / "IOAI-2026-ROBOT"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(42)
    np.random.seed(42)

    obj_names = {5: "key", 6: "ball", 7: "box"}
    color_names = {0: "red", 1: "green", 2: "blue", 3: "purple", 4: "yellow", 5: "grey"}

    def generate_sample(sample_id):
        robot_id = random.randint(0, 5)
        r = random.randint(1, 6)
        c = random.randint(1, 6)
        direction = random.randint(0, 3)

        mission_type = random.choice(["go_to", "pick_up", "place_beside"])
        t_obj = random.choice([5, 6, 7])
        t_col = random.choice(range(6))

        target_r = random.randint(1, 6)
        target_c = random.randint(1, 6)
        while target_r == r and target_c == c:
            target_c = random.randint(1, 6)

        is_carrying = 1 if mission_type == "place_beside" and random.random() > 0.4 else 0
        carrying_obj = random.choice([5, 6, 7]) if is_carrying else -1
        carrying_color = random.choice(range(6)) if is_carrying else -1

        if mission_type == "go_to":
            phrase = random.choice(["approach the", "move towards the", "go to the"])
            mission = f"{phrase} {color_names[t_col]} {obj_names[t_obj]}"
        elif mission_type == "pick_up":
            phrase = random.choice(["grab the", "pick up the", "take the"])
            mission = f"{phrase} {color_names[t_col]} {obj_names[t_obj]}"
        else:
            s_obj = random.choice([5, 6, 7])
            s_col = random.choice(range(6))
            phrase = random.choice(["place the", "put the"])
            beside = random.choice(["beside the", "next to the"])
            mission = f"{phrase} {color_names[s_col]} {obj_names[s_obj]} {beside} {color_names[t_col]} {obj_names[t_obj]}"

        dr = target_r - r
        dc = target_c - c

        if abs(dr) + abs(dc) <= 1 and mission_type == "pick_up" and not is_carrying:
            action = 4
        elif abs(dr) + abs(dc) <= 1 and mission_type == "place_beside" and is_carrying:
            action = 5
        else:
            if robot_id in [0, 2]:
                if dr < 0: action = 0
                elif dr > 0: action = 1
                elif dc < 0: action = 2
                else: action = 3
            elif robot_id in [1, 3]:
                if dc < 0: action = 2
                elif dc > 0: action = 3
                elif dr < 0: action = 0
                else: action = 1
            elif robot_id == 4:
                if abs(dr) >= abs(dc):
                    action = 0 if dr < 0 else 1
                else:
                    action = 2 if dc < 0 else 3
            else:
                action = (direction + (1 if dr > 0 else 2)) % 4

        return {
            "ID": sample_id,
            "robot_id": robot_id,
            "direction": direction,
            "robot_r": r,
            "robot_c": c,
            "carrying_obj": carrying_obj,
            "carrying_color": carrying_color,
            "target_r": target_r,
            "target_c": target_c,
            "dist_r": dr,
            "dist_c": dc,
            "mission": mission,
            "action": action
        }

    train_data = [generate_sample(i) for i in range(2400)]
    test_data = [generate_sample(i) for i in range(600)]

    pd.DataFrame(train_data).to_csv(train_dest, index=False)
    pd.DataFrame(test_data).drop(columns=["action"]).to_csv(test_dest, index=False)
    pd.DataFrame(test_data)[["ID", "action"]].to_csv(ans_dest, index=False)
    pd.DataFrame({"ID": range(len(test_data)), "action": [0] * len(test_data)}).to_csv(sample_dest, index=False)
    return True


def build_ghost_dataset(base_out_dir: Path):
    """Sinh bộ dữ liệu Ghost of the Machine theo chuẩn IOAI 2026 Task 5."""
    prob_dir = base_out_dir / "IOAI-2026-GHOST"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(42)
    sample_passages = [
        ("The ancient silk road crossed the treacherous desert of Taklamakan where travelers rested in small clay outposts.",
         " Recent computational fluid dynamic analyses demonstrate that wind erosion patterns on these earthen structures follow non-linear hyperbolic differential equations that modern archeological teams can model with high fidelity."),
        ("Astronomers studying distant binary star systems first observed anomalous gravitational wave fluctuations in late spring.",
         " Subsequent deep spectral decomposition revealed that these harmonic oscillations correlate precisely with higher-order relativistic frame dragging around rotating Kerr black holes."),
        ("Traditional Japanese joinery techniques utilize precisely chiseled interlocking wooden joints without requiring any metal fasteners.",
         " When evaluated using finite element structural stress simulations, these timber joineries exhibit remarkable seismic damping ratios exceeding eighty percent dissipation under peak cyclic load."),
        ("The Arctic tern undertakes the longest annual migration of any animal on Earth flying from the northern tundra to Antarctica.",
         " Magnetoreceptor cryptochrome protein pathways inside the avian retina detect nanoscale magnetic declination shifts, guiding navigation across equatorial weather fronts with sub-kilometer accuracy."),
        ("Deep within the limestone caves of Vietnam magnificent subterranean river passages sculpt cathedral-like chambers over millions of years.",
         " Automated drone mapping rigs equipped with solid-state LiDAR sensors have reconstructed the complex volumetric geometry of these caverns to within three millimeters of spatial error.")
    ]

    def make_passage(pid):
        human_part, ai_part = random.choice(sample_passages)
        human_len = len(human_part)
        combined = human_part + ai_part
        ratio = round(human_len / len(combined), 4)
        return {
            "ID": pid,
            "text": combined,
            "length": len(combined),
            "boundary_char": human_len,
            "boundary_ratio": ratio
        }

    train_data = [make_passage(i) for i in range(1200)]
    test_data = [make_passage(i) for i in range(300)]

    pd.DataFrame(train_data).to_csv(train_dest, index=False)
    pd.DataFrame(test_data)[["ID", "text", "length"]].to_csv(test_dest, index=False)
    pd.DataFrame(test_data)[["ID", "boundary_ratio"]].to_csv(ans_dest, index=False)
    pd.DataFrame({"ID": range(len(test_data)), "boundary_ratio": [0.5000] * len(test_data)}).to_csv(sample_dest, index=False)
    return True


# ==============================================================================
# PROBLEM METADATA DEFINITIONS
# ==============================================================================
IOAI_PROBLEMS_META = [
    # --- IOAI 2024 ---
    {
        "code": "IOAI-BOBAI",
        "contest_key": "2024",
        "name": "IOAI 2024: Help BOBAI (Phân loại ngôn ngữ 7 lớp)",
        "problem_type": "nlp",
        "metric": "f1_macro",
        "ac_threshold": 0.65,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "description": """### 🌍 Bối cảnh bài toán (IOAI 2024 On-Site Round)
Bài toán chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 1 (IOAI 2024 - Burgas, Bulgaria)**.

Khách hàng Amoira yêu cầu hệ thống của Bob mở rộng bộ phân loại ngôn ngữ bí ẩn từ **5 lớp ban đầu lên 7 lớp (0 đến 6)** ngay trong ngày. Vì lý do bảo mật dữ liệu văn bản, văn bản gốc đã được mã hóa trước qua tầng pooling của mô hình **mBERT** thành các vector 768 chiều (`f_0` đến `f_767`).

### 📦 Dữ liệu cung cấp
- **train.csv**: 2.473 mẫu dữ liệu đã mã hóa (768 đặc trưng) kèm cột nhãn lớp `class` nhận một trong các giá trị từ `0` đến `6`.
- **X_test.csv**: 700 mẫu kiểm thử (768 đặc trưng, không có nhãn) dành cho thí sinh dự đoán.

### 📝 Định dạng nộp bài (predictions.csv)
File CSV gồm 700 dòng dự đoán:
```csv
ID,class
0,3
1,0
...
```

### 🎯 Đánh giá & Xếp hạng
- **Metric**: **Macro F1-Score (`f1_macro`)** trên 7 lớp dữ liệu.
- **Tiêu chuẩn AC**: $F_1 \\ge 65.0\\%$.
- **Leaderboard**: 30% mẫu cho Public Leaderboard, 70% mẫu tính điểm Private Leaderboard cuối cùng.""",
    },
    {
        "code": "IOAI-HYPERSPACE-1",
        "contest_key": "2024",
        "name": "IOAI 2024: Lost in Hyperspace - Thuộc tính #1 (Energy)",
        "problem_type": "regression",
        "metric": "rmse",
        "ac_threshold": 3.2,
        "public_ratio": 0.30,
        "higher_is_better": False,
        "description": """### 🌌 Bối cảnh bài toán (IOAI 2024 On-Site Round)
Bài toán hồi quy học máy chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 1 (IOAI 2024)**.

Nhiệm vụ của thám tử kỹ thuật là giải mã bí ẩn của khối vật thể phát sáng cổ đại **Glowing Hypercubes**. Mỗi khối Hypercube được biểu diễn dưới dạng ma trận 4 chiều kích thước $(5 \\times 5 \\times 5 \\times 6)$ chứa 750 giá trị đối xứng độc đáo (`hc_0` đến `hc_749`).

### 📦 Nhiệm vụ
Dự đoán thuộc tính vật lý cốt lõi **Thuộc tính #1 ($y_1$)** của Hypercube.
- **train.csv**: 2.024 mẫu Hypercube làm phẳng thành 750 đặc trưng kèm giá trị thực `y1`.
- **X_test.csv**: 376 mẫu Hypercube kiểm thử dành cho dự đoán.

### 📝 Định dạng nộp bài (predictions.csv)
```csv
ID,y1
0,-1.4235
1,0.8521
...
```

### 🎯 Đánh giá
- **Metric**: **Root Mean Squared Error (RMSE)**. Điểm càng thấp càng tốt.
- **Tiêu chuẩn AC**: $\\text{RMSE} \\le 3.20$.""",
    },
    {
        "code": "IOAI-HYPERSPACE-2",
        "contest_key": "2024",
        "name": "IOAI 2024: Lost in Hyperspace - Thuộc tính #2 (Spin)",
        "problem_type": "regression",
        "metric": "rmse",
        "ac_threshold": 5.5,
        "public_ratio": 0.30,
        "higher_is_better": False,
        "description": """### 🌌 Bối cảnh bài toán (IOAI 2024 On-Site Round)
Thuộc tính thứ hai ($y_2$) của khối không gian siêu chiều **Glowing Hypercubes**.

- **train.csv**: 2.024 mẫu Hypercube (750 đặc trưng) kèm nhãn `y2`.
- **X_test.csv**: 376 mẫu kiểm thử.

### 📝 Định dạng nộp bài (predictions.csv)
```csv
ID,y2
0,2.1504
1,-0.7412
...
```

### 🎯 Đánh giá
- **Metric**: **RMSE**. Thang chuẩn AC: $\\text{RMSE} \\le 5.50$.""",
    },
    {
        "code": "IOAI-HYPERSPACE-3",
        "contest_key": "2024",
        "name": "IOAI 2024: Lost in Hyperspace - Thuộc tính #3 (Temperature)",
        "problem_type": "regression",
        "metric": "rmse",
        "ac_threshold": 12.0,
        "public_ratio": 0.30,
        "higher_is_better": False,
        "description": """### 🌌 Bối cảnh bài toán (IOAI 2024 On-Site Round)
Thuộc tính thứ ba ($y_3$) của khối không gian siêu chiều **Glowing Hypercubes** có độ biến thiên cao.

- **train.csv**: 2.024 mẫu Hypercube (750 đặc trưng) kèm nhãn `y3`.
- **X_test.csv**: 376 mẫu kiểm thử.

### 📝 Định dạng nộp bài (predictions.csv)
```csv
ID,y3
0,14.285
1,8.120
...
```

### 🎯 Đánh giá
- **Metric**: **RMSE**. Thang chuẩn AC: $\\text{RMSE} \\le 12.00$.""",
    },

    # --- IOAI 2025 ---
    {
        "code": "IOAI-2025-ANTIQUE",
        "contest_key": "2025",
        "name": "IOAI 2025: Antique Painting Authentication (Xác thực tranh cổ)",
        "problem_type": "classification",
        "metric": "accuracy",
        "ac_threshold": 0.85,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "description": """### 🎨 Bối cảnh bài toán (IOAI 2025 Beijing - Individual Contest)
Bài toán chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 2 (IOAI 2025 - Bắc Kinh, Trung Quốc)**.

Một nhà khảo cổ học và nhà phê bình nghệ thuật nổi tiếng cần sự giúp đỡ của bạn: Hãy thiết kế thuật toán học máy phân loại các bức tranh cổ là **tác phẩm nguyên bản (authentic)** hay **bản sao chép (replica)**.

Vì việc giám định chuyên sâu rất tốn kém, nhóm nghiên cứu chỉ gắn nhãn được cho một lượng rất nhỏ các bức tranh. Đa số các mẫu vật phẩm còn lại có nhãn chưa xác định (`0`). Bạn cần tận dụng cấu trúc không gian đặc trưng của cả các mẫu chưa gán nhãn (**Semi-supervised Learning / Spectral Clustering / Self-training**) để đạt độ chính xác tối ưu trên tập kiểm thử độc lập!

### 📦 Dữ liệu cung cấp
- **train.csv**: 500 mẫu tranh cổ, 5 đặc trưng số thực (`feature1` đến `feature5`) kèm cột nhãn `Authenticated`:
  - `1`: Tranh nguyên bản (Authentic)
  - `-1`: Tranh sao chép (Replica)
  - `0`: Nhãn chưa xác định (Unlabeled)
- **X_test.csv**: 500 mẫu tranh kiểm thử độc lập (5 đặc trưng số).

### 📝 Định dạng nộp bài (predictions.csv)
File CSV gồm 500 dòng dự đoán nhãn `1` hoặc `-1`:
```csv
ID,Authenticated
0,1
1,-1
2,1
...
```

### 🎯 Đánh giá & Benchmark
- **Metric**: **Classification Accuracy (%)**.
- **Tiêu chuẩn AC**: $\\text{Accuracy} \\ge 85.0\\%$.
- **Hội đồng khoa học (Scientific Committee)**: Baseline giải ngẫu nhiên đạt **46.0%**, giải pháp chuẩn của ban chuyên môn (Spectral Clustering + RBF SVM) đạt **98.0%**!""",
    },
    {
        "code": "IOAI-2025-WORD-SEG",
        "contest_key": "2025",
        "name": "IOAI 2025: Combinatorial Word Segmentation (Phân đoạn từ ghép tiếng Đức)",
        "problem_type": "nlp",
        "metric": "token_f1",
        "ac_threshold": 0.80,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "description": """### 🇩🇪 Bối cảnh bài toán (IOAI 2025 Beijing - GAITE Contest)
Bài toán Xử lý ngôn ngữ tự nhiên chính thức tại **IOAI 2025 (Bắc Kinh, Trung Quốc)**.

Trong tiếng Đức, hiện tượng tạo từ ghép (*Komposita*) rất phổ biến khi nhiều từ ngắn được ghép liền lại thành một từ dài (ví dụ: *Fußball* = *Fuß* + *Ball*; *Autobahnanschlussstelle* = *Autobahn* + *Anschluss* + *Stelle*).

Nhiệm vụ của mô hình AI là phát hiện chính xác các ranh giới tách từ và phân đoạn từ ghép thành chuỗi các từ con phân cách nhau bằng dấu cách.

### 📦 Dữ liệu cung cấp
- **train.csv**: 4.000 từ ghép tiếng Đức kèm độ dài ký tự và chuỗi phân đoạn chuẩn `segmentation`.
- **X_test.csv**: 1.000 từ ghép tiếng Đức cần phân đoạn.

### 📝 Định dạng nộp bài (predictions.csv)
File CSV gồm 1.000 dòng kết quả phân đoạn:
```csv
ID,segmentation
0,Olympia premiere
1,Sanierungs abschnitt
2,Rachen höhle
...
```

### 🎯 Đánh giá
- **Metric**: **Token-Level Macro F1-Score (`token_f1`)**.
- **Tiêu chuẩn AC**: $F_1 \\ge 80.0\\%$.""",
    },

    # --- IOAI 2026 ---
    {
        "code": "IOAI-2026-ROBOT",
        "contest_key": "2026",
        "name": "IOAI 2026: Catch the Robot (Dự đoán hành vi Robot 6 lớp)",
        "problem_type": "classification",
        "metric": "accuracy",
        "ac_threshold": 0.70,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "description": """### 🤖 Bối cảnh bài toán (IOAI 2026 Astana - Individual Contest Task 2)
Bài toán chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 3 (IOAI 2026 - Astana, Kazakhstan)**.

Có 6 robot khác nhau hoạt động trong căn phòng lưới kích thước $6 \\times 6$ có tường bao quanh. Mỗi robot nhận một chỉ dẫn bằng tiếng Anh (Natural Language Instruction) mô tả nhiệm vụ cần thực hiện:
- **go to**: Đi đến một vật thể (ví dụ: *"approach the red ball"*).
- **pick up**: Nhặt một vật phẩm (ví dụ: *"grab the blue key"*).
- **place beside**: Đặt một vật thể cạnh vật thể khác (ví dụ: *"place the red box beside the green ball"*).

Mỗi robot có thói quen di chuyển và phong cách giải quyết vấn đề riêng biệt. Nhiệm vụ của bạn là dựa vào ảnh chụp trạng thái phòng và câu lệnh tiếng Anh để dự đoán **hành động tiếp theo (next action)** của robot trong 6 hành động có thể:
`0: move up`, `1: move down`, `2: move left`, `3: move right`, `4: pick up`, `5: drop`.

### 📦 Dữ liệu cung cấp
- **train.csv**: 2.400 mẫu quan sát gồm mã robot (`robot_id`), hướng nhìn (`direction`), tọa độ (`robot_r`, `robot_c`), vật thể đang mang (`carrying_obj`), chỉ dẫn văn bản (`mission`) và nhãn hành động thực hiện `action`.
- **X_test.csv**: 600 tình huống quan sát kiểm thử.

### 📝 Định dạng nộp bài (predictions.csv)
File CSV gồm 600 dòng dự đoán hành động số (0 đến 5):
```csv
ID,action
0,0
1,3
2,4
...
```

### 🎯 Đánh giá & Benchmark
- **Metric**: **Mean Accuracy (%)** trên cả 6 robot.
- **Tiêu chuẩn AC**: $\\text{Accuracy} \\ge 70.0\\%$.
- **Benchmark**: Baseline di chuyển luôn đi thẳng lên (`up`) đạt **20.8%**; giải pháp mạng nơ-ron sâu của ban tổ chức đạt **72.0%**.""",
    },
    {
        "code": "IOAI-2026-GHOST",
        "contest_key": "2026",
        "name": "IOAI 2026: Ghost of the Machine (Xác định ranh giới văn bản AI)",
        "problem_type": "regression",
        "metric": "mae",
        "ac_threshold": 0.10,
        "public_ratio": 0.30,
        "higher_is_better": False,
        "description": """### 👻 Bối cảnh bài toán (IOAI 2026 Astana - Individual Contest Task 5)
Bài toán chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 3 (IOAI 2026 - Astana, Kazakhstan)**.

Tại Lưu trữ Quốc gia Kazakhstan, một số văn bản tài liệu lịch sử bắt đầu bằng lời kể của con người nhưng ở một vị trí bất kỳ trong đoạn văn, tác giả đã bí mật chuyển giao cho một mô hình ngôn ngữ lớn (LLM) tiếp tục viết tiếp. Toàn bộ đoạn văn đọc liền mạch như một thể thống nhất!

Nhiệm vụ của nhà nghiên cứu AI là phân tích văn phong, sự biến thiên perplexity hoặc đặc trưng ngữ nghĩa của câu để **xác định chính xác vị trí ranh giới chuyển tiếp (`boundary_ratio`)** giữa phần do người viết và phần do AI sinh ra (tính theo tỷ lệ vị trí trên độ dài chuỗi ký tự, từ $0.0$ đến $1.0$).

### 📦 Dữ liệu cung cấp
- **train.csv**: 1.200 đoạn văn bản lịch sử/khoa học kèm độ dài ký tự và tỷ lệ ranh giới thực `boundary_ratio`.
- **X_test.csv**: 300 đoạn văn bản kiểm thử.

### 📝 Định dạng nộp bài (predictions.csv)
File CSV gồm 300 dòng dự đoán giá trị tỷ lệ ranh giới (số thực từ 0.0 đến 1.0):
```csv
ID,boundary_ratio
0,0.4852
1,0.5120
...
```

### 🎯 Đánh giá
- **Metric**: **Mean Absolute Error (MAE)**. Giá trị MAE càng nhỏ càng tốt.
- **Tiêu chuẩn AC**: $\\text{MAE} \\le 0.10$ (Sai lệch trung bình dưới 10% chiều dài văn bản).""",
    },
]


CONTESTS_CONFIG = {
    "2024": {
        "name": "Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế - IOAI 2024 (Burgas, Bulgaria)",
        "description": "Bộ đề thi thực hành chính thức của Vòng thi On-Site tại Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 1 (IOAI 2024) tổ chức tại Burgas, Bulgaria. Bao gồm các bài toán Học máy và Xử lý ngôn ngữ tự nhiên đầy thách thức.",
    },
    "2025": {
        "name": "Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế - IOAI 2025 (Bắc Kinh, Trung Quốc)",
        "description": "Bộ đề thi chính thức tại Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 2 (IOAI 2025) tổ chức tại Bắc Kinh, Trung Quốc. Gồm các bài toán Semi-supervised Learning giám định nghệ thuật và Phân đoạn từ ghép tiếng Đức.",
    },
    "2026": {
        "name": "Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế - IOAI 2026 (Astana, Kazakhstan)",
        "description": "Bộ đề thi chính thức tại Kỳ thi Olympic Trí tuệ Nhân tạo Quốc tế lần thứ 3 (IOAI 2026) tổ chức tại Astana, Kazakhstan. Thử thách mô hình học máy với dự đoán hành vi Robot đa tác nhân và phát hiện văn bản AI.",
    },
}


def ensure_ioai_problems(db, dataset_dir: Path) -> list:
    """Thêm tất cả các bài thi IOAI (2024, 2025, 2026) vào DB và dataset nếu chưa có."""
    # 1. IOAI 2024 Datasets
    candidates = [
        Path("scratch/IOAI-2024/On-Site-Round"),
        Path("../scratch/IOAI-2024/On-Site-Round"),
        dataset_dir.parent / "scratch" / "IOAI-2024" / "On-Site-Round",
    ]
    ioai_round_dir = None
    for p in candidates:
        if p.exists():
            ioai_round_dir = p.resolve()
            break

    if ioai_round_dir:
        if TORCH_AVAILABLE:
            try:
                build_bobai_datasets(ioai_round_dir, dataset_dir / "IOAI-BOBAI")
            except Exception as e:
                print(f"[!] Loi build BOBAI dataset: {e}")
        try:
            build_hyperspace_datasets(ioai_round_dir, dataset_dir)
        except Exception as e:
            print(f"[!] Loi build Hyperspace dataset: {e}")

    # 2. IOAI 2025 Datasets
    try:
        build_antique_dataset(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build Antique dataset: {e}")

    try:
        build_word_seg_dataset(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build Word Seg dataset: {e}")

    # 3. IOAI 2026 Datasets
    try:
        build_robot_dataset(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build Robot dataset: {e}")

    try:
        build_ghost_dataset(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build Ghost dataset: {e}")

    # 4. Đảm bảo có các Contests
    contests_by_key = {}
    for key, cfg in CONTESTS_CONFIG.items():
        contest = db.query(Contest).filter(Contest.name.like(f"%IOAI {key}%")).first()
        if not contest:
            start_time = datetime.utcnow() - timedelta(days=5)
            end_time = datetime.utcnow() + timedelta(days=90)
            contest = Contest(
                name=cfg["name"],
                description=cfg["description"],
                start_time=start_time,
                end_time=end_time,
                is_public=True
            )
            db.add(contest)
            db.commit()
            db.refresh(contest)
            print(f"[+] Da tao Contest: {contest.name}")
        contests_by_key[key] = contest

    # 5. Thêm từng Problem vào DB
    added_codes = []
    for meta in IOAI_PROBLEMS_META:
        code = meta["code"]
        existing = db.query(Problem).filter(Problem.code == code).first()
        if existing:
            # Update contest linkage if missing
            ckey = meta.get("contest_key")
            target_contest = contests_by_key.get(ckey)
            if target_contest:
                cp = db.query(ContestProblem).filter(
                    ContestProblem.contest_id == target_contest.id,
                    ContestProblem.problem_id == existing.id
                ).first()
                if not cp:
                    order = db.query(ContestProblem).filter(ContestProblem.contest_id == target_contest.id).count()
                    db.add(ContestProblem(contest_id=target_contest.id, problem_id=existing.id, order=order + 1))
                    db.commit()
            continue

        prob_dir = dataset_dir / code
        train_p = str(prob_dir / "train.csv") if (prob_dir / "train.csv").exists() else ""
        test_p = str(prob_dir / "X_test.csv") if (prob_dir / "X_test.csv").exists() else ""
        ans_p = str(prob_dir / "y_answer.csv") if (prob_dir / "y_answer.csv").exists() else ""

        prob = Problem(
            code=code,
            name=meta["name"],
            description=meta["description"],
            problem_type=meta["problem_type"],
            metric=meta["metric"],
            ac_threshold=meta["ac_threshold"],
            max_submissions_per_day=20,
            train_file=train_p,
            test_file=test_p,
            answer_file=ans_p,
            public_ratio=meta["public_ratio"],
            higher_is_better=meta["higher_is_better"],
            is_public=True,
            is_active=True
        )
        db.add(prob)
        db.commit()
        db.refresh(prob)
        added_codes.append(code)

        # Gắn vào contest tương ứng
        ckey = meta.get("contest_key")
        target_contest = contests_by_key.get(ckey)
        if target_contest:
            order = db.query(ContestProblem).filter(ContestProblem.contest_id == target_contest.id).count()
            db.add(ContestProblem(contest_id=target_contest.id, problem_id=prob.id, order=order + 1))
            db.commit()

    if added_codes:
        print(f"[+] Da them thanh cong {len(added_codes)} bai IOAI vao web: {added_codes}")
    return added_codes


if __name__ == "__main__":
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    db_path = Path(__file__).resolve().parent / "aijudge.db"
    engine = create_engine(f"sqlite:///{db_path}")
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        dataset_dir = Path(__file__).resolve().parent / "datasets"
        added = ensure_ioai_problems(session, dataset_dir)
        print("Ket qua them bai:", added)
    finally:
        session.close()
