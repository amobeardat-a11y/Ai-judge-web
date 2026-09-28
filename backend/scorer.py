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


def _is_float(val: str) -> bool:
    try:
        float(val)
        return True
    except (ValueError, TypeError):
        return False


COMMON_METADATA_HEADERS = {
    "id", "index", "stt", "no", "passengerid", "row", "row_id", "key",
    "prediction", "predictions", "pred", "preds", "output", "result",
    "target", "targets", "label", "labels", "y", "y_true", "y_pred"
}

COMMON_TARGET_HEADERS = {
    "survived", "species", "outcome", "medv", "price", "price_billion",
    "is_fraud", "sentiment", "class", "category", "value", "charges",
    "stroke", "churn", "medhouseval", "diagnosis", "exited", "bmi",
    "salary", "sales", "revenue", "loss", "cost", "total", "score"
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
            # Có chính xác thêm 1 dòng -> Dòng đầu là header
            return True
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
    if any(c in COMMON_METADATA_HEADERS for c in r0_lower):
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
        p_tokens = str(p).strip().lower().split()
        g_tokens = str(g).strip().lower().split()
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
    problem_id: int = 0,
    is_contest: bool = False,
) -> dict:
    """
    Chấm 1 bài nộp với quy trình kiểm tra cấu trúc chặt chẽ và thông báo lỗi rõ ràng.
    - is_contest=True: seed dựa trên submission_id + user_id (chống brute-force / dò test).
    - is_contest=False: seed cố định theo problem_id (luyện tập bài tập: cùng file nộp luôn ra điểm giống hệt nhau).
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
        if is_contest:
            seed = _get_seed(submission_id, user_id)
        else:
            seed = _get_seed(problem_id, 0)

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
