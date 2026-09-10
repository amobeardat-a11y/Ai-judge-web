"""
AI Judge — Scorer Module (Pure Python + Sklearn Math Standards)
Hệ thống chấm điểm AI/ML độc lập, chuẩn xác 100%, hỗ trợ đa dạng cấu trúc file CSV nộp bài.
"""
import csv
import io
import math
import random
import hashlib
from typing import List, Tuple, Dict, Any, Optional


def _get_seed(submission_id: int, user_id: int) -> int:
    """Tạo seed deterministic từ submission_id + user_id."""
    key = f"{submission_id}:{user_id}"
    return int(hashlib.md5(key.encode("utf-8")).hexdigest(), 16) % (2**31)


def _detect_and_parse_csv(text: str) -> List[List[str]]:
    """
    Parse text thành danh sách các dòng, tự động nhận diện delimiter (dấu phẩy, chấm phẩy, tab).
    Bỏ qua các dòng trống hoàn toàn.
    """
    if not text or not text.strip():
        return []
    
    # Strip BOM if present
    cleaned = text.strip()
    if cleaned.startswith("\ufeff"):
        cleaned = cleaned[1:]

    # Sample snippet for sniffer
    sample = cleaned[:4096]
    delimiter = ","
    try:
        sniffer = csv.Sniffer()
        dialect = sniffer.sniff(sample, delimiters=",\t;|")
        delimiter = dialect.delimiter
    except Exception:
        if "\t" in sample and "," not in sample:
            delimiter = "\t"
        elif ";" in sample and "," not in sample:
            delimiter = ";"

    reader = csv.reader(io.StringIO(cleaned), delimiter=delimiter)
    rows = []
    for r in reader:
        # Strip all cells
        cleaned_row = [c.strip() for c in r]
        # Ignore completely empty rows
        if any(c != "" for c in cleaned_row):
            rows.append(cleaned_row)
    return rows


def _is_header_row(row: List[str], expected_len: Optional[int] = None) -> bool:
    """
    Kiểm tra xem dòng đầu tiên có phải là header (tiêu đề cột) hay không.
    Ví dụ: 'id', 'prediction', 'Survived', 'label', 'target', 'species', 'price', etc.
    """
    if not row:
        return False
    
    # Danh sách các từ khóa tiêu đề phổ biến
    common_headers = {
        "id", "index", "stt", "no", "passengerid", "row", "key",
        "label", "prediction", "pred", "output", "result", "target",
        "survived", "species", "outcome", "medv", "price", "price_billion",
        "is_fraud", "sentiment", "class", "category", "value", "y", "y_true", "y_pred"
    }

    # Nếu bất kỳ ô nào trong dòng đầu chứa từ khóa tiêu đề (không phân biệt hoa thường)
    for cell in row:
        c_lower = cell.lower().replace("_", "").replace("-", "").strip()
        if c_lower in common_headers:
            return True

    # Nếu tất cả các ô trong dòng đầu không thể ép kiểu sang float, nhưng các dòng sau là số -> khả năng cao là header
    all_non_numeric = True
    for cell in row:
        try:
            float(cell)
            all_non_numeric = False
            break
        except ValueError:
            pass

    return all_non_numeric


def extract_prediction_values(rows: List[List[str]]) -> Tuple[List[str], Optional[str]]:
    """
    Trích xuất cột giá trị dự đoán từ ma trận CSV.
    Hỗ trợ:
      - File 1 cột: `1\n0\n1` hoặc `prediction\n1\n0`
      - File 2 cột: `id,prediction\n0,1\n1,0` (Kaggle format)
      - File nhiều cột: tìm cột target hoặc lấy cột cuối cùng/cột sau ID.
    Trả về (danh sách giá trị, thông báo lỗi cấu trúc nếu có).
    """
    if not rows:
        return [], "File bài nộp bị rỗng."

    has_header = _is_header_row(rows[0])
    header = rows[0] if has_header else None
    data_rows = rows[1:] if has_header else rows

    if not data_rows:
        return [], "File chỉ có dòng tiêu đề (header) mà không có dữ liệu dự đoán."

    # Xác định số cột
    first_row_len = len(data_rows[0])
    
    # Tìm index của cột dự đoán
    target_col_idx = 0
    if header and len(header) >= 2:
        # Tìm cột không phải ID
        id_names = {"id", "index", "stt", "no", "passengerid", "row"}
        pred_candidates = []
        for idx, col_name in enumerate(header):
            if col_name.lower() not in id_names:
                pred_candidates.append(idx)
        if pred_candidates:
            # Chọn cột candidate đầu tiên (thường là cột 1 trong `id,target`)
            target_col_idx = pred_candidates[0]
        else:
            target_col_idx = len(header) - 1
    elif first_row_len == 2:
        # Kaggle standard format: cột 0 là ID, cột 1 là Prediction
        target_col_idx = 1
    elif first_row_len > 2:
        # Nếu nhiều hơn 2 cột mà không có header rõ ràng, lấy cột cuối cùng
        target_col_idx = first_row_len - 1

    # Trích xuất và kiểm tra từng dòng
    predictions: List[str] = []
    for row_num, row in enumerate(data_rows, start=(2 if has_header else 1)):
        if target_col_idx >= len(row):
            return [], f"Lỗi cấu trúc tại dòng {row_num}: Dòng này thiếu cột dữ liệu (có {len(row)} cột, cần ít nhất {target_col_idx + 1} cột)."
        
        val = row[target_col_idx].strip()
        # Kiểm tra giá trị rỗng hoặc NaN
        if val == "" or val.lower() in ("nan", "null", "none", "na", "#n/a"):
            return [], f"Lỗi dữ liệu tại dòng {row_num}: Giá trị dự đoán bị rỗng hoặc là NaN/Null. Vui lòng kiểm tra lại."
        
        predictions.append(val)

    return predictions, None


def extract_ground_truth_values(rows: List[List[str]]) -> List[str]:
    """Trích xuất đáp án chuẩn (ground truth) từ file đáp án của hệ thống."""
    if not rows:
        return []
    has_header = _is_header_row(rows[0])
    data_rows = rows[1:] if has_header else rows
    
    # Lấy cột cuối hoặc cột duy nhất
    truth = []
    for r in data_rows:
        if r:
            truth.append(r[-1].strip())
    return truth


def _get_public_indices(n_total: int, public_ratio: float, seed: int) -> List[int]:
    """Lấy indices cho public subset (fixed per seed)."""
    rng = random.Random(seed)
    indices = list(range(n_total))
    rng.shuffle(indices)
    n_public = max(1, int(n_total * public_ratio))
    return sorted(indices[:n_public])


def _get_private_indices(n_total: int, public_ratio: float, seed: int) -> List[int]:
    """Lấy indices cho private subset (complement of public)."""
    public = set(_get_public_indices(n_total, public_ratio, seed))
    return sorted(i for i in range(n_total) if i not in public)


# ─────────────────────────────────────────────────────────────────────────────
# Pure Python Metric Functions (Chuẩn xác 100% theo Scikit-Learn)
# ─────────────────────────────────────────────────────────────────────────────

def accuracy(preds: List[str], truth: List[str]) -> float:
    if not preds or len(preds) != len(truth):
        return 0.0
    correct = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == str(g).strip().lower())
    return correct / len(truth)


def _calc_class_f1(preds: List[str], truth: List[str], cls: str) -> Tuple[float, int]:
    """Tính F1 cho 1 lớp cụ thể và trả về (f1, support)."""
    cls = str(cls).strip().lower()
    tp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == cls and str(g).strip().lower() == cls)
    fp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == cls and str(g).strip().lower() != cls)
    fn = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() != cls and str(g).strip().lower() == cls)
    support = sum(1 for g in truth if str(g).strip().lower() == cls)
    denom = (2 * tp + fp + fn)
    f1 = (2.0 * tp / denom) if denom > 0 else 0.0
    return f1, support


def f1_macro(preds: List[str], truth: List[str]) -> float:
    if not preds or len(preds) != len(truth):
        return 0.0
    classes = sorted(list(set(str(g).strip().lower() for g in truth) | set(str(p).strip().lower() for p in preds)))
    if not classes:
        return 0.0
    f1_sum = sum(_calc_class_f1(preds, truth, c)[0] for c in classes)
    return f1_sum / len(classes)


def f1_binary(preds: List[str], truth: List[str]) -> float:
    if not preds or len(preds) != len(truth):
        return 0.0
    pos = "1" if "1" in [str(g).strip() for g in truth] else str(truth[0]).strip().lower()
    return _calc_class_f1(preds, truth, pos)[0]


def f1_weighted(preds: List[str], truth: List[str]) -> float:
    if not preds or len(preds) != len(truth):
        return 0.0
    classes = sorted(list(set(str(g).strip().lower() for g in truth)))
    total_n = len(truth)
    if total_n == 0:
        return 0.0
    weighted_f1 = 0.0
    for c in classes:
        f1, support = _calc_class_f1(preds, truth, c)
        weighted_f1 += f1 * (support / total_n)
    return weighted_f1


def rmse(preds: List[str], truth: List[str]) -> float:
    p = [float(x) for x in preds]
    t = [float(x) for x in truth]
    if not p or len(p) != len(t):
        return float("inf")
    mse = sum((pi - ti) ** 2 for pi, ti in zip(p, t)) / len(p)
    return math.sqrt(mse)


def mae(preds: List[str], truth: List[str]) -> float:
    p = [float(x) for x in preds]
    t = [float(x) for x in truth]
    if not p or len(p) != len(t):
        return float("inf")
    return sum(abs(pi - ti) for pi, ti in zip(p, t)) / len(p)


def auc_roc(preds: List[str], truth: List[str]) -> float:
    """Tính AUC-ROC chuẩn xác bằng Mann-Whitney U rank statistic."""
    scores = [float(x) for x in preds]
    labels = [int(float(x) >= 0.5) if x.replace(".", "", 1).isdigit() else (1 if str(x).lower() in ("1", "true", "yes", "positive") else 0) for x in truth]
    
    pos_count = sum(labels)
    neg_count = len(labels) - pos_count
    if pos_count == 0 or neg_count == 0:
        return 0.5

    paired = sorted(zip(scores, labels), key=lambda x: x[0])
    ranks = [0.0] * len(paired)
    i = 0
    while i < len(paired):
        j = i
        while j < len(paired) and paired[j][0] == paired[i][0]:
            j += 1
        avg_rank = (i + 1 + j) / 2.0
        for k in range(i, j):
            ranks[k] = avg_rank
        i = j

    sum_pos_ranks = sum(r for r, (_, l) in zip(ranks, paired) if l == 1)
    auc = (sum_pos_ranks - pos_count * (pos_count + 1) / 2.0) / (pos_count * neg_count)
    return float(auc)


# Metric Registry: (function, higher_is_better, max_val)
METRICS: Dict[str, Tuple[Any, bool, Any]] = {
    "accuracy":    (accuracy,    True,  1.0),
    "f1":          (f1_macro,    True,  1.0),
    "f1_macro":    (f1_macro,    True,  1.0),
    "f1_binary":   (f1_binary,   True,  1.0),
    "f1_weighted": (f1_weighted, True,  1.0),
    "rmse":        (rmse,        False, None),
    "mae":         (mae,         False, None),
    "auc":         (auc_roc,     True,  1.0),
    "auc_roc":     (auc_roc,     True,  1.0),
}


# ─────────────────────────────────────────────────────────────────────────────
# Main Scoring Function
# ─────────────────────────────────────────────────────────────────────────────

def score_submission(
    submission_text: str,
    answer_text: str,
    metric: str,
    public_ratio: float,
    submission_id: int,
    user_id: int,
) -> dict:
    """
    Chấm 1 bài nộp với quy trình kiểm tra cấu trúc chặt chẽ và thông báo lỗi rõ ràng.
    """
    try:
        # 1. Parse CSV ground truth và submission
        sub_rows = _detect_and_parse_csv(submission_text)
        ans_rows = _detect_and_parse_csv(answer_text)

        if not sub_rows:
            return {"status": "error", "error": "File bài nộp bị rỗng hoặc không chứa dữ liệu.", "public_score": None}

        if not ans_rows:
            return {"status": "error", "error": "Lỗi hệ thống: File đáp án của bài tập chưa được cấu hình.", "public_score": None}

        # 2. Extract ground truth
        truth = extract_ground_truth_values(ans_rows)
        if not truth:
            return {"status": "error", "error": "Lỗi hệ thống: Không thể đọc dữ liệu từ file đáp án.", "public_score": None}

        # 3. Extract user predictions
        preds, parse_error = extract_prediction_values(sub_rows)
        if parse_error:
            return {"status": "error", "error": parse_error, "public_score": None}

        # 4. Kiểm tra số lượng dòng (Row count mismatch)
        n_sub = len(preds)
        n_truth = len(truth)
        if n_sub != n_truth:
            return {
                "status": "error",
                "error": f"Số dòng không khớp: File nộp có {n_sub} dòng dự đoán, trong khi tập kiểm thử yêu cầu chính xác {n_truth} dòng.",
                "public_score": None
            }

        # 5. Kiểm tra kiểu dữ liệu cho bài toán Regression / AUC
        metric_key = metric.lower().replace("-", "_").replace(" ", "_")
        if metric_key in ("rmse", "mae", "auc", "auc_roc"):
            for idx, val in enumerate(preds, start=1):
                try:
                    float(val)
                except ValueError:
                    return {
                        "status": "error",
                        "error": f"Lỗi kiểu dữ liệu tại dòng {idx}: Metric '{metric.upper()}' yêu cầu giá trị số thực (float/int), nhưng phát hiện giá trị không hợp lệ '{val}'.",
                        "public_score": None
                    }

        # 6. Chia tập Public (30%) & Private (70%)
        n_total = n_truth
        seed = _get_seed(submission_id, user_id)

        pub_idx  = _get_public_indices(n_total, public_ratio, seed)
        priv_idx = _get_private_indices(n_total, public_ratio, seed)

        pub_preds  = [preds[i] for i in pub_idx]
        pub_truth  = [truth[i] for i in pub_idx]
        priv_preds = [preds[i] for i in priv_idx]
        priv_truth = [truth[i] for i in priv_idx]

        # 7. Tính toán metric
        fn, higher_is_better, _ = METRICS.get(metric_key, (accuracy, True, 1.0))

        pub_score  = fn(pub_preds, pub_truth)
        priv_score = fn(priv_preds, priv_truth)

        return {
            "public_score":  round(pub_score, 6),
            "private_score": round(priv_score, 6),
            "status": "ok",
            "error": None,
            "n_total": n_total,
            "n_public": len(pub_idx),
            "higher_is_better": higher_is_better,
        }

    except Exception as e:
        return {"status": "error", "error": f"Lỗi trong quá trình chấm điểm: {str(e)}", "public_score": None}


def determine_verdict(
    public_score: float,
    metric: str,
    ac_threshold: float,
) -> str:
    """Xác định đánh giá trạng thái hoàn thành."""
    metric_key = metric.lower().replace("-", "_").replace(" ", "_")
    _, higher_is_better, _ = METRICS.get(metric_key, (None, True, None))

    if higher_is_better:
        if public_score >= 0.80:
            return "high"
        elif public_score >= 0.50:
            return "medium"
        else:
            return "low"
    else:
        # Lower is better (RMSE/MAE)
        if public_score <= 3.0:
            return "high"
        elif public_score <= 6.0:
            return "medium"
        else:
            return "low"
