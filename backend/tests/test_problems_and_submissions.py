"""
Test Suite: Problems & Submissions API
Kiem tra danh sach bai tap, tai ve dataset, submit giai phap,
tinh diem truc tiep, gioi han so lan nop trong ngay va bang xep hang (Leaderboard).
"""
import io
import pytest
from datetime import datetime
from pathlib import Path
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from main import app, get_db, hash_password
from models import Base, User, Problem, Submission

from tests.conftest import TestingSessionLocal, test_engine

client = TestClient(app)

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = BASE_DIR / "datasets"


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()

    admin = User(
        username="admin",
        email="admin@aijudge.vn",
        password_hash=hash_password("admin123456"),
        is_admin=True,
        is_active=True,
    )
    user1 = User(
        username="contestant_01",
        email="c1@aijudge.vn",
        password_hash=hash_password("pass123456"),
        is_admin=False,
        is_active=True,
    )
    # Problem test AI-001 (Titanic)
    p1 = Problem(
        code="AI-001",
        name="Titanic Survival",
        description="Predict survivors",
        problem_type="classification",
        metric="accuracy",
        ac_threshold=0.8,
        max_submissions_per_day=3,
        train_file="AI-001/train.csv",
        test_file="AI-001/X_test.csv",
        answer_file="AI-001/y_answer.csv",
        public_ratio=0.3,
        is_active=True,
    )
    # Problem test Regression AI-005 (Boston Housing)
    p2 = Problem(
        code="AI-005",
        name="Boston Housing Price",
        description="Predict house price",
        problem_type="regression",
        metric="rmse",
        ac_threshold=3.0,
        max_submissions_per_day=3,
        train_file="AI-005/train.csv",
        test_file="AI-005/X_test.csv",
        answer_file="AI-005/y_answer.csv",
        public_ratio=0.3,
        is_active=True,
    )
    db.add_all([admin, user1, p1, p2])
    db.commit()
    db.close()


def get_token(username, password):
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    return res.json()["access_token"]


class TestProblemsAPI:
    """Kiem tra cac endpoint doc va tai dataset bai tap."""

    def test_list_problems(self):
        res = client.get("/api/problems")
        assert res.status_code == 200
        data = res.json()
        assert data["total"] == 2
        assert len(data["items"]) == 2

    def test_search_problem_by_code_and_name(self):
        res = client.get("/api/problems?search=Titanic")
        assert res.status_code == 200
        assert res.json()["total"] == 1
        assert res.json()["items"][0]["code"] == "AI-001"

    def test_filter_problem_by_type(self):
        res = client.get("/api/problems?type=regression")
        assert res.status_code == 200
        assert res.json()["total"] == 1
        assert res.json()["items"][0]["code"] == "AI-005"

    def test_get_problem_detail(self):
        res = client.get("/api/problems/AI-001")
        assert res.status_code == 200
        data = res.json()
        assert data["code"] == "AI-001"
        assert data["metric"] == "accuracy"

    def test_download_datasets(self):
        # Download train
        res_train = client.get("/api/problems/AI-001/download/train")
        assert res_train.status_code == 200
        assert "text/csv" in res_train.headers["content-type"]
        assert len(res_train.text) > 50

        # Download test
        res_test = client.get("/api/problems/AI-001/download/test")
        assert res_test.status_code == 200
        assert "text/csv" in res_test.headers["content-type"]
        assert len(res_test.text) > 50


class TestSubmissionsAndScoringAPI:
    """Kiem tra nop bai, cham diem truc tiep, leaderboard va daily limit."""

    def test_submit_valid_predictions_classification(self):
        token = get_token("contestant_01", "pass123456")
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        # Ground truth has 223 rows + 1 header
        lines = [line.strip() for line in ans_text.splitlines() if line.strip()]
        truth_lines = lines[1:]

        # Submit perfect predictions as text
        payload = {"text": "\n".join(truth_lines), "description": "Baseline Model"}
        res = client.post(
            "/api/problems/AI-001/submit",
            data=payload,
            headers={"Authorization": f"Bearer {token}"}
        )
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "high"
        assert data["public_score"] == 1.0
        assert data["remaining_today"] == 2

    def test_submit_wrong_row_count_does_not_consume_daily_limit(self):
        token = get_token("contestant_01", "pass123456")
        payload = {"text": "1\n0\n1", "description": "Incomplete sub"}
        res = client.post(
            "/api/problems/AI-001/submit",
            data=payload,
            headers={"Authorization": f"Bearer {token}"}
        )
        assert res.status_code == 422
        assert "Số dòng không khớp" in res.json()["detail"]

        # Kiem tra xem co bi tru luot nop khong:
        # Nop 1 bai dung hop le de kiem tra remaining_today van la 2 (vi chua tieu ton luot nao)
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]
        res_valid = client.post(
            "/api/problems/AI-001/submit",
            data={"text": "\n".join(truth_lines)},
            headers={"Authorization": f"Bearer {token}"}
        )
        assert res_valid.status_code == 200
        assert res_valid.json()["remaining_today"] == 2  # 3 - 1 = 2

    def test_submit_exceeding_daily_limit(self):
        token = get_token("contestant_01", "pass123456")
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]
        sub_body = {"text": "\n".join(truth_lines)}

        # Max submissions per day is 3
        r1 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {token}"})
        assert r1.status_code == 200
        r2 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {token}"})
        assert r2.status_code == 200
        r3 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {token}"})
        assert r3.status_code == 200

        # 4th submission should be blocked
        r4 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {token}"})
        assert r4.status_code == 429
        assert "giới hạn" in r4.json()["detail"]

    def test_leaderboard_accuracy_descending(self):
        # Register second contestant
        db = TestingSessionLocal()
        u2 = User(username="contestant_02", email="c2@aijudge.vn", password_hash=hash_password("pass123456"), is_active=True)
        db.add(u2)
        db.commit()
        db.close()

        t1 = get_token("contestant_01", "pass123456")
        t2 = get_token("contestant_02", "pass123456")

        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]

        # u1 submits perfect
        client.post("/api/problems/AI-001/submit", data={"text": "\n".join(truth_lines)}, headers={"Authorization": f"Bearer {t1}"})

        # u2 submits inverted (all wrong)
        inverted = ["0" if x == "1" else "1" for x in truth_lines]
        client.post("/api/problems/AI-001/submit", data={"text": "\n".join(inverted)}, headers={"Authorization": f"Bearer {t2}"})

        lb = client.get("/api/problems/AI-001/leaderboard?type=public").json()
        assert len(lb["entries"]) == 2
        assert lb["entries"][0]["username"] == "contestant_01"
        assert lb["entries"][0]["best_score"] == 1.0
        assert lb["entries"][1]["username"] == "contestant_02"
        assert lb["entries"][1]["best_score"] == 0.0

    def test_leaderboard_regression_rmse_ascending(self):
        # For RMSE, lower score must rank higher!
        t1 = get_token("contestant_01", "pass123456")
        ans_text = (DATASET_DIR / "AI-005" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]

        # Submit perfect -> RMSE = 0.0
        client.post("/api/problems/AI-005/submit", data={"text": "\n".join(truth_lines)}, headers={"Authorization": f"Bearer {t1}"})

        lb = client.get("/api/problems/AI-005/leaderboard?type=public").json()
        assert len(lb["entries"]) == 1
        assert lb["entries"][0]["username"] == "contestant_01"
        assert lb["entries"][0]["best_score"] == 0.0

    def test_submission_download_and_preview(self):
        # 1. Register contestant 2
        db = TestingSessionLocal()
        u2 = User(username="contestant_02", email="c2@aijudge.vn", password_hash=hash_password("pass123456"), is_active=True)
        db.add(u2)
        db.commit()
        db.close()

        t1 = get_token("contestant_01", "pass123456")
        t2 = get_token("contestant_02", "pass123456")

        # Contestant 1 submits
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        sub_res = client.post("/api/problems/AI-001/submit", data={"text": ans_text, "description": "My test submission"}, headers={"Authorization": f"Bearer {t1}"})
        assert sub_res.status_code == 200
        sub_id = sub_res.json()["submission_id"]

        # 2. Check /api/submissions?mine=true
        mine_res = client.get("/api/submissions?mine=true", headers={"Authorization": f"Bearer {t1}"})
        assert mine_res.status_code == 200
        assert mine_res.json()["total"] >= 1
        sub_item = mine_res.json()["items"][0]
        assert sub_item["can_download"] is True

        # 3. Contestant 1 downloads their own submission
        dl_res = client.get(f"/api/submissions/{sub_id}/download", headers={"Authorization": f"Bearer {t1}"})
        assert dl_res.status_code == 200
        assert "Survived" in dl_res.text
        assert "attachment" in dl_res.headers.get("content-disposition", "")

        # 4. Contestant 1 downloads via ?token= query parameter
        dl_token_res = client.get(f"/api/submissions/{sub_id}/download?token={t1}")
        assert dl_token_res.status_code == 200

        # 5. Contestant 1 previews their submission
        prev_res = client.get(f"/api/submissions/{sub_id}/preview", headers={"Authorization": f"Bearer {t1}"})
        assert prev_res.status_code == 200
        assert prev_res.json()["total_lines"] > 0
        assert len(prev_res.json()["preview_lines"]) <= 30

        # 6. Security: Contestant 2 tries to download Contestant 1's submission -> 403 Forbidden
        dl_c2_res = client.get(f"/api/submissions/{sub_id}/download", headers={"Authorization": f"Bearer {t2}"})
        assert dl_c2_res.status_code == 403

        # 7. Security: Contestant 2 tries to preview Contestant 1's submission -> 403 Forbidden
        prev_c2_res = client.get(f"/api/submissions/{sub_id}/preview", headers={"Authorization": f"Bearer {t2}"})
        assert prev_c2_res.status_code == 403

        # 8. Unauthenticated download attempt -> 401
        dl_anon_res = client.get(f"/api/submissions/{sub_id}/download")
        assert dl_anon_res.status_code == 401

    def test_submission_cooldown_rate_limit(self, monkeypatch):
        import main
        monkeypatch.setattr(main, "SUBMISSION_COOLDOWN_SECONDS", 10)
        t1 = get_token("contestant_01", "pass123456")
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]
        sub_body = {"text": "\n".join(truth_lines), "description": "Cooldown test"}

        # 1. First submission succeeds
        r1 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {t1}"})
        assert r1.status_code == 200

        # 2. Immediate second submission triggers 429 Cooldown
        r2 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {t1}"})
        assert r2.status_code == 429
        assert "Thao tác quá nhanh" in r2.json()["detail"]

        # 3. Admin is exempt from cooldown
        t_admin = get_token("admin", "admin123456")
        r_admin1 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {t_admin}"})
        assert r_admin1.status_code == 200
        r_admin2 = client.post("/api/problems/AI-001/submit", data=sub_body, headers={"Authorization": f"Bearer {t_admin}"})
        assert r_admin2.status_code == 200
