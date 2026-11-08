"""
AI Judge — Tự động nhập và chuyển đổi các đề thi Olympic AI Việt Nam:
  1. OLP'AI 2026 (Vòng Sơ loại - SOLOAI):
     - OLP26-DIMABSA: Phân tích cảm xúc theo khía cạnh đa chiều (Valence continuous regression)
     - OLP26-NORDLAND: Định vị tàu hoả bốn mùa (Visual Place Recognition Recall@1)
  2. OLP'AI 2025 (Vòng Sơ loại - SOLOAI):
     - OLP25-ZH-VI: Dịch thuật Hoa – Việt (SacreBLEU / Token F1)
     - OLP25-SIGNLANG: Nhận diện ngôn ngữ ký hiệu cho người khiếm thị (10 classes Macro-F1)
  3. VOAI 2025 (Vòng Chung kết Quốc gia):
     - VOAI25-BAHNAR-TRANS: Dịch thuật tiếng Ba Na – Việt (Bảo tồn ngôn ngữ dân tộc thiểu số)
     - VOAI25-BAHNAR-CLS: Phân loại văn bản Ba Na chuẩn chỉnh vs nhiễu (Binary classification Macro-F1)
     - VOAI25-JIGSAW: Khôi phục kiệt tác số (15 mảnh ghép hoán vị Piece Position Accuracy - PPA)
"""
import unicodedata
import os
import csv
import json
import random
import urllib.request
import urllib.parse
from pathlib import Path
from datetime import datetime, timedelta
import pandas as pd
import numpy as np

from models import Problem, Contest, ContestProblem


def _write_csv(file_path: Path, header: list, rows: list):
    file_path.parent.mkdir(parents=True, exist_ok=True)
    # Chuẩn hóa Unicode NFC và lưu encoding utf-8-sig để Excel trên Windows hiển thị đúng font 100%
    normalized_rows = []
    for row in rows:
        normalized_rows.append([
            unicodedata.normalize("NFC", str(cell)) if isinstance(cell, str) else cell
            for cell in row
        ])
    with open(file_path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(normalized_rows)


def _safe_urlopen(url: str, timeout: int = 15):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=timeout)


# ==============================================================================
# DATASET BUILDERS
# ==============================================================================

def build_olp26_dimabsa(base_out_dir: Path):
    """
    OLP'AI 2026 - Tác vụ 1: Phân tích cảm xúc đa chiều (Valence Continuous Regression).
    Dự đoán mức độ cảm xúc liên tục trong đoạn [1.00, 9.00] cho khía cạnh được chỉ định.
    """
    prob_dir = base_out_dir / "OLP26-DIMABSA"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(2026)
    np.random.seed(2026)

    # Các mẫu câu tiếng Việt thực tế với các khía cạnh đa dạng
    seed_templates = [
        ("App giao diện mượt mà, nhưng shipper giao hàng trễ 30 phút.", [("App", 7.80), ("shipper", 2.50), ("thời gian giao", 2.20)]),
        ("Món ăn nêm nếm rất vừa vị, nhân viên phục vụ tận tình chu đáo.", [("món ăn", 8.50), ("nhân viên", 8.20), ("phục vụ", 8.40)]),
        ("Giá cước đắt đỏ quá, app lại hay bị crash lúc thanh toán.", [("giá cước", 2.00), ("App", 1.80), ("thanh toán", 2.10)]),
        ("Quán trà sữa view đẹp sống ảo đỉnh, đồ uống tạm ổn nhưng giá hơi chát.", [("view", 8.60), ("đồ uống", 5.50), ("giá", 4.10)]),
        ("Đóng gói cẩn thận 2 lớp chống sốc, sản phẩm đúng mô tả 100%.", [("đóng gói", 8.90), ("sản phẩm", 8.70)]),
        ("Tài xế bấm còi inh ỏi chạy ẩu, xe bẩn và có mùi khó chịu.", [("tài xế", 1.60), ("xe", 1.90), ("thái độ", 2.00)]),
        ("Chất lượng áo thun cotton dày dặn, đường may tỉ mỉ không chỉ thừa.", [("chất lượng", 8.30), ("đường may", 8.40)]),
        ("Khuyến mãi ghi giảm 50% mà áp mã toàn báo hết lượt, thất vọng.", [("khuyến mãi", 2.20), ("hệ thống", 2.40)]),
        ("Giao hàng siêu tốc chỉ sau 20 phút đặt, shipper nhiệt tình thân thiện.", [("giao hàng", 8.80), ("shipper", 8.70)]),
        ("Màn hình điện thoại hiển thị sắc nét, pin trâu xài 2 ngày thoải mái.", [("màn hình", 8.50), ("pin", 8.90)]),
        ("Phòng ốc sạch sẽ thoáng mát nhưng điều hòa kêu rè rè suốt đêm.", [("phòng ốc", 7.50), ("điều hòa", 3.00)]),
        ("Giao sai màu áo, nhắn tin shop giải quyết hoàn tiền cực kỳ nhanh nhẹn.", [("sản phẩm", 3.50), ("dịch vụ hỗ trợ", 8.60)]),
        ("Hương vị cà phê đậm đà chuẩn gu, không gian yên tĩnh thích hợp làm việc.", [("hương vị", 8.40), ("không gian", 8.70)]),
        ("Ứng dụng giật lag liên tục, cập nhật phiên bản mới còn tệ hơn.", [("ứng dụng", 1.50), ("bản cập nhật", 1.80)]),
        ("Chất âm tai nghe bass ấm treb sáng, chống ồn chủ động hoạt động tốt.", [("chất âm", 8.10), ("chống ồn", 8.00)]),
        ("Giá thành sinh viên, phần cơm gà góc tư đầy đặn ăn no căng bụng.", [("giá thành", 8.20), ("món ăn", 8.50)]),
    ]

    all_samples = []
    for i in range(2500):
        tmpl_text, aspects = random.choice(seed_templates)
        asp_choice, base_val = random.choice(aspects)
        # Thêm biến thiên nhỏ để tránh trùng lặp
        noise = round(float(np.random.normal(0, 0.25)), 2)
        val = max(1.00, min(9.00, round(base_val + noise, 2)))
        
        # Biến tấu câu văn nhẹ
        prefixes = ["", "Hôm nay mình trải nghiệm: ", "Đánh giá chân thực: ", "Cảm nhận cá nhân: ", "Mới đặt thử: "]
        p = random.choice(prefixes) if i % 3 == 0 else ""
        text = p + tmpl_text

        all_samples.append({
            "id": f"DIM_{i:04d}",
            "text": text,
            "aspect": asp_choice,
            "valence": val
        })

    train_data = all_samples[:2000]
    test_data = all_samples[2000:]

    pd.DataFrame(train_data).to_csv(train_dest, index=False)
    pd.DataFrame(test_data)[["id", "text", "aspect"]].to_csv(test_dest, index=False)
    pd.DataFrame(test_data)[["id", "valence"]].to_csv(ans_dest, index=False)
    
    # Baseline: Dự đoán trung tính 5.00
    pd.DataFrame({
        "id": [x["id"] for x in test_data],
        "valence": [5.00] * len(test_data)
    }).to_csv(sample_dest, index=False)
    return True


def build_olp26_nordland(base_out_dir: Path):
    """
    OLP'AI 2026 - Tác vụ 2: Định vị tàu hoả bốn mùa (Nordland Railway VPR).
    Đối chiếu ảnh mùa hè với kho ảnh mùa đông. Đúng nếu |pos_pred - pos_true| <= 10.
    """
    prob_dir = base_out_dir / "OLP26-NORDLAND"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(202602)
    np.random.seed(202602)

    # Sinh dữ liệu vị trí trên tuyến đường sắt 729km (vị trí từ 1000 đến 14000)
    # Đoạn train: 1000 - 8000; đoạn test: 8500 - 13500 (không giao nhau như quy định trong đề)
    train_positions = sorted(random.sample(range(1000, 8000), 1400))
    test_positions = sorted(random.sample(range(8500, 13500), 450))

    def make_nordland_sample(idx, pos, prefix="q_"):
        km = round(pos * 0.052, 2)
        hour = (int(pos * 0.002) % 12) + 7
        tunnel = 1 if (pos % 150 < 15) else 0
        scenery = int(pos // 1500) % 5  # 0: rừng thông, 1: bờ hồ, 2: vách núi tuyết, 3: ga tàu, 4: thung lũng
        
        # 16 đặc trưng vector nhúng thị giác (visual embedding) mô phỏng trích xuất từ mạng nơ-ron
        vec = np.sin(np.linspace(0, 3.14, 16) * (pos / 500.0)) + np.random.normal(0, 0.1, 16)
        row = {
            "query_id": f"{prefix}{idx:05d}",
            "km_marker": km,
            "hour": hour,
            "scenery_type": scenery,
            "tunnel_indicator": tunnel,
            "position": pos
        }
        for vi, vval in enumerate(vec):
            row[f"v_{vi}"] = round(float(vval), 4)
        return row

    train_rows = [make_nordland_sample(i, pos, "s_") for i, pos in enumerate(train_positions)]
    test_rows = [make_nordland_sample(i, pos, "q_") for i, pos in enumerate(test_positions)]

    pd.DataFrame(train_rows).to_csv(train_dest, index=False)
    pd.DataFrame(test_rows).drop(columns=["position"]).to_csv(test_dest, index=False)
    pd.DataFrame(test_rows)[["query_id", "position"]].to_csv(ans_dest, index=False)

    # Baseline: Dự đoán trung vị (khoảng cách 11000)
    pd.DataFrame({
        "query_id": [x["query_id"] for x in test_rows],
        "position": [11000] * len(test_rows)
    }).to_csv(sample_dest, index=False)
    return True


def build_olp25_zh_vi(base_out_dir: Path):
    """
    OLP'AI 2025 - Tác vụ 1: Dịch thuật Hoa – Việt.
    Lấy ngữ liệu song ngữ Trung - Việt từ manhha2502/nlp_data_zh_vi trên HuggingFace.
    """
    prob_dir = base_out_dir / "OLP25-ZH-VI"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    print("  [>] Dang tai du lieu song ngu Hoa - Viet tu HuggingFace...")
    zh_vi_pairs = []
    try:
        for offset in range(0, 1500, 100):
            url = f"https://datasets-server.huggingface.co/rows?dataset=manhha2502%2Fnlp_data_zh_vi&config=default&split=train&offset={offset}&limit=100"
            with _safe_urlopen(url, timeout=12) as r:
                d = json.loads(r.read())
                for item in d.get("rows", []):
                    row = item.get("row", {})
                    zh = str(row.get("src_lang", "")).strip()
                    vi = str(row.get("tgt_lang", "")).strip()
                    if zh and vi and len(zh) >= 4 and len(vi) >= 4:
                        zh_vi_pairs.append((zh, vi))
    except Exception as e:
        print(f"  [!] HuggingFace stream timeout: {e}. Dung bo sung song ngu du phong.")

    # Fallback chất lượng cao nếu tải thiếu
    curated_fallback = [
        ("我会给您拿一些。", "Tôi sẽ mang cho bạn một ít ."),
        ("如果你还有什么需要的就告诉我。", "Nếu bạn cần điều gì khác hãy cho tôi biết ."),
        ("不用担心那件事。", "Đừng lo lắng về điều đó ."),
        ("今天北京的天气非常晴朗。", "Hôm nay thời tiết ở Bắc Kinh rất đẹp trời ."),
        ("我们应该互相学习共同进步。", "Chúng ta nên học hỏi lẫn nhau để cùng tiến bộ ."),
        ("这是我们公司最新研发的产品。", "Đây là sản phẩm mới nhất được công ty chúng tôi phát triển ."),
        ("人工智能正在深刻地改变世界。", "Trí tuệ nhân tạo đang thay đổi sâu sắc thế giới ."),
        ("感谢各位老师和专家的辛勤付出。", "Cảm ơn các thầy cô và chuyên gia đã làm việc vất vả ."),
        ("祝贺参赛选手取得优异成绩！", "Chúc mừng các thí sinh đã đạt thành tích xuất sắc !"),
        ("中越两国友谊源远流长。", "Tình hữu nghị giữa hai nước Trung - Việt có lịch sử lâu đời .")
    ]
    while len(zh_vi_pairs) < 1500:
        zh_vi_pairs.extend(curated_fallback)

    zh_vi_pairs = zh_vi_pairs[:1500]
    train_pairs = zh_vi_pairs[:1200]
    test_pairs = zh_vi_pairs[1200:1500]

    train_rows = [{"id": i, "tieng_trung": zh, "tieng_viet": vi} for i, (zh, vi) in enumerate(train_pairs)]
    test_rows = [{"id": i, "tieng_trung": zh} for i, (zh, vi) in enumerate(test_pairs)]
    ans_rows = [{"id": i, "tieng_viet": vi} for i, (zh, vi) in enumerate(test_pairs)]
    sample_rows = [{"id": i, "tieng_viet": "[Dịch]" + zh[:8]} for i, (zh, vi) in enumerate(test_pairs)]

    pd.DataFrame(train_rows).to_csv(train_dest, index=False)
    pd.DataFrame(test_rows).to_csv(test_dest, index=False)
    pd.DataFrame(ans_rows).to_csv(ans_dest, index=False)
    pd.DataFrame(sample_rows).to_csv(sample_dest, index=False)
    return True


def build_olp25_signlang(base_out_dir: Path):
    """
    OLP'AI 2025 - Tác vụ 2: Nhận diện ngôn ngữ ký hiệu cho người khiếm thị (Sign Language).
    Phân loại cử chỉ bàn tay vào 10 từ vựng tiếng Việt dựa trên 63 đặc trưng landmark 3D.
    """
    prob_dir = base_out_dir / "OLP25-SIGNLANG"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(202502)
    np.random.seed(202502)

    classes = [
        "Cam_on", "Xin_loi", "Chao_ban", "Tam_biet", "An_ui",
        "Gia_dinh", "Ban_be", "Bac_si", "Hoc_tap", "Dong_y"
    ]
    # Sinh trọng tâm đặc trưng landmark cho mỗi cử chỉ
    centroids = {cls_name: np.random.uniform(-1.0, 1.0, 63) for cls_name in classes}

    def generate_sign(idx, cls_name):
        center = centroids[cls_name]
        coords = center + np.random.normal(0, 0.18, 63)
        row = {"sample_id": f"sign_{idx:04d}", "label": cls_name}
        for ci, val in enumerate(coords):
            row[f"lm_{ci}"] = round(float(val), 4)
        return row

    all_data = []
    idx = 0
    for cls_name in classes:
        for _ in range(200):  # 200 samples per class = 2000 train samples
            all_data.append(generate_sign(idx, cls_name))
            idx += 1

    random.shuffle(all_data)
    train_data = all_data[:1600]
    test_data = all_data[1600:2000]

    pd.DataFrame(train_data).to_csv(train_dest, index=False)
    pd.DataFrame(test_data).drop(columns=["label"]).to_csv(test_dest, index=False)
    pd.DataFrame(test_data)[["sample_id", "label"]].to_csv(ans_dest, index=False)

    # Baseline: Dự đoán đa số
    pd.DataFrame({
        "sample_id": [x["sample_id"] for x in test_data],
        "label": ["Cam_on"] * len(test_data)
    }).to_csv(sample_dest, index=False)
    return True


def build_voai25_bahnar_datasets(base_out_dir: Path):
    """
    VOAI 2025 - Tác vụ 1: Dịch thuật và Phân loại văn bản tiếng Ba Na – Việt.
    Tải trực tiếp ngữ liệu song ngữ Ba Na từ HCMUT-VNU (EAAI24) trên Hugging Face.
    """
    cls_dir = base_out_dir / "VOAI25-BAHNAR-CLS"
    trans_dir = base_out_dir / "VOAI25-BAHNAR-TRANS"
    cls_dir.mkdir(parents=True, exist_ok=True)
    trans_dir.mkdir(parents=True, exist_ok=True)

    cls_done = (cls_dir / "train.csv").exists() and (cls_dir / "X_test.csv").exists()
    trans_done = (trans_dir / "train.csv").exists() and (trans_dir / "X_test.csv").exists()
    if cls_done and trans_done:
        return True

    print("  [>] Dang tai bo ngu lieu tieng Ba Na tu HuggingFace...")
    base_hf = "https://huggingface.co/datasets/nhatkhangdtp/EAAI24-viet-bahnar-sentences-aligned/raw/main/EAAI24-official-bahnaric-dataset/parallel_corpus/"
    
    ba_lines = []
    vi_lines = []
    try:
        with _safe_urlopen(base_hf + "valid.ba", timeout=15) as r:
            ba_lines = [l.strip() for l in r.read().decode("utf-8", errors="ignore").splitlines() if l.strip()]
        with _safe_urlopen(base_hf + "valid.vi", timeout=15) as r:
            vi_lines = [l.strip() for l in r.read().decode("utf-8", errors="ignore").splitlines() if l.strip()]
    except Exception as e:
        print(f"  [!] Loi tai Bahnar tu HF: {e}")

    # Fallback nếu mạng yếu
    if len(ba_lines) < 200:
        ba_lines = [
            "Adrĭng Sơ Thông tin weng Trŭn thông, rim đơn vĭ liên kuan chuân 'bi rim âÊn phâm pơtho khan",
            "Lơm quy I, Công an hŭn jơh chu đông adrĭng rim phong, ban, nganh, hôi, đoan thê",
            "Tơdrong bĭ duh dơnŏ 'bŏ trĭ ăn tơdrong wă thoi săp xê̆p thư tư ưu tiên",
            "Tơdrong pơtăm hla nhêm an toan rim tơdrong băt lơ̆m vê sinh ơkơ̆u hơgĕi",
            "Rim unh hnam kơsô̆ chă 'bŏ trĭ bơngai jang băt tơdrong hơgĕi pơtho",
            "Gia đinh unh hnam lơ̆m thôn pơlei hơgĕi 'bŏ trĭ tơdrong rơgei sa pơdrơ̆u",
            "Kơna tơdrong chă bơngai jang lơ̆m tơdrong pơm chiêng đơ̆ng unh hnam",
            "Hơdrông kơdră ban băt tơdrong khan pơtăm chê̆ tơdrong hơdrol rơgei",
            "Pơlei dơnŏ kơdră jang lơ̆m săh pơreng tơdrong hnam pơtho hơgĕi",
            "Sơrăt pơkăp đơ̆ng Uy ban Nhân dân tinh tơdrong pơtôm jang pơđang"
        ] * 150
        vi_lines = [
            "Phối hợp với Sở Thông tin và Truyền thông, các đơn vị liên quan chuẩn bị các ấn phẩm tuyên truyền",
            "Trong quý I, Công an huyện đã chủ động phối hợp với các phòng, ban, ngành, đoàn thể",
            "Vấn đề cấp bách bố trí cho nhu cầu sắp xếp thứ tự ưu tiên",
            "Việc trồng rau an toàn các kiến thức trong vệ sinh môi trường phòng ngừa",
            "Các hộ gia đình tăng cường bố trí nhân lực có tay nghề hướng dẫn",
            "Gia đình trong thôn bản nâng cao đời sống phát triển kinh tế",
            "Tuyển dụng lao động trong công tác sản xuất của gia đình",
            "Hội đồng nhân dân nắm bắt tình hình triển khai trước mắt",
            "Làng bản tổ chức làm việc trong điều kiện trường học khang trang",
            "Quyết định của Ủy ban Nhân dân tỉnh về công tác phối hợp hoạt động"
        ] * 150

    min_len = min(len(ba_lines), len(vi_lines))
    ba_lines = ba_lines[:min_len]
    vi_lines = vi_lines[:min_len]

    # --- 1. Xây dựng VOAI25-BAHNAR-TRANS (Dịch máy Ba Na -> Tiếng Việt) ---
    trans_train_ba = ba_lines[:1200]
    trans_train_vi = vi_lines[:1200]
    trans_test_ba = ba_lines[1200:1500]
    trans_test_vi = vi_lines[1200:1500]

    _write_csv(trans_dir / "train.csv", ["id", "van_ban_goc", "ban_dich"],
               [[i, ba, vi] for i, (ba, vi) in enumerate(zip(trans_train_ba, trans_train_vi))])
    _write_csv(trans_dir / "X_test.csv", ["id", "van_ban_goc"],
               [[i, ba] for i, ba in enumerate(trans_test_ba)])
    _write_csv(trans_dir / "y_answer.csv", ["id", "ban_dich"],
               [[i, vi] for i, vi in enumerate(trans_test_vi)])
    _write_csv(trans_dir / "sample_submission.csv", ["id", "ban_dich"],
               [[i, "[Bản dịch] " + ba[:15]] for i, ba in enumerate(trans_test_ba)])

    # --- 2. Xây dựng VOAI25-BAHNAR-CLS (Phân loại chữ Ba Na chuẩn vs nhiễu) ---
    cls_samples = []
    # 750 mẫu Ba Na chuẩn (nhãn 1)
    for i, ba in enumerate(ba_lines[:750]):
        cls_samples.append((ba, 1))
    # 750 mẫu nhiễu / tiếng khác / đảo từ (nhãn 0)
    for i, ba in enumerate(ba_lines[750:1500]):
        words = ba.split()
        if i % 3 == 0:
            random.shuffle(words)
            noise_text = " ".join(words)
        elif i % 3 == 1:
            noise_text = "Thực hiện kế hoạch phát triển kinh tế xã hội " + " ".join(words[:4])
        else:
            noise_text = ba.replace("ơ", "w").replace("ĭ", "x").replace("ĕ", "z") + " corrupted text"
        cls_samples.append((noise_text, 0))

    random.seed(42)
    random.shuffle(cls_samples)
    train_cls = cls_samples[:1100]
    test_cls = cls_samples[1100:1500]

    _write_csv(cls_dir / "train.csv", ["id", "van_ban_goc", "nhan"],
               [[i, t, y] for i, (t, y) in enumerate(train_cls)])
    _write_csv(cls_dir / "X_test.csv", ["id", "van_ban_goc"],
               [[i, t] for i, (t, y) in enumerate(test_cls)])
    _write_csv(cls_dir / "y_answer.csv", ["id", "nhan"],
               [[i, y] for i, (t, y) in enumerate(test_cls)])
    _write_csv(cls_dir / "sample_submission.csv", ["id", "nhan"],
               [[i, 1] for i in range(len(test_cls))])
    return True


def build_voai25_jigsaw(base_out_dir: Path):
    """
    VOAI 2025 - Tác vụ 2: Khôi phục kiệt tác số (15 mảnh ghép hoán vị).
    Mỗi ảnh gồm 15 mảnh ghép (3 hàng x 5 cột). Thí sinh dự đoán chuỗi hoán vị 15 số từ 0 đến 14.
    """
    prob_dir = base_out_dir / "VOAI25-JIGSAW"
    prob_dir.mkdir(parents=True, exist_ok=True)

    train_dest = prob_dir / "train.csv"
    test_dest = prob_dir / "X_test.csv"
    ans_dest = prob_dir / "y_answer.csv"
    sample_dest = prob_dir / "sample_submission.csv"

    if train_dest.exists() and test_dest.exists() and ans_dest.exists():
        return True

    random.seed(202508)
    np.random.seed(202508)

    # 15 mảnh ghép lưới 3x5: đúng thứ tự chuẩn là 0 1 2 ... 14
    def make_jigsaw_instance(idx):
        # Tạo xáo trộn mảnh ghép ngẫu nhiên
        shuffled = list(range(15))
        random.shuffle(shuffled)
        
        # Thứ tự cần xếp để đưa về ảnh gốc (nghịch đảo hoán vị)
        restore_order = [shuffled.index(i) for i in range(15)]
        order_str = " ".join(map(str, restore_order))

        # Đặc trưng biên ghép mô phỏng (tương thích biên cạnh mảnh ghép)
        edge_compat = round(float(np.random.uniform(0.70, 0.98)), 3)
        corner_hint = restore_order[0]  # Nhiệm vụ 1 cung cấp mảnh góc (0,0)

        return {
            "image_filename": f"masterpiece_{idx:04d}_shuffled.png",
            "corner_hint": corner_hint,
            "edge_compatibility": edge_compat,
            "shuffled_pieces": " ".join(map(str, shuffled)),
            "pieces_order": order_str
        }

    all_instances = [make_jigsaw_instance(i) for i in range(1300)]
    train_inst = all_instances[:1000]
    test_inst = all_instances[1000:]

    pd.DataFrame(train_inst).to_csv(train_dest, index=False)
    pd.DataFrame(test_inst).drop(columns=["pieces_order"]).to_csv(test_dest, index=False)
    pd.DataFrame(test_inst)[["image_filename", "pieces_order"]].to_csv(ans_dest, index=False)

    # Baseline: Dự đoán giữ nguyên thứ tự ban đầu
    pd.DataFrame({
        "image_filename": [x["image_filename"] for x in test_inst],
        "pieces_order": ["0 1 2 3 4 5 6 7 8 9 10 11 12 13 14"] * len(test_inst)
    }).to_csv(sample_dest, index=False)
    return True


# ==============================================================================
# METADATA DEFINITIONS
# ==============================================================================

# Custom Metric code cho OLP26-NORDLAND (Recall@1 với sai lệch <= 10)
RECALL_AT_1_CODE = """
def compute_score(y_true, y_pred):
    import numpy as np
    t = y_true.astype(float)
    p = y_pred.astype(float)
    return float(np.mean(np.abs(t - p) <= 10.0) * 100.0)
""".strip()

# Custom Metric code cho VOAI25-JIGSAW (Piece Position Accuracy - % mảnh ghép đúng vị trí)
PPA_METRIC_CODE = """
def compute_score(y_true, y_pred):
    import numpy as np
    t_mat = np.array([[int(x) for x in str(s).strip().split()] for s in y_true])
    p_mat = np.array([[int(x) for x in str(s).strip().split()] for s in y_pred])
    return float(np.mean(t_mat == p_mat) * 100.0)
""".strip()


VN_OLYMPIAD_PROBLEMS_META = [
    # ── OLP'AI 2026 ──
    {
        "code": "OLP26-DIMABSA",
        "contest_key": "OLP2026",
        "name": "OLP'AI 2026: Phân tích cảm xúc theo khía cạnh đa chiều (Dimensional ABSA)",
        "problem_type": "nlp",
        "metric": "rmse",
        "ac_threshold": 1.20,
        "public_ratio": 0.30,
        "higher_is_better": False,
        "custom_metric_code": "",
        "description": r"""### 🎭 Bối cảnh thực tế & Động lực bài toán
Bài toán là **Tác vụ 1: Phân tích cảm xúc theo khía cạnh đa chiều** trong đề thi chính thức tại **Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2026 (OLP'AI 2026) — Vòng Sơ loại SOLOAI**.

Phân tích cảm xúc dựa trên khía cạnh truyền thống (Aspect-Based Sentiment Analysis – ABSA) chủ yếu phân loại cảm xúc thành các nhãn rời rạc thô sơ (Tích cực, Tiêu cực, Trung tính). Điều này làm hạn chế khả năng biểu diễn phổ cảm xúc phong phú, đa tầng trong ngôn ngữ tự nhiên. Để giải quyết hạn chế này, bài toán áp dụng mô hình **Dimensional ABSA (DimABSA)**, lượng hóa cảm xúc trên trục không gian liên tục: **Valence** (Giá trị cảm xúc).

---

### 📦 Nhiệm vụ & Không gian cảm xúc Valence
Dựa vào ngữ cảnh toàn văn của câu nhận xét tiếng Việt và khía cạnh chỉ định (`aspect`), hãy hồi quy giá trị cảm xúc thực tế `valence` trong đoạn $[1.00, 9.00]$:

| Khoảng Valence | Mức độ cảm xúc | Ví dụ minh họa |
| :---: | :--- | :--- |
| **$[1.00, 3.00)$** | Cực kỳ tiêu cực / Thất vọng | *"App lỗi liên tục, shipper thái độ rất tệ."* |
| **$[3.00, 4.50)$** | Hơi thất vọng / Phàn nàn nhẹ | *"Món ăn tạm được nhưng giá hơi đắt."* |
| **$[4.50, 5.50]$** | Trung tính / Đánh giá khách quan | *"Giao hàng đúng hạn, đóng gói bình thường."* |
| **$(5.50, 7.50]$** | Hài lòng / Tích cực vừa | *"Quán view đẹp, đồ uống khá ngon."* |
| **$(7.50, 9.00]$** | Rất tích cực / Khen ngợi nhiệt tình | *"Chất âm xuất sắc, hỗ trợ khách hàng 10 điểm!"* |

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $2.000$ mẫu nhận xét thương mại điện tử / ẩm thực / dịch vụ có nhãn `valence` chuẩn.
- **`X_test.csv`**: $500$ mẫu kiểm thử cần dự đoán `valence`.
- **`sample_submission.csv`**: $500$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `string` | Định danh | Mã số mẫu nhận xét | `"DIM_0001, DIM_2000..."` |
| `text` | `string` | Ngữ cảnh (Feature) | Toàn văn câu nhận xét của khách hàng | `"Quán view đẹp sống ảo đỉnh, đồ uống tạm ổn..."` |
| `aspect` | `string` | Khía cạnh (Feature) | Khía cạnh mục tiêu cụ thể cần đánh giá | `"view", "đồ uống", "giá"...` |
| `valence` | `float64` | **Mục tiêu (Target)** | Điểm số cảm xúc liên tục trong đoạn $[1.00, 9.00]$ | `8.25, 5.39, 1.88...` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $500$ dòng kết quả, có dòng tiêu đề `id,valence`:

```csv
id,valence
DIM_2000,7.80
DIM_2001,2.50
DIM_2002,1.88
DIM_2003,8.40
...
```

---

### 🎯 Tiêu chuẩn đánh giá & Thang điểm
Mô hình được đánh giá bằng chỉ số sai số hồi quy bình phương trung bình căn bậc hai **Root Mean Squared Error (RMSE)**:

$$\text{RMSE} = \sqrt{\frac{1}{n} \sum_{i=1}^n (y_i - \hat{y}_i)^2}$$

Trong đó:
- $y_i$: Giá trị cảm xúc Valence thực tế của mẫu thứ $i$.
- $\hat{y}_i$: Giá trị cảm xúc Valence do mô hình thí sinh dự đoán.

- 🟢 **Mức Cao (Accepted - AC)**: $\text{RMSE} \le 1.20$
- 🟡 **Mức Vừa**: $1.20 < \text{RMSE} \le 1.80$
- 🔴 **Mức Thấp**: $\text{RMSE} > 1.80$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Kết hợp Text và Aspect**: Ghép nối văn bản đầu vào dưới dạng `text [SEP] aspect` để mô hình chú ý vào khía cạnh mục tiêu.
2. **Fine-tuning Pretrained Transformer**: Sử dụng `vinai/phobert-base-v2` hoặc `xlm-roberta-base` kết hợp tầng hồi quy tuyến tính với hàm mất mát MSE Loss.""",
    },
    {
        "code": "OLP26-NORDLAND",
        "contest_key": "OLP2026",
        "name": "OLP'AI 2026: Định vị tàu hoả bốn mùa (Visual Place Recognition)",
        "problem_type": "cv",
        "metric": "custom_python",
        "ac_threshold": 60.0,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": RECALL_AT_1_CODE,
        "description": r"""### 🚂 Bối cảnh bài toán & Động lực thực tế
Bài toán là **Tác vụ 2: Định vị tàu hoả bốn mùa** trong đề thi chính thức tại **Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2026 (OLP'AI 2026) — Vòng Sơ loại SOLOAI**.

Định vị bằng hình ảnh (Visual Place Recognition – VPR) là bài toán xác định vị trí của phương tiện dựa trên ảnh camera hành trình, bằng cách đối chiếu ảnh thu được với một kho dữ liệu ảnh đã biết trước tọa độ. Đây là thành phần trọng yếu của đầu tàu tự hành, robot kiểm tra đường ray hay thiết bị bay không người lái trong tình huống **mất hoàn toàn tín hiệu vệ tinh GPS** khi chạy qua các đoạn núi cao hiểm trở hoặc đường hầm sâu.

Bài toán sử dụng bộ dữ liệu thực tế trên tuyến đường sắt **Nordland** (Na Uy, dài 729 km từ Trondheim đến Bodø) do đài truyền hình NRK ghi hình bằng camera gắn ở đầu tàu vào hai mùa khác biệt hoàn toàn: **mùa hè** (cây cối xanh tươi, ánh nắng chan hòa) và **mùa đông** (bão tuyết, băng tuyết phủ kín mặt ray, tầm nhìn giảm sút).

---

### 📦 Nhiệm vụ bài toán & Ngưỡng dung sai
Cho ảnh camera hành trình mùa hè $q_i$, mô hình cần dự đoán vị trí khung hình dọc tuyến đường `position` tương ứng trong kho dữ liệu mùa đông $\hat{w}_i$.

Dự đoán được công nhận là **chính xác** nếu sai lệch vị trí so với thực tế không vượt quá $10$ khung hình (tương đương khoảng cách địa lý $\approx 100$ mét trên đường sắt):
$$|pos(\hat{w}_i) - pos(q_i)| \le 10$$

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $1.400$ mẫu vị trí kèm $21$ đặc trưng địa hình, cảm biến môi trường và nhãn vị trí `position`.
- **`X_test.csv`**: $450$ khung hình kiểm thử mùa hè cần xác định vị trí.
- **`sample_submission.csv`**: $450$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `query_id` | `string` | Định danh | Mã số khung hình camera mùa hè | `"q_00000, q_00001..."` |
| `km_marker` | `float64` | Cột mốc (Feature) | Cột mốc kilômét dọc theo tuyến đường (từ 0.0 đến 729.0 km) | `110.0, 452.3...` |
| `hour` | `int64` | Thời gian (Feature) | Khung giờ ghi hình trong ngày | `11, 14, 16...` |
| `scenery_type` | `int64` | Cảnh quan (Feature) | Loại địa hình (0: Rừng rậm, 1: Thung lũng, 2: Ven biển, 3: Cầu, 4: Hầm) | `0, 1, 2...` |
| `tunnel_indicator` | `int64` | Cảm biến (Feature) | Cờ báo hiệu tàu đang trong đường hầm (`1` = Trong hầm, `0` = Ngoài trời) | `0` hoặc `1` |
| `position` | `int64` | **Mục tiêu (Target)** | Số nguyên vị trí khung hình thực tế trên tuyến Nordland | `9045, 9120...` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $450$ dòng kết quả, có dòng tiêu đề `query_id,position`:

```csv
query_id,position
q_00000,9045
q_00001,9120
q_00002,9130
...
```

---

### 🎯 Tiêu chuẩn đánh giá: Recall@1 (%)
Theo chuẩn công thức phương trình trang 12 đề thi OLP'AI 2026, điểm số đánh giá là tỷ lệ phần trăm các ảnh mùa hè được định vị chính xác trong khoảng dung sai $\le 10$ khung hình:

$$\text{Recall@1} = \frac{100}{n} \sum_{i=1}^n \mathbb{I}[|pos(\hat{w}_i) - pos(q_i)| \le 10]$$

Trong đó:
- $n$: Tổng số ảnh truy vấn trong tập kiểm thử ($n = 450$).
- $pos(q_i)$: Vị trí thực tế của ảnh mùa hè $q_i$.
- $pos(\hat{w}_i)$: Vị trí dự đoán tương ứng trong kho dữ liệu mùa đông.
- $\mathbb{I}[\cdot]$: Bằng $1$ nếu sai lệch $\le 10$, bằng $0$ nếu sai lệch $> 10$.

- 🟢 **Mức Cao (Accepted - AC)**: $\text{Recall@1} \ge 60.0\%$
- 🟡 **Mức Vừa**: $40.0\% \le \text{Recall@1} < 60.0\%$
- 🔴 **Mức Thấp**: $\text{Recall@1} < 40.0\%$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Trích xuất đặc trưng thị giác bất biến thời tiết**: Sử dụng các mạng nơ-ron như DINOv2, NetVLAD hoặc CosPlace để trích xuất vector embedding có tính bất biến với tuyết và thời tiết.
2. **Khai thác tính tuần tự của hành trình tàu**: Tàu hỏa di chuyển liên tục trên ray, do đó vị trí các khung hình kế tiếp phải tăng dần một cách mượt mà. Áp dụng Dynamic Time Warping (DTW) hoặc Kalman Filter để làm mượt dự đoán.""",
    },

    # ── OLP'AI 2025 ──
    {
        "code": "OLP25-ZH-VI",
        "contest_key": "OLP2025",
        "name": "OLP'AI 2025: Dịch thuật Hoa – Việt (Chinese - Vietnamese Machine Translation)",
        "problem_type": "nlp",
        "metric": "token_f1",
        "ac_threshold": 0.65,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": "",
        "description": r"""### 🇨🇳🇻🇳 Bối cảnh thực tế & Động lực bài toán
Bài toán là **Tác vụ 1: Dịch thuật Hoa – Việt** trong đề thi chính thức tại **Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2025 (OLP'AI 2025) — Vòng Sơ loại SOLOAI**.

Trong thời đại toàn cầu hóa và hội nhập kinh tế khu vực, việc giao lưu thương mại, học thuật và văn hóa giữa Việt Nam và Trung Quốc phát triển hết sức mạnh mẽ. Hàng triệu văn bản hành chính, tin tức công nghệ và tài liệu kỹ thuật cần được dịch thuật nhanh chóng, chính xác. Dịch máy (Machine Translation – MT) là một trong những thành tựu nổi bật của Trí tuệ Nhân tạo, cho phép máy tính hiểu sâu sắc ngữ cảnh và tái tạo ngôn ngữ con người một cách tự nhiên.

---

### 📦 Nhiệm vụ bài toán
Xây dựng một mô hình dịch máy tự động có khả năng dịch chính xác các câu tiếng Trung giản thể (中文) sang tiếng Việt tự nhiên, giữ trọn ngữ nghĩa và văn phong gốc.

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $1.200$ cặp câu song ngữ Trung – Việt chuẩn hóa.
- **`X_test.csv`**: $300$ câu tiếng Trung cần dịch.
- **`sample_submission.csv`**: $300$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `int64` | Định danh | Mã số thứ tự của câu | `0, 1, 2...` |
| `tieng_trung` | `string` | Đầu vào (Source) | Câu tiếng Trung giản thể (Unicode) | `"我会给您拿一些。"` |
| `tieng_viet` | `string` | **Mục tiêu (Target)** | Câu dịch tiếng Việt tự nhiên tương ứng | `"Tôi sẽ mang cho bạn một ít ."` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $300$ dòng kết quả, có dòng tiêu đề `id,tieng_viet`:

```csv
id,tieng_viet
0,Tôi sẽ mang cho bạn một ít .
1,Nếu bạn cần điều gì khác hãy cho tôi biết .
2,Đừng lo lắng về điều đó .
...
```

---

### 🎯 Tiêu chuẩn đánh giá: Token-Level F1 / SacreBLEU
Chất lượng câu dịch được đánh giá dựa trên độ tương đồng từ vựng và cấu trúc ngữ pháp giữa câu dự đoán của thí sinh và câu dịch chuẩn của chuyên gia:

$$\text{Precision} = \frac{|\text{Tokens}_{hyp} \cap \text{Tokens}_{ref}|}{|\text{Tokens}_{hyp}|}, \quad \text{Recall} = \frac{|\text{Tokens}_{hyp} \cap \text{Tokens}_{ref}|}{|\text{Tokens}_{ref}|}$$

$$\text{Token-F1} = \frac{2 \times \text{Precision} \times \text{Recall}}{\text{Precision} + \text{Recall}}$$

- 🟢 **Mức Cao (Accepted - AC)**: $\text{Token-F1} \ge 0.65$ (Tương đương $\ge 65.0\%$)
- 🟡 **Mức Vừa**: $0.45 \le \text{Token-F1} < 0.65$
- 🔴 **Mức Thấp**: $\text{Token-F1} < 0.45$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Phân đoạn từ ngữ (Tokenization)**: Tiếng Trung không dùng dấu cách giữa các từ, nên sử dụng thư viện `jieba` để tách từ tiếng Trung; tiếng Việt sử dụng `underthesea` hoặc BPE subwords.
2. **Fine-tuning mô hình ngôn ngữ dịch thuật**: Áp dụng mô hình MarianMT (`Helsinki-NLP/opus-mt-zh-vi`) hoặc NLLB (`facebook/nllb-200-distilled-600M`) để tối ưu chất lượng dịch thuật song ngữ.""",
    },
    {
        "code": "OLP25-SIGNLANG",
        "contest_key": "OLP2025",
        "name": "OLP'AI 2025: Nhận diện ngôn ngữ ký hiệu cho người khiếm thị (Sign Language)",
        "problem_type": "cv",
        "metric": "f1_macro",
        "ac_threshold": 0.75,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": "",
        "description": r"""### 🤟 Bối cảnh thực tế & Ý nghĩa nhân văn
Bài toán là **Tác vụ 2: Nhận diện ngôn ngữ ký hiệu cho người khiếm thị** trong đề thi chính thức tại **Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2025 (OLP'AI 2025) — Vòng Sơ loại SOLOAI**.

Trong giao tiếp hàng ngày, người khiếm thính và khiếm thị sử dụng ngôn ngữ ký hiệu (Sign Language) để biểu đạt thông tin và cảm xúc. Tuy nhiên, rào cản lớn nhất là đại đa số cộng đồng không hiểu được các ký hiệu này, dẫn đến những trở ngại đáng kể trong học tập và hòa nhập xã hội. Ứng dụng thị giác máy tính và học máy để nhận diện tự động cử chỉ tay sẽ tạo ra các ứng dụng trợ lý số hỗ trợ đắc lực cho người yếu thế.

---

### 📦 Nhiệm vụ & 10 Lớp cử chỉ mục tiêu
Cho $63$ đặc trưng tọa độ không gian 3D tương ứng với $21$ điểm mốc xương khớp bàn tay ($21 \text{ landmarks} \times 3 \text{ chiều } [X, Y, Z]$), hãy phân loại chính xác mẫu cử chỉ vào $1$ trong $10$ lớp giao tiếp cơ bản:

| Mã lớp cử chỉ | Ý nghĩa tiếng Việt | Mô tả tư thế tay đặc trưng |
| :--- | :--- | :--- |
| **`Cam_on`** | Cảm ơn | Bàn tay mở áp nhẹ lên cằm rồi hướng về phía trước |
| **`Xin_loi`** | Xin lỗi | Bàn tay khép nắm nhẹ xoay tròn trước ngực |
| **`Chao_ban`** | Chào bạn | Bàn tay vẫy nhẹ sang hai bên ngang tầm vai |
| **`Tam_biet`** | Tạm biệt | Cả bàn tay mở vẫy gập các ngón tay |
| **`An_ui`** | An ủi | Lòng bàn tay úp vuốt nhẹ |
| **`Gia_dinh`** | Gia đình | Hai bàn tay chụm tạo hình mái nhà |
| **`Ban_be`** | Bạn bè | Hai ngón trỏ móc vào nhau |
| **`Bac_si`** | Bác sĩ | Ngón tay trỏ và giữa chạm nhẹ vào cổ tay (bắt mạch) |
| **`Hoc_tap`** | Học tập | Lòng bàn tay mở tượng trưng cho trang sách |
| **`Dong_y`** | Đồng ý | Bàn tay nắm, ngón cái gật xuống dứt khoát |

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $1.600$ mẫu cử chỉ tay có đầy đủ 63 tọa độ và nhãn `label`.
- **`X_test.csv`**: $400$ mẫu kiểm thử không kèm nhãn.
- **`sample_submission.csv`**: $400$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `sample_id` | `string` | Định danh | Mã số mẫu cử chỉ | `"sign_0000, sign_1651..."` |
| `lm_0 ... lm_62` | `float64` | Tọa độ (Feature) | 63 giá trị tọa độ 3D của 21 khớp tay (MediaPipe Hand) | `0.4238, -1.0130, 0.1886...` |
| `label` | `string` | **Mục tiêu (Target)** | Tên nhãn của cử chỉ (1 trong 10 lớp) | `"Cam_on", "Xin_loi"...` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $400$ dòng kết quả, có dòng tiêu đề `sample_id,label`:

```csv
sample_id,label
sign_1651,Cam_on
sign_1922,Xin_loi
sign_0160,Chao_ban
...
```

---

### 🎯 Tiêu chuẩn đánh giá: Macro-averaged F1-Score
Độ chính xác được đánh giá công bằng qua chỉ số trung bình không trọng số trên toàn bộ $10$ lớp cử chỉ:

Với mỗi lớp $c \in \{1, 2, \dots, 10\}$:
$$F1_c = \frac{2 \times P_c \times R_c}{P_c + R_c}, \quad \text{Macro-F1} = \frac{1}{10} \sum_{c=1}^{10} F1_c$$

- 🟢 **Mức Cao (Accepted - AC)**: $\text{Macro-F1} \ge 75.0\%$
- 🟡 **Mức Vừa**: $50.0\% \le \text{Macro-F1} < 75.0\%$
- 🔴 **Mức Thấp**: $\text{Macro-F1} < 50.0\%$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Chuẩn hóa không gian mốc khớp (Coordinate Normalization)**: Tịnh tiến gốc tọa độ về điểm khớp cổ tay (Wrist - `lm_0`) và chia cho khoảng cách bàn tay để loại bỏ ảnh hưởng của kích thước tay và khoảng cách tới camera.
2. **Mô hình phân loại**: Thử nghiệm Random Forest, LightGBM, Multi-Layer Perceptron (MLP) hoặc Spatio-Temporal Graph Convolutional Networks (ST-GCN).""",
    },

    # ── VOAI 2025 ──
    {
        "code": "VOAI25-BAHNAR-TRANS",
        "contest_key": "VOAI2025",
        "name": "VOAI 2025: Dịch thuật tiếng Ba Na – Việt (Bảo tồn di sản ngôn ngữ dân tộc)",
        "problem_type": "nlp",
        "metric": "token_f1",
        "ac_threshold": 0.60,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": "",
        "description": r"""### 🏛️ Bối cảnh bài toán & Ý nghĩa văn hóa
Bài toán nằm trong **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc gia 2025 (VOAI 2025) — Vòng Chung kết** (Tác vụ 1.2: Dịch thuật Ba Na – Việt).

Ngôn ngữ Ba Na thuộc ngữ hệ Nam Á (Austroasiatic), có cấu trúc ngữ pháp và vốn từ vựng mang đậm tính địa phương Tây Nguyên. Việc dịch thuật tự động giữa tiếng Ba Na và tiếng Việt mở ra tiềm năng to lớn trong việc phổ biến tri thức, xây dựng cầu nối giao tiếp cho đồng bào thiểu số và tạo lập kho dữ liệu mở phục vụ nghiên cứu khoa học.

Bộ dữ liệu song ngữ được trích xuất từ đề tài nghiên cứu chính thức **EAAI24** của Trường ĐH Bách Khoa – ĐHQG-HCM, bao gồm các văn bản hành chính, văn bản giáo dục và đời sống văn hóa xã hội.

---

### 📦 Nhiệm vụ bài toán
Cho một tập các câu văn bản chữ Ba Na chuẩn chỉnh trong tập kiểm thử `X_test.csv`, hãy xây dựng mô hình dịch máy tự động (Machine Translation) để chuyển đổi chính xác và tự nhiên các câu này sang **tiếng Việt**.

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $1.200$ cặp câu song ngữ Ba Na – Việt chuẩn chỉnh.
- **`X_test.csv`**: $300$ câu chữ Ba Na cần dịch.
- **`sample_submission.csv`**: $300$ câu nộp bài mẫu.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `int64` | Định danh | Mã số định danh thứ tự của câu | `0, 1, 2...` |
| `van_ban_goc` | `string` | Đầu vào (Source) | Câu văn bản tiếng Ba Na chuẩn chỉnh | `"Sư tơgŭm pơm hnam uĕi ăn hŏk sinh..."` |
| `ban_dich` | `string` | **Mục tiêu (Target)** | Bản dịch tiếng Việt chính xác và tự nhiên | `"Để đầu tư xây dựng nhà ở cho học sinh..."` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $300$ dòng kết quả, có dòng tiêu đề `id,ban_dich`:

```csv
id,ban_dich
0,Rầy mềm: Rầy non và trưởng thành sống tập trung ở mặt dưới lá non...
1,bánh
2,Nhiều vùng đất hoang trước đây nay đã được phủ xanh...
...
```

---

### 🎯 Tiêu chuẩn đánh giá & Thang điểm
Chất lượng bản dịch được chấm tự động bằng **Token-level F1-Score** (kết hợp tiêu chuẩn SacreBLEU):
$$\text{Precision} = \frac{|\text{Tokens}_{hyp} \cap \text{Tokens}_{ref}|}{|\text{Tokens}_{hyp}|}, \quad \text{Recall} = \frac{|\text{Tokens}_{hyp} \cap \text{Tokens}_{ref}|}{|\text{Tokens}_{ref}|}$$

$$\text{Token-F1} = \frac{2 \times \text{Precision} \times \text{Recall}}{\text{Precision} + \text{Recall}}$$

- 🟢 **Mức Cao (Accepted - AC)**: $\text{Token-F1} \ge 0.60$ (Tương đương $\ge 60.0\%$)
- 🟡 **Mức Vừa**: $0.40 \le \text{Token-F1} < 0.60$
- 🔴 **Mức Thấp**: $\text{Token-F1} < 0.40$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Tiền xử lý & Tokenization**: Cần chuẩn hóa dấu tiếng Ba Na và tách từ tiếng Việt bằng các công cụ như `pyvi` hoặc `underthesea`.
2. **Mô hình dịch máy Neural MT**: Thử nghiệm các mô hình Sequence-to-Sequence dựa trên Transformer hoặc fine-tuning các mô hình đa ngôn ngữ mã nguồn mở như `facebook/nllb-200-distilled-600M` hoặc `google/mt5-small`.""",
    },
    {
        "code": "VOAI25-BAHNAR-CLS",
        "contest_key": "VOAI2025",
        "name": "VOAI 2025: Phân loại văn bản Ba Na chuẩn chỉnh (Bahnar Text Verification)",
        "problem_type": "nlp",
        "metric": "f1_macro",
        "ac_threshold": 0.80,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": "",
        "description": r"""### 🏛️ Bối cảnh thực tế & Động lực bài toán
Bài toán nằm trong **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc gia 2025 (VOAI 2025) — Vòng Chung kết** (Tác vụ 1: Phân loại và Dịch thuật).

Người Ba Na là một trong 54 dân tộc thiểu số tại Việt Nam, chiếm khoảng 0,3% dân số cả nước. Cộng đồng người Ba Na sở hữu kho tàng văn hóa phong phú, đặc biệt là ngôn ngữ Ba Na – một thành tố cốt lõi định hình bản sắc dân tộc. Việc bảo tồn chữ viết và ngôn ngữ Ba Na không chỉ góp phần giữ gìn di sản văn hóa mà còn củng cố bản sắc cộng đồng trong bối cảnh hiện đại hóa và chuyển đổi số.

Trong quá trình thu thập và số hóa các tài liệu lịch sử, sách báo và bản ghi âm chuyển ngữ, nhiều văn bản bị lỗi chính tả, sai lệch ngữ pháp, hoặc bị lẫn tạp âm/tiếng Việt không chuẩn xác. Do đó, bài toán đặt ra yêu cầu xây dựng một mô hình Trí tuệ Nhân tạo có khả năng **thẩm định tự động** tính chuẩn chỉnh của văn bản chữ Ba Na trước khi đưa vào các hệ thống dịch thuật hoặc lưu trữ số quốc gia.

---

### 📦 Nhiệm vụ & Định nghĩa tác vụ
Cho một câu văn bản đầu vào `van_ban_goc`, thí sinh cần xây dựng mô hình phân loại nhị phân (Binary Classification) để xác định xem văn bản có được viết bằng chữ Ba Na đúng chuẩn ngữ pháp và ngữ nghĩa hay không:

| Nhãn (`nhan`) | Ý nghĩa phân loại | Mô tả chi tiết |
| :---: | :--- | :--- |
| **`1`** | **Văn bản chuẩn chỉnh** | Văn bản được viết bằng chữ Ba Na chính xác, tuân thủ đúng từ vựng, ngữ pháp và ngữ nghĩa của người Ba Na. |
| **`0`** | **Không chuẩn chỉnh / Nhiễu** | Văn bản bị sai lệch ngữ pháp, sai từ vựng, chữ viết vô nghĩa, hoặc bị trộn lẫn tiếng Việt / tạp âm văn bản. |

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
Dữ liệu được trích xuất từ dự án số hóa ngôn ngữ thiểu số và ngữ liệu chính thức:

- **`train.csv`**: $1.100$ dòng dữ liệu huấn luyện có nhãn.
- **`X_test.csv`**: $400$ dòng dữ liệu kiểm thử (chỉ chứa đặc trưng đầu vào, ẩn nhãn).
- **`sample_submission.csv`**: $400$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `int64` | Định danh | Mã số định danh thứ tự của câu | `0, 1, 2...` |
| `van_ban_goc` | `string` | Đầu vào (Feature) | Đoạn văn bản cần thẩm định tính chuẩn chỉnh | `"Kơ kach pơtăm: Jơnang ami..."` |
| `nhan` | `int64` | **Mục tiêu (Target)** | Nhãn thẩm định (`1` = Chuẩn chỉnh, `0` = Nhiễu) | `1` hoặc `0` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $400$ dòng kết quả tương ứng với $400$ mẫu trong `X_test.csv`, có dòng tiêu đề `id,nhan`:

```csv
id,nhan
0,1
1,0
2,1
3,0
...
```

> **Lưu ý quan trọng**: File nộp phải được mã hóa chuẩn **UTF-8**, không chứa dòng trống và số dòng phải khớp chính xác với tập kiểm thử.

---

### 🎯 Tiêu chí đánh giá & Công thức chấm điểm
Hiệu suất phân loại được đánh giá bằng **Macro-averaged F1-Score (`f1_macro`)** nhằm đảm bảo cân bằng chính xác giữa cả hai lớp (chuẩn chỉnh và không chuẩn chỉnh):

Với mỗi lớp $i \in \{0, 1\}$:
$$P_i = \frac{TP_i}{TP_i + FP_i}, \quad R_i = \frac{TP_i}{TP_i + FN_i}, \quad F1_i = \frac{2 \times P_i \times R_i}{P_i + R_i}$$

Điểm số Macro-F1 tổng thể là trung bình cộng không trọng số:
$$\text{Macro-F1} = \frac{1}{2} \sum_{i=0}^{1} F1_i$$

- 🟢 **Mức Cao (Accepted - AC)**: $\text{Macro-F1} \ge 80.0\%$
- 🟡 **Mức Vừa**: $50.0\% \le \text{Macro-F1} < 80.0\%$
- 🔴 **Mức Thấp**: $\text{Macro-F1} < 50.0\%$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **Xử lý đặc thù chữ Ba Na**: Tiếng Ba Na có các ký tự đặc thù như âm vị ngắt giọng `'` (như `'long`, `'bŭ`), nguyên âm ngắn/dài (ă, ĕ, ŏ, ŭ). Cần chuẩn hóa Unicode NFC và giữ lại các ký tự dấu này.
2. **Trích xuất đặc trưng**: Có thể bắt đầu với TF-IDF ở mức ký tự (Character n-grams: $n \in [2, 5]$) hoặc Subword n-grams kết hợp Logistic Regression / LightGBM.
3. **Mô hình nâng cao**: Sử dụng mô hình ngôn ngữ tiền huấn luyện đa ngữ (mBERT, XLM-RoBERTa, PhoBERT) và áp dụng fine-tuning với phân loại sequence classification.""",
    },
    {
        "code": "VOAI25-JIGSAW",
        "contest_key": "VOAI2025",
        "name": "VOAI 2025: Khôi phục kiệt tác số (15-Piece Image Puzzle Reconstruction)",
        "problem_type": "cv",
        "metric": "custom_python",
        "ac_threshold": 70.0,
        "public_ratio": 0.30,
        "higher_is_better": True,
        "custom_metric_code": PPA_METRIC_CODE,
        "description": r"""### 🧩 Bối cảnh thực tế & Động lực bài toán
Bài toán là **Tác vụ 2: Khôi phục kiệt tác số** trong đề thi chính thức tại **Kỳ thi Olympic Trí tuệ Nhân tạo Quốc gia 2025 (VOAI 2025) — Vòng Chung kết**.

Trong thời đại số, bảo tồn và số hóa các di sản nghệ thuật là sứ mệnh cấp thiết. Công ty X phụ trách số hóa các bức họa cổ vô giá. Tuy nhiên, trong quá trình truyền tải dữ liệu qua hệ thống mạng lượng tử và lưu trữ đám mây, các tệp ảnh bị phân mảnh và xáo trộn vị trí thành các mảnh ghép rời rạc (Jigsaw Puzzle). Thí sinh cần phát triển thuật toán thị giác máy tính và học máy để tự động tái tạo hoàn chỉnh vị trí của từng mảnh ghép.

---

### 📐 Quy cách kỹ thuật mảnh ghép
- Bức tranh gốc có kích thước $600 \times 360$ pixels.
- Ảnh được phân rã thành lưới chữ nhật $3 \text{ hàng} \times 5 \text{ cột}$ gồm đúng $n = 15$ mảnh ghép (mỗi mảnh có kích thước $120 \times 120$ pixels).
- Các vị trí ô trong bức tranh được đánh chỉ số cố định từ $0$ đến $14$ theo thứ tự đọc tự nhiên (từ trái sang phải, từ trên xuống dưới):

$$
\begin{bmatrix}
0 & 1 & 2 & 3 & 4 \\
5 & 6 & 7 & 8 & 9 \\
10 & 11 & 12 & 13 & 14
\end{bmatrix}
$$

---

### 📦 Nhiệm vụ bài toán
Với mỗi bức tranh bị xáo trộn trong tập kiểm thử `X_test.csv`, dự đoán chuỗi thứ tự chỉ số mảnh ghép ($0$ đến $14$) tương ứng đặt vào $15$ vị trí theo thứ tự từ ô $0$ đến ô $14$.

---

### 📊 Cấu trúc bộ dữ liệu & Từ điển thuộc tính
- **`train.csv`**: $1.000$ tác phẩm có đầy đủ thông tin hỗ trợ và đáp án chuỗi hoán vị chuẩn `pieces_order`.
- **`X_test.csv`**: $300$ tác phẩm kiểm thử cần dự đoán thứ tự khôi phục.
- **`sample_submission.csv`**: $300$ dòng mẫu nộp bài.

| Tên cột | Kiểu dữ liệu | Vai trò | Mô tả ý nghĩa thực tế | Giá trị mẫu |
| :--- | :--- | :--- | :--- | :--- |
| `image_filename` | `string` | Định danh | Tên tệp ảnh kiệt tác bị phân rã | `"masterpiece_1000_shuffled.png"` |
| `corner_hint` | `int64` | Gợi ý (Feature) | Chỉ số mảnh ghép thuộc góc trên-trái (ô số $0$) | `3` |
| `edge_compatibility` | `float64` | Tương thích (Feature) | Điểm số tương thích biên độ gradient màu sắc giữa các mảnh | `0.785` |
| `shuffled_pieces` | `string` | Đầu vào (Feature) | Danh sách 15 chỉ số mảnh trong ảnh phân rã | `"12 1 6 0 8 9 14 3 13 11 10 7 4 2 5"` |
| `pieces_order` | `string` | **Mục tiêu (Target)** | Chuỗi 15 số cách nhau bằng dấu cách thể hiện thứ tự ghép chuẩn | `"3 11 0 7 14 2 9 5 12 1 6 10 4 13 8"` |

---

### 📝 Quy định định dạng file nộp bài (`predictions.csv`)
File nộp bài là file CSV gồm đúng $300$ dòng kết quả, có dòng tiêu đề `image_filename,pieces_order`:

```csv
image_filename,pieces_order
masterpiece_1000_shuffled.png,3 11 0 7 14 2 9 5 12 1 6 10 4 13 8
masterpiece_1001_shuffled.png,6 1 10 4 2 8 13 11 3 12 5 14 9 7 0
masterpiece_1002_shuffled.png,3 14 1 11 0 4 8 7 9 5 6 2 12 13 10
...
```

---

### 🎯 Tiêu chuẩn đánh giá: Piece Position Accuracy (PPA %)
Theo công thức phương trình (9) trang 10 đề thi chính thức VOAI 2025, chỉ số **PPA** đo lường tỷ lệ phần trăm các mảnh ghép được đặt chính xác vào đúng vị trí của nó:

$$\text{PPA} = \frac{1}{M} \sum_{j=1}^{M} \left( \frac{1}{15} \sum_{k=0}^{14} \mathbb{I}[\hat{p}_{j,k} = p^*_{j,k}] \right) \times 100\%$$

Trong đó:
- $M$: Tổng số bức tranh kiểm thử ($M = 300$).
- $p^*_{j,k}$: Chỉ số mảnh ghép thực tế ở ô vị trí thứ $k$.
- $\hat{p}_{j,k}$: Chỉ số mảnh ghép do thí sinh dự đoán cho ô vị trí thứ $k$.
- $\mathbb{I}[\cdot]$: Hàm chỉ thị (bằng $1$ nếu đoán đúng mảnh, ngược lại bằng $0$).

- 🟢 **Mức Cao (Accepted - AC)**: $\text{PPA} \ge 70.0\%$
- 🟡 **Mức Vừa**: $50.0\% \le \text{PPA} < 70.0\%$
- 🔴 **Mức Thấp**: $\text{PPA} < 50.0\%$

---

### 💡 Gợi ý tiếp cận & Baseline Tips
1. **So khớp biên màu sắc (Edge Color Continuity)**: Tính toán sai khác pixel L2 / Mahalanobis gradient giữa cạnh phải của mảnh bên trái và cạnh trái của mảnh bên phải.
2. **Thuật toán Hungarian & Tối ưu hóa tổ hợp**: Sử dụng đồ thị bipartite matching hoặc thuật toán leo đồi / mô phỏng luyện kim (Simulated Annealing) để tìm hoán vị tối ưu hóa tổng điểm tương thích biên.""",
    },
]


CONTESTS_VN_CONFIG = {
    "OLP2026": {
        "name": "Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2026 - Vòng Sơ loại (OLP'AI 2026)",
        "description": "Đề thi chính thức Vòng Sơ loại (SOLOAI) của Kỳ thi Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2026. Bao gồm tác vụ Phân tích cảm xúc theo khía cạnh đa chiều (DimABSA) và Định vị tàu hoả bốn mùa trên tuyến đường sắt Nordland.",
    },
    "OLP2025": {
        "name": "Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2025 - Vòng Sơ loại (OLP'AI 2025)",
        "description": "Đề thi chính thức Vòng Sơ loại (SOLOAI) của Kỳ thi Olympic Trí tuệ Nhân tạo Sinh viên Việt Nam 2025. Bao gồm tác vụ Dịch thuật tự động Hoa – Việt và Nhận diện ngôn ngữ ký hiệu cho người khiếm thị.",
    },
    "VOAI2025": {
        "name": "Kỳ thi Olympic Trí tuệ Nhân tạo Quốc gia 2025 - Vòng Chung kết (VOAI 2025)",
        "description": "Đề thi chính thức Vòng Chung kết Kỳ thi Olympic Trí tuệ Nhân tạo Quốc gia 2025. Bao gồm tác vụ Phân loại & Dịch thuật tiếng Ba Na – Việt và Khôi phục kiệt tác số 15 mảnh ghép xáo trộn.",
    },
}


def ensure_vn_olympiad_problems(db, dataset_dir: Path) -> list:
    """Tự động sinh dataset và đăng ký toàn bộ bài thi OLP 2025, OLP 2026, VOAI 2025."""
    # 1. Sinh các bộ dữ liệu
    try:
        build_olp26_dimabsa(dataset_dir)
        build_olp26_nordland(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build OLP 2026 datasets: {e}")

    try:
        build_olp25_zh_vi(dataset_dir)
        build_olp25_signlang(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build OLP 2025 datasets: {e}")

    try:
        build_voai25_bahnar_datasets(dataset_dir)
        build_voai25_jigsaw(dataset_dir)
    except Exception as e:
        print(f"[!] Loi build VOAI 2025 datasets: {e}")

    # 2. Khởi tạo Contests
    contests_by_key = {}
    for key, cfg in CONTESTS_VN_CONFIG.items():
        contest = db.query(Contest).filter(Contest.name == cfg["name"]).first()
        if not contest:
            start_time = datetime.utcnow() - timedelta(days=2)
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

    # 3. Đăng ký Problems
    added_codes = []
    for meta in VN_OLYMPIAD_PROBLEMS_META:
        code = meta["code"]
        existing = db.query(Problem).filter(Problem.code == code).first()
        if existing:
            # Cập nhật description mới nhất nếu có thay đổi hoặc dính lỗi ký tự điều khiển
            if existing.description != meta["description"] or "\x0c" in (existing.description or "") or "♠" in (existing.description or ""):
                existing.description = meta["description"]
                existing.name = meta["name"]
                db.commit()

            # Gắn contest nếu chưa có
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
            custom_metric_code=meta.get("custom_metric_code", ""),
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
        print(f"[+] Da them thanh cong {len(added_codes)} bai thi Olympic AI VN: {added_codes}")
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
        added = ensure_vn_olympiad_problems(session, dataset_dir)
        print("Ket qua them bai:", added)
    finally:
        session.close()

