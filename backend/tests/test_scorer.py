"""
Test Suite: Scorer Module
Kiem tra toan bo logic cham diem, xu ly header, dinh dang CSV va cac edge cases.
"""
import pytest
from pathlib import Path
from scorer import (
    score_submission,
    accuracy,
    f1_macro,
    f1_binary,
    f1_weighted,
    rmse,
    mae,
    auc_roc,
    smape,
    quadratic_weighted_kappa,
    _detect_and_parse_csv,
    _detect_header,
    extract_prediction_values,
    extract_ground_truth_values,
    determine_verdict,
    metric_higher_is_better,
)

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = BASE_DIR / "datasets"


def test_contest_split_is_fixed_per_problem():
    truth = "label\n" + "\n".join(str(i % 2) for i in range(20))
    preds = "prediction\n" + "\n".join(
        str(i % 2) if i < 10 else str((i + 1) % 2) for i in range(20)
    )
    scores = {
        score_submission(preds, truth, "accuracy", 0.3, sid, uid, 99, True)["public_score"]
        for sid, uid in ((1, 1), (2, 1), (3, 9), (50, 22))
    }
    assert len(scores) == 1


def test_custom_metric_runs_and_unknown_metric_fails_closed():
    code = "def compute_score(y_true, y_pred):\n    return float((y_true == y_pred).mean())"
    result = score_submission(
        "prediction\n0\n1\n0\n1",
        "label\n0\n1\n1\n1",
        "custom_python",
        0.5,
        1,
        1,
        1,
        False,
        custom_metric_code=code,
        custom_higher_is_better=True,
    )
    assert result["status"] == "ok"
    assert 0.0 <= result["public_score"] <= 1.0

    unknown = score_submission("0\n1", "0\n1", "not_a_metric", 0.5, 1, 1, 1)
    assert unknown["status"] == "error"


def test_threshold_and_metric_direction_are_respected():
    assert determine_verdict(0.7, "accuracy", 0.95) == "medium"
    assert determine_verdict(0.7, "accuracy", 0.6) == "high"
    assert determine_verdict(4.0, "rmse", 3.0) == "medium"
    assert metric_higher_is_better("smape") is False
    assert metric_higher_is_better("log_loss") is False


def test_extra_prediction_row_is_not_silently_treated_as_header():
    result = score_submission("9\n0\n1", "label\n0\n1", "accuracy", 0.5, 1, 1, 1)
    assert result["status"] == "error"
    assert "Số dòng không khớp" in result["error"]


class TestMetricsCalculation:
    """Kiem tra tinh toan cac ham metric theo tieu chuan scikit-learn."""

    def test_accuracy_perfect_and_worst(self):
        assert accuracy(["1", "0", "1"], ["1", "0", "1"]) == 1.0
        assert accuracy(["0", "1", "0"], ["1", "0", "1"]) == 0.0
        assert accuracy(["1", "0"], ["1", "1"]) == 0.5
        assert accuracy([], []) == 0.0

    def test_f1_macro_balanced(self):
        # 2 classes: 0 and 1
        preds = ["1", "0", "1", "0"]
        truth = ["1", "0", "0", "1"]
        # cls 0: tp=1, fp=1, fn=1 -> f1 = 2/4 = 0.5
        # cls 1: tp=1, fp=1, fn=1 -> f1 = 2/4 = 0.5
        # macro = 0.5
        assert abs(f1_macro(preds, truth) - 0.5) < 1e-5

    def test_f1_binary(self):
        preds = ["1", "1", "0", "0"]
        truth = ["1", "0", "1", "0"]
        # pos = '1': tp=1, fp=1, fn=1 -> f1 = 2/(2+1+1) = 0.5
        assert abs(f1_binary(preds, truth) - 0.5) < 1e-5

    def test_rmse_and_mae(self):
        preds = ["10.0", "20.0"]
        truth = ["12.0", "16.0"]
        # diffs: -2, +4
        # MAE: (2 + 4) / 2 = 3.0
        # RMSE: sqrt((4 + 16)/2) = sqrt(10) = 3.162277
        assert abs(mae(preds, truth) - 3.0) < 1e-5
        assert abs(rmse(preds, truth) - 3.162277) < 1e-4

    def test_auc_roc_perfect_and_random(self):
        # Perfect separation:
        scores = ["0.9", "0.8", "0.2", "0.1"]
        truth = ["1", "1", "0", "0"]
        assert auc_roc(scores, truth) == 1.0

        # Inverted separation:
        scores_inv = ["0.1", "0.2", "0.8", "0.9"]
        assert auc_roc(scores_inv, truth) == 0.0

        # String classes (e.g. Malignant / Benign)
        scores_str = ["0.85", "0.15"]
        truth_str = ["M", "B"]
        assert auc_roc(scores_str, truth_str) == 1.0


class TestNewMetricsSmapeAndKappa:
    """Kiem tra metric moi: sMAPE va Quadratic Weighted Kappa."""

    def test_smape_perfect(self):
        assert abs(smape(["100", "200", "50"], ["100", "200", "50"])) < 1e-6

    def test_smape_known_value(self):
        # pred=110, truth=100: |10| / ((110+100)/2) = 10/105 -> ~9.5238%
        val = smape(["110"], ["100"])
        assert abs(val - (10.0 / 105.0 * 100.0)) < 1e-4

    def test_smape_symmetric(self):
        a = smape(["120"], ["100"])
        b = smape(["100"], ["120"])
        assert abs(a - b) < 1e-6

    def test_smape_length_mismatch(self):
        assert smape(["1", "2"], ["1"]) == float("inf")

    def test_kappa_perfect_agreement(self):
        assert abs(quadratic_weighted_kappa(["3", "4", "5", "6"], ["3", "4", "5", "6"]) - 1.0) < 1e-6

    def test_kappa_penalizes_far_errors(self):
        truth = ["3", "4", "5", "6", "7", "8"]
        near = ["4", "5", "6", "7", "8", "7"]
        far = ["8", "3", "8", "3", "3", "3"]
        assert quadratic_weighted_kappa(near, truth) > quadratic_weighted_kappa(far, truth)

    def test_kappa_length_mismatch(self):
        assert quadratic_weighted_kappa(["1", "2"], ["1"]) == 0.0

    def test_kappa_via_score_submission(self):
        sub = "quality\n3\n4\n5\n6\n7\n8\n"
        ans = "quality\n3\n4\n5\n6\n7\n8\n"
        res = score_submission(sub, ans, "quadratic_weighted_kappa", 0.30, 1, 1, problem_id=12)
        assert res["status"] != "error"
        assert res["higher_is_better"] is True
        assert abs(res["private_score"] - 1.0) < 1e-6

    def test_smape_via_score_submission(self):
        sub = "sales\n100\n200\n300\n400\n"
        ans = "sales\n100\n200\n300\n400\n"
        res = score_submission(sub, ans, "smape", 0.30, 1, 1, problem_id=16)
        assert res["status"] != "error"
        assert res["higher_is_better"] is False
        assert abs(res["private_score"]) < 1e-4


class TestHeaderDetectionAndParsing:
    """Kiem tra kha nang tu dong nhan dien header ma khong loai bo data hop le."""

    def test_categorical_without_header_not_dropped(self):
        # Fix cho bug header tren bai toan phan loai chuoi (VD: Iris, NLP)
        sub_csv = "setosa\nsetosa\nversicolor"
        rows = _detect_and_parse_csv(sub_csv)
        # Expected len = 3
        preds, err = extract_prediction_values(rows, expected_len=3)
        assert err is None
        assert len(preds) == 3
        assert preds == ["setosa", "setosa", "versicolor"]

    def test_categorical_with_header_dropped_properly(self):
        sub_csv = "species\nsetosa\nsetosa\nversicolor"
        rows = _detect_and_parse_csv(sub_csv)
        # Expected len = 3, raw rows = 4
        preds, err = extract_prediction_values(rows, expected_len=3)
        assert err is None
        assert len(preds) == 3
        assert preds == ["setosa", "setosa", "versicolor"]

    def test_kaggle_two_column_format(self):
        sub_csv = "PassengerId,Survived\n892,0\n893,1\n894,0"
        rows = _detect_and_parse_csv(sub_csv)
        preds, err = extract_prediction_values(rows, expected_len=3)
        assert err is None
        assert preds == ["0", "1", "0"]

    def test_different_delimiters(self):
        # Semicolon
        sub_semi = "id;prediction\n1;0.9\n2;0.1"
        rows_semi = _detect_and_parse_csv(sub_semi)
        preds_semi, _ = extract_prediction_values(rows_semi, expected_len=2)
        assert preds_semi == ["0.9", "0.1"]

        # Tab
        sub_tab = "id\tprediction\n1\t100\n2\t200"
        rows_tab = _detect_and_parse_csv(sub_tab)
        preds_tab, _ = extract_prediction_values(rows_tab, expected_len=2)
        assert preds_tab == ["100", "200"]


class TestScorerEdgeCases:
    """Kiem tra cac tinh huong ngoai le va loi input."""

    def test_empty_submission(self):
        res = score_submission("", "1\n0", "accuracy", 0.3, 1, 1)
        assert res["status"] == "error"
        assert "rỗng" in res["error"].lower()

    def test_row_count_mismatch(self):
        ans = "target\n1\n0\n1\n0"
        sub = "1\n0"  # only 2 rows instead of 4
        res = score_submission(sub, ans, "accuracy", 0.3, 1, 1)
        assert res["status"] == "error"
        assert "Số dòng không khớp" in res["error"]

    def test_nan_or_null_values(self):
        ans = "1\n0\n1"
        sub = "1\nNaN\n0"
        res = score_submission(sub, ans, "accuracy", 0.3, 1, 1)
        assert res["status"] == "error"
        assert "NaN" in res["error"] or "Null" in res["error"]

    def test_regression_with_string_predictions(self):
        ans = "10.5\n20.5"
        sub = "10.5\nabc"
        res = score_submission(sub, ans, "rmse", 0.3, 1, 1)
        assert res["status"] == "error"
        assert "số thực" in res["error"]

    def test_verdict_determination(self):
        assert determine_verdict(0.85, "accuracy", 0.8) == "high"
        assert determine_verdict(0.65, "accuracy", 0.8) == "medium"
        assert determine_verdict(0.30, "accuracy", 0.8) == "low"
        assert determine_verdict(2.1, "rmse", 3.0) == "high"
        assert determine_verdict(4.5, "rmse", 3.0) == "medium"
        assert determine_verdict(8.0, "rmse", 3.0) == "low"


class TestAll11BenchmarkProblemsScoring:
    """Chay test cham diem thuc te tren tat ca 11 bo du lieu AI-001 den AI-011."""

    @pytest.mark.parametrize("code,metric", [
        ("AI-001", "accuracy"),
        ("AI-002", "accuracy"),
        ("AI-003", "accuracy"),
        ("AI-004", "accuracy"),
        ("AI-005", "rmse"),
        ("AI-006", "f1_macro"),
        ("AI-007", "auc_roc"),
        ("AI-008", "rmse"),
        ("AI-009", "rmse"),
        ("AI-010", "accuracy"),
        ("AI-011", "auc_roc"),
    ])
    def test_benchmark_problem_perfect_submission(self, code, metric):
        ans_path = DATASET_DIR / code / "y_answer.csv"
        assert ans_path.exists(), f"Thieu file y_answer cho {code}"

        ans_text = ans_path.read_text(encoding="utf-8")
        ans_rows = _detect_and_parse_csv(ans_text)
        truth = extract_ground_truth_values(ans_rows)
        assert len(truth) > 0, f"Khong the doc ground truth cho {code}"

        # Nop dung 100% ground truth
        sub_text = "\n".join(truth)
        res = score_submission(sub_text, ans_text, metric, 0.3, 100, 1)

        assert res["status"] == "ok", f"Loi cham diem tren {code}: {res.get('error')}"
        if metric in ("accuracy", "f1_macro", "auc_roc"):
            assert res["public_score"] == 1.0, f"{code} expected 1.0, got {res['public_score']}"
        elif metric == "rmse":
            assert res["public_score"] == 0.0, f"{code} expected 0.0, got {res['public_score']}"
