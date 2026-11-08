"""
AI Judge — Scorer Module (Pure Python + Sklearn Math Standards)
Hệ thống chấm điểm AI/ML độc lập, chuẩn xác 100%, hỗ trợ đa dạng cấu trúc file CSV nộp bài.
"""
import csv
import io
import math
import random
import hashlib
import ast
import unicodedata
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


def _is_float(val: str) -> bool:
    try:
        float(val)
        return True
    except (ValueError, TypeError):
        return False


COMMON_METADATA_HEADERS = {
    "id", "index", "stt", "no", "passengerid", "row", "row_id", "rowid", "key",
    "prediction", "predictions", "pred", "preds", "output", "result",
    "target", "targets", "label", "labels", "y", "y_true", "y_pred",
    "query_id", "queryid", "image_filename", "imagefilename", "image_id", "imageid",
    "filename", "sample_id", "sampleid", "file"
}

COMMON_TARGET_HEADERS = {
    "survived", "species", "outcome", "medv", "price", "price_billion",
    "is_fraud", "sentiment", "class", "category", "value", "charges",
    "stroke", "churn", "medhouseval", "diagnosis", "exited", "bmi",
    "salary", "sales", "revenue", "loss", "cost", "total", "score",
    "position", "pieces_order", "winter_id", "valence", "ban_dich", "tieng_viet"
}

ALL_COMMON_HEADERS = COMMON_METADATA_HEADERS | COMMON_TARGET_HEADERS


def _detect_header(rows: List[List[str]], expected_len: Optional[int] = None) -> bool:
    """
    Kiểm tra xem dòng đầu tiên có phải là header (tiêu đề cột) hay không.
    Thông minh nhận biết dựa trên số dòng mong đợi và kiểu dữ liệu.
    """
    if not rows:
        return False

    n_rows = len(rows)
    row0 = rows[0]

    # Nếu biết trước số dòng mong đợi:
    if expected_len is not None:
        if n_rows == expected_len + 1:
            # Chỉ bỏ dòng đầu khi có bằng chứng đó thực sự là header. Trước đây
            # mọi file dư đúng 1 prediction đều bị âm thầm bỏ dòng đầu và chấp nhận.
            r0_raw = [c.lower().strip() for c in row0]
            normalized_headers = {h.replace("_", "").replace("-", "") for h in ALL_COMMON_HEADERS}
            if any(
                c in ALL_COMMON_HEADERS or c.replace("_", "").replace("-", "") in normalized_headers
                for c in r0_raw
            ):
                return True
            if len(rows) > 1:
                row1 = rows[1]
                if not all(_is_float(c) for c in row0) and all(_is_float(c) for c in row1):
                    return True
            return False
        if n_rows == expected_len:
            # Số dòng khớp chính xác -> Thông thường dòng đầu là data
            # Chỉ coi là header nếu có 2 cột trở lên và chứa ID/Index rõ ràng
            if len(row0) >= 2:
                r0_lower = [c.lower().replace("_", "").replace("-", "").strip() for c in row0]
                if any(c in {"id", "passengerid", "stt", "index", "row"} for c in r0_lower):
                    return True
            return False

    # Nếu không truyền expected_len:
    r0_lower = [c.lower().replace("_", "").replace("-", "").strip() for c in row0]

    # Nếu dòng đầu có cột ID/Index hoặc từ khóa metadata thuần túy
    if any(c in COMMON_METADATA_HEADERS or c.endswith("id") or "filename" in c for c in r0_lower):
        return True

    if len(rows) > 1:
        row1 = rows[1]
        r0_numeric = all(_is_float(c) for c in row0)
        r1_numeric = all(_is_float(c) for c in row1)
        # Dòng 0 là chữ, dòng 1 là số -> Chắc chắn dòng 0 là header
        if not r0_numeric and r1_numeric:
            return True

        # Cả dòng 0 và dòng 1 đều là chữ:
        # Kiểm tra xem cell ở dòng 0 có nằm trong COMMON_TARGET_HEADERS
        # VÀ cell đó không xuất hiện lặp lại trong các dòng dữ liệu tiếp theo
        for col_idx, cell_str in enumerate(r0_lower):
            if cell_str in COMMON_TARGET_HEADERS:
                # Kiểm tra 5 dòng tiếp theo
                next_vals = [rows[i][col_idx].lower().strip() for i in range(1, min(6, len(rows))) if col_idx < len(rows[i])]
                if cell_str not in next_vals:
                    return True

    return False


def extract_prediction_values(
    rows: List[List[str]],
    expected_len: Optional[int] = None
) -> Tuple[List[str], Optional[str]]:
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

    has_header = _detect_header(rows, expected_len)
    header = rows[0] if has_header else None
    data_rows = rows[1:] if has_header else rows

    if not data_rows:
        return [], "File chỉ có dòng tiêu đề (header) mà không có dữ liệu dự đoán."

    # Xác định số cột
    first_row_len = len(data_rows[0])
    
    # Tìm index của cột dự đoán
    target_col_idx = 0
    if header and len(header) >= 2:
        def _is_id_column(col_str: str) -> bool:
            c = col_str.lower().strip()
            c_clean = c.replace("_", "").replace("-", "")
            id_keywords = {
                "id", "index", "stt", "no", "passengerid", "row", "rowid", "key",
                "queryid", "sampleid", "imageid", "filename", "imagefilename", "image", "file"
            }
            return (
                c_clean in id_keywords
                or c.endswith("_id")
                or (c_clean.endswith("id") and not c_clean.endswith("valid"))
                or "filename" in c
            )

        pred_candidates = []
        for idx, col_name in enumerate(header):
            if not _is_id_column(col_name):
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
    has_header = _detect_header(rows)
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
    if n_total <= 1:
        return indices
    # Luôn chừa ít nhất 1 dòng cho private split.
    n_public = max(1, min(n_total - 1, int(n_total * public_ratio)))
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
    norm_truth = [unicodedata.normalize('NFC', str(g)).strip().lower() for g in truth]
    norm_preds = [unicodedata.normalize('NFC', str(p)).strip().lower() for p in preds]
    classes = sorted(list(set(norm_truth) | set(norm_preds)))
    if not classes:
        return 0.0
    f1_sum = sum(_calc_class_f1(norm_preds, norm_truth, c)[0] for c in classes)
    return f1_sum / len(classes)


def f1_binary(preds: List[str], truth: List[str]) -> float:
    if not preds or len(preds) != len(truth):
        return 0.0
    norm_truth = [unicodedata.normalize('NFC', str(g)).strip().lower() for g in truth]
    norm_preds = [unicodedata.normalize('NFC', str(p)).strip().lower() for p in preds]
    pos = "1" if "1" in norm_truth else norm_truth[0]
    return _calc_class_f1(norm_preds, norm_truth, pos)[0]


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
    try:
        scores = [float(x) for x in preds]
    except ValueError:
        return 0.0

    # Determine unique classes
    unique_labels = sorted(list(set(str(x).strip() for x in truth)))
    if len(unique_labels) < 2:
        return 0.5
    elif len(unique_labels) == 2:
        pos_candidates = {"1", "true", "yes", "positive", "m", "malignant", "stroke", "churn", "exited", "survived"}
        if unique_labels[0].lower() in pos_candidates and unique_labels[1].lower() not in pos_candidates:
            pos_label = unique_labels[0]
        else:
            pos_label = unique_labels[1]
        labels = [1 if str(x).strip() == pos_label else 0 for x in truth]
    else:
        # Fallback to numeric >= 0.5
        labels = []
        for x in truth:
            try:
                labels.append(int(float(x) >= 0.5))
            except ValueError:
                labels.append(1 if str(x).lower() in ("1", "true", "yes", "positive") else 0)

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


def r2_score(preds: List[str], truth: List[str]) -> float:
    """Hệ số xác định R² (Coefficient of Determination) cho bài toán Regression."""
    try:
        p = [float(x) for x in preds]
        t = [float(x) for x in truth]
    except (ValueError, TypeError):
        return 0.0
    if not p or len(p) != len(t):
        return 0.0
    mean_t = sum(t) / len(t)
    ss_tot = sum((ti - mean_t) ** 2 for ti in t)
    ss_res = sum((ti - pi) ** 2 for pi, ti in zip(p, t))
    if ss_tot == 0.0:
        return 1.0 if ss_res == 0.0 else 0.0
    return float(1.0 - (ss_res / ss_tot))


def rmsle(preds: List[str], truth: List[str]) -> float:
    """Root Mean Squared Logarithmic Error (chuẩn Kaggle cho dự đoán giá, doanh số)."""
    try:
        p = [max(0.0, float(x)) for x in preds]
        t = [max(0.0, float(x)) for x in truth]
    except (ValueError, TypeError):
        return float("inf")
    if not p or len(p) != len(t):
        return float("inf")
    msle = sum((math.log(pi + 1.0) - math.log(ti + 1.0)) ** 2 for pi, ti in zip(p, t)) / len(p)
    return math.sqrt(msle)


def mape(preds: List[str], truth: List[str]) -> float:
    """Mean Absolute Percentage Error (%) cho bài toán chuỗi thời gian, dự báo kinh tế."""
    try:
        p = [float(x) for x in preds]
        t = [float(x) for x in truth]
    except (ValueError, TypeError):
        return float("inf")
    if not p or len(p) != len(t):
        return float("inf")
    eps = 1e-8
    err = sum(abs((ti - pi) / (ti if abs(ti) > eps else eps)) for pi, ti in zip(p, t)) / len(p)
    return float(err * 100.0)


def log_loss(preds: List[str], truth: List[str]) -> float:
    """Logarithmic Loss / Binary Cross-Entropy cho dự đoán xác suất."""
    try:
        p = [float(x) for x in preds]
    except (ValueError, TypeError):
        return float("inf")
    if not p or len(p) != len(truth):
        return float("inf")

    unique_labels = sorted(list(set(str(x).strip() for x in truth)))
    if len(unique_labels) == 2:
        pos_candidates = {"1", "true", "yes", "positive", "m", "malignant", "stroke", "churn", "exited", "survived"}
        if unique_labels[0].lower() in pos_candidates and unique_labels[1].lower() not in pos_candidates:
            pos_label = unique_labels[0]
        else:
            pos_label = unique_labels[1]
        t = [1.0 if str(x).strip() == pos_label else 0.0 for x in truth]
    else:
        t = []
        for x in truth:
            try:
                t.append(1.0 if float(x) >= 0.5 else 0.0)
            except ValueError:
                t.append(1.0 if str(x).lower() in ("1", "true", "yes", "positive") else 0.0)

    eps = 1e-15
    loss = 0.0
    for pi, ti in zip(p, t):
        prob = min(max(pi, eps), 1.0 - eps)
        loss -= (ti * math.log(prob) + (1.0 - ti) * math.log(1.0 - prob))
    return float(loss / len(p))


def precision_macro(preds: List[str], truth: List[str]) -> float:
    """Precision Macro: Độ chuẩn xác trung bình trên các lớp."""
    if not preds or len(preds) != len(truth):
        return 0.0
    classes = sorted(list(set(str(g).strip().lower() for g in truth) | set(str(p).strip().lower() for p in preds)))
    if not classes:
        return 0.0
    prec_list = []
    for c in classes:
        tp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == c and str(g).strip().lower() == c)
        fp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == c and str(g).strip().lower() != c)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        prec_list.append(prec)
    return sum(prec_list) / len(prec_list)


def recall_macro(preds: List[str], truth: List[str]) -> float:
    """Recall Macro: Độ nhạy trung bình trên các lớp (quan trọng trong y tế, gian lận)."""
    if not preds or len(preds) != len(truth):
        return 0.0
    classes = sorted(list(set(str(g).strip().lower() for g in truth)))
    if not classes:
        return 0.0
    rec_list = []
    for c in classes:
        tp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == c and str(g).strip().lower() == c)
        fn = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() != c and str(g).strip().lower() == c)
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        rec_list.append(rec)
    return sum(rec_list) / len(rec_list)


def mcc_score(preds: List[str], truth: List[str]) -> float:
    """Matthews Correlation Coefficient: Đánh giá tối ưu cho dữ liệu mất cân bằng nhãn."""
    if not preds or len(preds) != len(truth):
        return 0.0
    unique_labels = sorted(list(set(str(x).strip().lower() for x in truth)))
    pos = "1" if "1" in unique_labels else (unique_labels[0] if unique_labels else "1")

    tp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == pos and str(g).strip().lower() == pos)
    tn = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() != pos and str(g).strip().lower() != pos)
    fp = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() == pos and str(g).strip().lower() != pos)
    fn = sum(1 for p, g in zip(preds, truth) if str(p).strip().lower() != pos and str(g).strip().lower() == pos)

    num = (tp * tn) - (fp * fn)
    den = math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
    if den == 0.0:
        return 0.0
    return float(num / den)


def balanced_accuracy(preds: List[str], truth: List[str]) -> float:
    """Balanced Accuracy: Trung bình cộng Recall trên từng lớp."""
    return recall_macro(preds, truth)


def smape(preds: List[str], truth: List[str]) -> float:
    """Symmetric Mean Absolute Percentage Error (%) — chuẩn cho dự báo chuỗi thời gian.
    Đối xứng, chặn trong khoảng [0, 200], ổn định hơn MAPE khi giá trị thật gần 0."""
    try:
        p = [float(x) for x in preds]
        t = [float(x) for x in truth]
    except (ValueError, TypeError):
        return float("inf")
    if not p or len(p) != len(t):
        return float("inf")
    eps = 1e-8
    total = 0.0
    for pi, ti in zip(p, t):
        denom = (abs(ti) + abs(pi)) / 2.0
        total += abs(pi - ti) / (denom if denom > eps else eps)
    return float((total / len(p)) * 100.0)


def quadratic_weighted_kappa(preds: List[str], truth: List[str]) -> float:
    """Quadratic Weighted Kappa (QWK) — chuẩn Kaggle cho bài toán phân loại thứ bậc (ordinal).
    Phạt nặng các dự đoán sai lệch xa nhãn thật. Giá trị trong [-1, 1], càng cao càng tốt."""
    if not preds or len(preds) != len(truth):
        return 0.0
    try:
        p = [int(round(float(x))) for x in preds]
        t = [int(round(float(x))) for x in truth]
    except (ValueError, TypeError):
        return 0.0

    labels = sorted(set(p) | set(t))
    if len(labels) < 2:
        return 1.0 if p == t else 0.0
    idx = {lab: i for i, lab in enumerate(labels)}
    k = len(labels)
    n = len(t)

    # Ma trận nhầm lẫn quan sát O
    O = [[0.0] * k for _ in range(k)]
    for pi, ti in zip(p, t):
        O[idx[ti]][idx[pi]] += 1.0

    # Trọng số bậc hai W
    W = [[((i - j) ** 2) / ((k - 1) ** 2) for j in range(k)] for i in range(k)]

    # Ma trận kỳ vọng E từ phân phối biên
    row_marg = [sum(O[i]) for i in range(k)]
    col_marg = [sum(O[i][j] for i in range(k)) for j in range(k)]
    E = [[(row_marg[i] * col_marg[j]) / n for j in range(k)] for i in range(k)]

    num = sum(W[i][j] * O[i][j] for i in range(k) for j in range(k))
    den = sum(W[i][j] * E[i][j] for i in range(k) for j in range(k))
    if den == 0.0:
        return 1.0
    return float(1.0 - num / den)


def bleu_1(preds: List[str], truth: List[str]) -> float:
    """Unigram BLEU score cho bài toán dịch máy và sinh văn bản tự nhiên (NLP)."""
    if not preds or len(preds) != len(truth):
        return 0.0
    scores = []
    for p, g in zip(preds, truth):
        p_tokens = str(p).strip().lower().split()
        g_tokens = str(g).strip().lower().split()
        if not p_tokens or not g_tokens:
            scores.append(1.0 if p_tokens == g_tokens else 0.0)
            continue
        matches = sum(1 for tok in p_tokens if tok in g_tokens)
        prec = matches / len(p_tokens)
        bp = 1.0 if len(p_tokens) >= len(g_tokens) else math.exp(1.0 - len(g_tokens) / len(p_tokens))
        scores.append(bp * prec)
    return sum(scores) / len(scores) if scores else 0.0


def token_f1(preds: List[str], truth: List[str]) -> float:
    """Token-level F1 Score (chuẩn SQuAD benchmark) cho Question Answering / NLP."""
    if not preds or len(preds) != len(truth):
        return 0.0
    f1_list = []
    for p, g in zip(preds, truth):
        p_clean = unicodedata.normalize('NFC', str(p)).strip().lower()
        g_clean = unicodedata.normalize('NFC', str(g)).strip().lower()
        p_tokens = p_clean.split()
        g_tokens = g_clean.split()
        if not p_tokens or not g_tokens:
            f1_list.append(1.0 if p_tokens == g_tokens else 0.0)
            continue
        common = set(p_tokens) & set(g_tokens)
        if not common:
            f1_list.append(0.0)
            continue
        num_same = sum(min(p_tokens.count(tok), g_tokens.count(tok)) for tok in common)
        prec = num_same / len(p_tokens)
        rec = num_same / len(g_tokens)
        f1 = (2.0 * prec * rec) / (prec + rec) if (prec + rec) > 0 else 0.0
        f1_list.append(f1)
    return sum(f1_list) / len(f1_list) if f1_list else 0.0


# ─── Speech-to-Text & NLP Distance Metrics ──────────────────────────────────
def _levenshtein_distance(seq1: list, seq2: list) -> int:
    """Khoảng cách Levenshtein giữa hai dãy (từ hoặc ký tự)."""
    m, n = len(seq1), len(seq2)
    if m == 0:
        return n
    if n == 0:
        return m
    dp = list(range(n + 1))
    for i in range(1, m + 1):
        prev = dp[0]
        dp[0] = i
        for j in range(1, n + 1):
            temp = dp[j]
            if seq1[i - 1] == seq2[j - 1]:
                dp[j] = prev
            else:
                dp[j] = 1 + min(prev, dp[j], dp[j - 1])
            prev = temp
    return dp[n]


def wer(preds: List[str], truth: List[str]) -> float:
    """Word Error Rate (WER) cho Speech-to-Text và nhận diện giọng nói (ASR).
    Càng thấp càng tốt (0.0 là hoàn hảo).
    """
    if not preds or len(preds) != len(truth):
        return 1.0
    rates = []
    for p, g in zip(preds, truth):
        p_words = str(p).strip().lower().split()
        g_words = str(g).strip().lower().split()
        if not g_words:
            rates.append(0.0 if not p_words else 1.0)
            continue
        dist = _levenshtein_distance(p_words, g_words)
        rates.append(dist / len(g_words))
    return float(sum(rates) / len(rates)) if rates else 0.0


def cer(preds: List[str], truth: List[str]) -> float:
    """Character Error Rate (CER) cho OCR và Speech-to-Text.
    Càng thấp càng tốt (0.0 là hoàn hảo).
    """
    if not preds or len(preds) != len(truth):
        return 1.0
    rates = []
    for p, g in zip(preds, truth):
        p_chars = list(str(p).strip().lower())
        g_chars = list(str(g).strip().lower())
        if not g_chars:
            rates.append(0.0 if not p_chars else 1.0)
            continue
        dist = _levenshtein_distance(p_chars, g_chars)
        rates.append(dist / len(g_chars))
    return float(sum(rates) / len(rates)) if rates else 0.0


# ─── Computer Vision: Image Segmentation (RLE) ──────────────────────────────
def _parse_rle(rle_str: str) -> List[Tuple[int, int]]:
    """Parse Run-Length Encoding string thành danh sách sorted intervals (start, end).
    Ví dụ: '1 3 10 5' -> [(1, 3), (10, 14)].
    """
    s = str(rle_str).strip()
    if not s or s.lower() in ("nan", "none", "null", ""):
        return []
    parts = s.split()
    if len(parts) % 2 != 0:
        parts = parts[:len(parts) - 1]
    intervals = []
    for i in range(0, len(parts), 2):
        try:
            start = int(float(parts[i]))
            length = int(float(parts[i + 1]))
            if length > 0:
                intervals.append((start, start + length - 1))
        except (ValueError, TypeError):
            continue
    intervals.sort(key=lambda x: x[0])
    merged: List[Tuple[int, int]] = []
    for start, end in intervals:
        if not merged or start > merged[-1][1]:
            merged.append((start, end))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
    return merged


def _interval_intersection(list1: List[Tuple[int, int]], list2: List[Tuple[int, int]]) -> int:
    """Tính số điểm ảnh giao giữa hai tập khoảng RLE trong O(N + M)."""
    i = 0
    j = 0
    total_inter = 0
    while i < len(list1) and j < len(list2):
        s1, e1 = list1[i]
        s2, e2 = list2[j]
        overlap = max(0, min(e1, e2) - max(s1, s2) + 1)
        total_inter += overlap
        if e1 < e2:
            i += 1
        else:
            j += 1
    return total_inter


def rle_dice(preds: List[str], truth: List[str]) -> float:
    """Dice Coefficient cho Image Segmentation chuẩn Kaggle (dùng mã hóa RLE).
    Dice = 2 * |P ∩ G| / (|P| + |G|). Giá trị thuộc [0.0, 1.0].
    """
    if not preds or len(preds) != len(truth):
        return 0.0
    scores = []
    for p, g in zip(preds, truth):
        p_ints = _parse_rle(p)
        g_ints = _parse_rle(g)
        p_len = sum(e - s + 1 for s, e in p_ints)
        g_len = sum(e - s + 1 for s, e in g_ints)
        if p_len == 0 and g_len == 0:
            scores.append(1.0)
            continue
        if p_len == 0 or g_len == 0:
            scores.append(0.0)
            continue
        inter = _interval_intersection(p_ints, g_ints)
        dice = (2.0 * inter) / (p_len + g_len)
        scores.append(dice)
    return float(sum(scores) / len(scores)) if scores else 0.0


def rle_iou(preds: List[str], truth: List[str]) -> float:
    """IoU / Jaccard Index cho Image Segmentation (dùng mã hóa RLE).
    IoU = |P ∩ G| / |P ∪ G|. Giá trị thuộc [0.0, 1.0].
    """
    if not preds or len(preds) != len(truth):
        return 0.0
    scores = []
    for p, g in zip(preds, truth):
        p_ints = _parse_rle(p)
        g_ints = _parse_rle(g)
        p_len = sum(e - s + 1 for s, e in p_ints)
        g_len = sum(e - s + 1 for s, e in g_ints)
        if p_len == 0 and g_len == 0:
            scores.append(1.0)
            continue
        if p_len == 0 or g_len == 0:
            scores.append(0.0)
            continue
        inter = _interval_intersection(p_ints, g_ints)
        union = p_len + g_len - inter
        scores.append(inter / union if union > 0 else 0.0)
    return float(sum(scores) / len(scores)) if scores else 0.0


# ─── Computer Vision: Object Detection (Bounding Boxes) ─────────────────────
def _parse_boxes(box_str: str) -> List[Tuple[float, float, float, float, float]]:
    """Parse bounding boxes từ chuỗi.
    Mỗi box trả về tuple (confidence, xmin, ymin, xmax, ymax).
    Hỗ trợ cả format 5 số (conf xmin ymin xmax ymax) và 4 số (xmin ymin xmax ymax, conf default 1.0).
    """
    s = str(box_str).strip()
    if not s or s.lower() in ("nan", "none", "null", ""):
        return []
    tokens = s.split()
    numbers = []
    for t in tokens:
        try:
            numbers.append(float(t))
        except (ValueError, TypeError):
            continue
    boxes = []
    if len(numbers) % 5 == 0 and len(numbers) >= 5:
        for i in range(0, len(numbers), 5):
            conf, x1, y1, x2, y2 = numbers[i:i+5]
            boxes.append((conf, min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2)))
    elif len(numbers) % 4 == 0 and len(numbers) >= 4:
        for i in range(0, len(numbers), 4):
            x1, y1, x2, y2 = numbers[i:i+4]
            boxes.append((1.0, min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2)))
    return boxes


def _box_iou(b1: Tuple[float, float, float, float, float], b2: Tuple[float, float, float, float, float]) -> float:
    """Tính Intersection over Union (IoU) giữa 2 bounding boxes."""
    _, x1a, y1a, x2a, y2a = b1
    _, x1b, y1b, x2b, y2b = b2
    inter_w = max(0.0, min(x2a, x2b) - max(x1a, x1b))
    inter_h = max(0.0, min(y2a, y2b) - max(y1a, y1b))
    inter = inter_w * inter_h
    if inter <= 0.0:
        return 0.0
    area_a = max(0.0, x2a - x1a) * max(0.0, y2a - y1a)
    area_b = max(0.0, x2b - x1b) * max(0.0, y2b - y1b)
    union = area_a + area_b - inter
    return inter / union if union > 0.0 else 0.0


def box_iou_score(preds: List[str], truth: List[str]) -> float:
    """Mean Box IoU giữa predicted boxes và ground truth boxes."""
    if not preds or len(preds) != len(truth):
        return 0.0
    scores = []
    for p, g in zip(preds, truth):
        p_boxes = _parse_boxes(p)
        g_boxes = _parse_boxes(g)
        if not p_boxes and not g_boxes:
            scores.append(1.0)
            continue
        if not p_boxes or not g_boxes:
            scores.append(0.0)
            continue
        gt_ious = []
        for gb in g_boxes:
            best_iou = max((_box_iou(pb, gb) for pb in p_boxes), default=0.0)
            gt_ious.append(best_iou)
        scores.append(sum(gt_ious) / len(gt_ious))
    return float(sum(scores) / len(scores)) if scores else 0.0


def map50_score(preds: List[str], truth: List[str], iou_threshold: float = 0.5) -> float:
    """Mean Average Precision tại ngưỡng IoU = 0.50 (chuẩn PASCAL VOC / Kaggle Detection)."""
    if not preds or len(preds) != len(truth):
        return 0.0
    image_aps = []
    for p, g in zip(preds, truth):
        p_boxes = sorted(_parse_boxes(p), key=lambda x: x[0], reverse=True)
        g_boxes = _parse_boxes(g)
        if not p_boxes and not g_boxes:
            image_aps.append(1.0)
            continue
        if not g_boxes or not p_boxes:
            image_aps.append(0.0)
            continue

        matched_gt = set()
        tp = [0] * len(p_boxes)
        fp = [0] * len(p_boxes)

        for i, pb in enumerate(p_boxes):
            best_iou = 0.0
            best_gt_idx = -1
            for j, gb in enumerate(g_boxes):
                if j in matched_gt:
                    continue
                iou = _box_iou(pb, gb)
                if iou > best_iou:
                    best_iou = iou
                    best_gt_idx = j
            if best_iou >= iou_threshold and best_gt_idx >= 0:
                tp[i] = 1
                matched_gt.add(best_gt_idx)
            else:
                fp[i] = 1

        cum_tp = 0
        cum_fp = 0
        precisions = []
        recalls = []
        n_gt = len(g_boxes)
        for t_val, f_val in zip(tp, fp):
            cum_tp += t_val
            cum_fp += f_val
            p_val = cum_tp / (cum_tp + cum_fp)
            r_val = cum_tp / n_gt
            precisions.append(p_val)
            recalls.append(r_val)

        # 11-point interpolated AP (PASCAL VOC standard)
        ap = 0.0
        for r_thresh in [i / 10.0 for i in range(11)]:
            prec_at_r = [precisions[k] for k in range(len(recalls)) if recalls[k] >= r_thresh]
            ap += (max(prec_at_r) if prec_at_r else 0.0) / 11.0
        image_aps.append(ap)

    return float(sum(image_aps) / len(image_aps)) if image_aps else 0.0


# Metric Registry: (function, higher_is_better, max_val)
METRICS: Dict[str, Tuple[Any, bool, Any]] = {
    # ── Classification ──
    "accuracy":            (accuracy,            True,  1.0),
    "f1":                  (f1_macro,            True,  1.0),
    "f1_macro":            (f1_macro,            True,  1.0),
    "f1_binary":           (f1_binary,           True,  1.0),
    "f1_weighted":         (f1_weighted,         True,  1.0),
    "precision":           (precision_macro,     True,  1.0),
    "precision_macro":     (precision_macro,     True,  1.0),
    "recall":              (recall_macro,        True,  1.0),
    "recall_macro":        (recall_macro,        True,  1.0),
    "mcc":                 (mcc_score,           True,  1.0),
    "balanced_accuracy":   (balanced_accuracy,   True,  1.0),
    "auc":                 (auc_roc,             True,  1.0),
    "auc_roc":             (auc_roc,             True,  1.0),
    "log_loss":            (log_loss,            False, None),
    "binary_crossentropy": (log_loss,            False, None),

    # ── Regression & Forecasting ──
    "rmse":                (rmse,                False, None),
    "mae":                 (mae,                 False, None),
    "r2":                  (r2_score,            True,  1.0),
    "r2_score":            (r2_score,            True,  1.0),
    "rmsle":               (rmsle,               False, None),
    "mape":                (mape,                False, None),
    "smape":               (smape,               False, None),

    # ── Ordinal Classification ──
    "quadratic_weighted_kappa": (quadratic_weighted_kappa, True, 1.0),
    "qwk":                 (quadratic_weighted_kappa, True, 1.0),

    # ── NLP & Text ──
    "bleu":                (bleu_1,              True,  1.0),
    "bleu_1":              (bleu_1,              True,  1.0),
    "token_f1":            (token_f1,            True,  1.0),
    "wer":                 (wer,                 False, None),
    "word_error_rate":     (wer,                 False, None),
    "cer":                 (cer,                 False, None),
    "char_error_rate":     (cer,                 False, None),

    # ── Computer Vision: Object Detection ──
    "map50":               (map50_score,         True,  1.0),
    "map_0.5":             (map50_score,         True,  1.0),
    "map":                 (map50_score,         True,  1.0),
    "iou":                 (box_iou_score,       True,  1.0),
    "box_iou":             (box_iou_score,       True,  1.0),

    # ── Computer Vision: Image Segmentation ──
    "dice":                (rle_dice,            True,  1.0),
    "dice_coefficient":    (rle_dice,            True,  1.0),
    "rle_dice":            (rle_dice,            True,  1.0),
    "rle_iou":             (rle_iou,             True,  1.0),
    "jaccard":             (rle_iou,             True,  1.0),
}


def normalize_metric_key(metric: str) -> str:
    return (metric or "").lower().replace("-", "_").replace(" ", "_")


def metric_higher_is_better(metric: str, custom_higher_is_better: bool = True) -> bool:
    """Trả về chiều tối ưu của metric dùng chung cho scorer và leaderboard."""
    metric_key = normalize_metric_key(metric)
    if metric_key == "custom_python":
        return bool(custom_higher_is_better)
    spec = METRICS.get(metric_key)
    if spec is None:
        raise ValueError(f"Metric không được hỗ trợ: {metric}")
    return bool(spec[1])


_SAFE_CUSTOM_IMPORTS = {"math", "statistics", "numpy", "sklearn.metrics"}
_BANNED_CUSTOM_NAMES = {
    "eval", "exec", "open", "compile", "input", "globals", "locals", "vars",
    "getattr", "setattr", "delattr", "__import__", "breakpoint", "help", "dir",
}
_BANNED_CUSTOM_NODES = (
    ast.ClassDef, ast.AsyncFunctionDef, ast.Lambda, ast.While, ast.For, ast.AsyncFor,
    ast.With, ast.AsyncWith, ast.Try, ast.Raise, ast.Global, ast.Nonlocal, ast.Delete,
    ast.Yield, ast.YieldFrom, ast.Await,
)


def _validate_custom_metric_tree(code: str) -> ast.Module:
    if not code or not code.strip():
        raise ValueError("Custom metric cần định nghĩa hàm compute_score(y_true, y_pred).")
    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise ValueError(f"Custom metric không hợp lệ: {exc.msg} (dòng {exc.lineno}).") from exc

    functions = [n for n in tree.body if isinstance(n, ast.FunctionDef)]
    if len(functions) != 1 or functions[0].name != "compute_score":
        raise ValueError("Custom metric phải có đúng một hàm compute_score(y_true, y_pred).")
    if len(functions[0].args.args) != 2:
        raise ValueError("compute_score phải nhận đúng hai tham số: y_true và y_pred.")

    for node in ast.walk(tree):
        if isinstance(node, _BANNED_CUSTOM_NODES):
            raise ValueError(f"Custom metric không cho phép cú pháp {type(node).__name__}.")
        if isinstance(node, ast.Name) and (node.id in _BANNED_CUSTOM_NAMES or node.id.startswith("__")):
            raise ValueError(f"Custom metric không cho phép tên '{node.id}'.")
        if isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            raise ValueError("Custom metric không cho phép truy cập thuộc tính nội bộ.")
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name not in _SAFE_CUSTOM_IMPORTS:
                    raise ValueError(f"Custom metric không cho phép import '{alias.name}'.")
        if isinstance(node, ast.ImportFrom):
            if not node.module or node.module not in _SAFE_CUSTOM_IMPORTS:
                raise ValueError(f"Custom metric không cho phép import từ '{node.module}'.")
    return tree


def validate_custom_metric_code(code: str) -> None:
    """Validate sớm khi admin lưu cấu hình metric."""
    _validate_custom_metric_tree(code)


def _safe_custom_import(name, globals=None, locals=None, fromlist=(), level=0):
    # Cho phép các import nội bộ do numpy/sklearn tự thực hiện sau khi module
    # gốc đã vượt qua AST whitelist; code người dùng vẫn chỉ import được tên
    # chính xác trong _SAFE_CUSTOM_IMPORTS.
    if name not in _SAFE_CUSTOM_IMPORTS and not name.startswith(("numpy.", "sklearn.")):
        raise ImportError(f"Import '{name}' không được phép trong custom metric.")
    return __import__(name, globals, locals, fromlist, level)


def _run_custom_metric(code: str, preds: List[str], truth: List[str]) -> float:
    tree = _validate_custom_metric_tree(code)
    safe_builtins = {
        "__import__": _safe_custom_import,
        "abs": abs,
        "all": all,
        "any": any,
        "bool": bool,
        "enumerate": enumerate,
        "float": float,
        "int": int,
        "len": len,
        "list": list,
        "max": max,
        "min": min,
        "range": range,
        "round": round,
        "set": set,
        "str": str,
        "sum": sum,
        "tuple": tuple,
        "zip": zip,
    }
    namespace: Dict[str, Any] = {"__builtins__": safe_builtins}
    exec(compile(tree, "<custom_metric>", "exec"), namespace, namespace)
    compute_score = namespace.get("compute_score")
    if not callable(compute_score):
        raise ValueError("Không tìm thấy hàm compute_score trong custom metric.")

    # UI cam kết y_true/y_pred là mảng 1 chiều; numpy giúp code admin ngắn gọn,
    # nhưng vẫn giữ nguyên chuỗi để metric tự quyết định ép kiểu.
    import numpy as np
    result = float(compute_score(np.asarray(truth), np.asarray(preds)))
    if not math.isfinite(result):
        raise ValueError("Custom metric phải trả về một số hữu hạn.")
    return result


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
    problem_id: int = 0,
    is_contest: bool = False,
    custom_metric_code: str = "",
    custom_higher_is_better: bool = True,
) -> dict:
    """
    Chấm 1 bài nộp với quy trình kiểm tra cấu trúc chặt chẽ và thông báo lỗi rõ ràng.
    Public/private split cố định theo problem_id để mọi thí sinh và mọi lượt nộp
    được chấm trên cùng một tập, bảo đảm leaderboard có thể so sánh công bằng.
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

        # 3. Extract user predictions (with expected_len)
        preds, parse_error = extract_prediction_values(sub_rows, expected_len=len(truth))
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
        metric_key = normalize_metric_key(metric)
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
        seed = _get_seed(problem_id, 0)

        pub_idx  = _get_public_indices(n_total, public_ratio, seed)
        priv_idx = _get_private_indices(n_total, public_ratio, seed)

        pub_preds  = [preds[i] for i in pub_idx]
        pub_truth  = [truth[i] for i in pub_idx]
        priv_preds = [preds[i] for i in priv_idx]
        priv_truth = [truth[i] for i in priv_idx]

        # 7. Tính toán metric
        if metric_key == "custom_python":
            higher_is_better = bool(custom_higher_is_better)
            pub_score = _run_custom_metric(custom_metric_code, pub_preds, pub_truth)
            priv_score = _run_custom_metric(custom_metric_code, priv_preds, priv_truth)
        else:
            spec = METRICS.get(metric_key)
            if spec is None:
                return {
                    "status": "error",
                    "error": f"Metric '{metric}' chưa được hệ thống hỗ trợ.",
                    "public_score": None,
                }
            fn, higher_is_better, _ = spec
            pub_score = fn(pub_preds, pub_truth)
            priv_score = fn(priv_preds, priv_truth)

        if not math.isfinite(pub_score) or not math.isfinite(priv_score):
            return {
                "status": "error",
                "error": f"Metric '{metric}' trả về giá trị không hữu hạn. Vui lòng kiểm tra dữ liệu dự đoán.",
                "public_score": None,
            }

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
    higher_is_better: Optional[bool] = None,
) -> str:
    """Xác định đánh giá trạng thái hoàn thành."""
    if higher_is_better is None:
        higher_is_better = metric_higher_is_better(metric)

    if higher_is_better:
        if public_score >= ac_threshold:
            return "high"
        elif public_score >= ac_threshold * 0.625:
            return "medium"
        else:
            return "low"
    else:
        if public_score <= ac_threshold:
            return "high"
        elif public_score <= ac_threshold * 2.0:
            return "medium"
        else:
            return "low"
