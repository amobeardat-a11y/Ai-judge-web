"""
Test Suite: Concurrency & Stress Testing
Kiem tra kha nang chiu tai khi nhieu thi sinh nop bai va truy van bang xep hang dong thoi.
"""
import concurrent.futures
import pytest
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

    # Create 10 contestants
    users = []
    for i in range(1, 11):
        users.append(User(
            username=f"contestant_{i:02d}",
            email=f"c{i}@aijudge.vn",
            password_hash=hash_password("pass123456"),
            is_active=True,
        ))
    
    # Create test problem
    prob = Problem(
        code="AI-001",
        name="Titanic Survival",
        problem_type="classification",
        metric="accuracy",
        ac_threshold=0.8,
        max_submissions_per_day=50,
        train_file="AI-001/train.csv",
        test_file="AI-001/X_test.csv",
        answer_file="AI-001/y_answer.csv",
        public_ratio=0.3,
        is_active=True,
    )
    db.add_all(users + [prob])
    db.commit()
    db.close()


class TestConcurrency:
    """Kiem tra hoat dong da luong dong thoi."""

    def test_concurrent_logins_and_submissions(self):
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [l.strip() for l in ans_text.splitlines() if l.strip()][1:]
        sub_body = {"text": "\n".join(truth_lines), "description": "Stress Test Model"}

        def user_flow(user_idx):
            username = f"contestant_{user_idx:02d}"
            # 1. Login
            r_login = client.post("/api/auth/login", json={"username": username, "password": "pass123456"})
            assert r_login.status_code == 200, f"Login failed for {username}"
            token = r_login.json()["access_token"]

            # 2. Submit
            r_sub = client.post(
                "/api/problems/AI-001/submit",
                data=sub_body,
                headers={"Authorization": f"Bearer {token}"}
            )
            assert r_sub.status_code == 200, f"Submit failed for {username}: {r_sub.text}"
            
            # 3. View Leaderboard
            r_lb = client.get("/api/problems/AI-001/leaderboard")
            assert r_lb.status_code == 200

            return r_sub.json()["public_score"]

        # Chay 10 thi sinh dong thoi voi ThreadPoolExecutor
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
            futures = [executor.submit(user_flow, i) for i in range(1, 11)]
            scores = [f.result() for f in futures]

        assert len(scores) == 10
        assert all(s == 1.0 for s in scores)

        # Kiem tra Leaderboard co du 10 nguoi
        lb_res = client.get("/api/problems/AI-001/leaderboard").json()
        assert len(lb_res["entries"]) == 10

    def test_same_user_cannot_race_past_daily_limit(self):
        db = TestingSessionLocal()
        problem = db.query(Problem).filter(Problem.code == "AI-001").first()
        problem.max_submissions_per_day = 1
        db.commit()
        db.close()

        login = client.post(
            "/api/auth/login",
            json={"username": "contestant_01", "password": "pass123456"},
        )
        token = login.json()["access_token"]
        ans_text = (DATASET_DIR / "AI-001" / "y_answer.csv").read_text(encoding="utf-8")
        truth_lines = [line.strip() for line in ans_text.splitlines() if line.strip()][1:]
        request_args = {
            "data": {"text": "\n".join(truth_lines)},
            "headers": {"Authorization": f"Bearer {token}"},
        }

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(executor.map(
                lambda _: client.post("/api/problems/AI-001/submit", **request_args),
                range(2),
            ))

        assert sorted(response.status_code for response in responses) == [200, 429]
