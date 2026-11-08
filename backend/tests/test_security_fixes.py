import io
import pytest
from fastapi.testclient import TestClient
from main import app, _failed_login_attempts, _ttl_cache, hash_password, create_token, MAX_SUBMISSION_FILE_SIZE
from models import Base, User, Problem, Submission, Contest, ContestProblem
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tests.conftest import TestingSessionLocal, test_engine

client = TestClient(app)


@pytest.fixture
def test_setup():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    
    # Tạo user thường và admin
    user = User(username="contestant_test", email="contestant@test.vn", password_hash=hash_password("pass123"), is_admin=False)
    admin = User(username="admin_test", email="admin@test.vn", password_hash=hash_password("admin123"), is_admin=True)
    db.add_all([user, admin])
    db.commit()
    db.refresh(user)
    db.refresh(admin)
    
    # Tạo bài tập test
    prob = Problem(
        code="SEC-01",
        name="Bài tập test bảo mật",
        description="Mô tả bài tập",
        problem_type="classification",
        metric="accuracy",
        is_public=True,
        is_active=True,
        train_file="SEC-01/train.csv",
        test_file="SEC-01/test.csv",
        answer_file="SEC-01/answer.csv"
    )
    db.add(prob)
    db.commit()
    db.refresh(prob)

    user_token = create_token({"sub": user.username})
    admin_token = create_token({"sub": admin.username})

    yield {
        "db": db,
        "user": user,
        "admin": admin,
        "prob": prob,
        "user_token": user_token,
        "admin_token": admin_token,
        "user_headers": {"Authorization": f"Bearer {user_token}"},
        "admin_headers": {"Authorization": f"Bearer {admin_token}"}
    }
    db.close()


def test_serve_spa_path_traversal():
    """Kiểm tra không bị Path Traversal đọc trộm file bên ngoài thư mục static."""
    res = client.get("/../../backend/main.py")
    assert res.status_code in (200, 404)
    if res.status_code == 200:
        assert "AI Judge — FastAPI Main Application" not in res.text


def test_login_rate_limiting():
    """Kiểm tra chặn brute-force đăng nhập sau 5 lần thử sai liên tiếp."""
    _failed_login_attempts.clear()
    
    # 5 lần đầu thử sai mật khẩu -> 401
    for _ in range(5):
        res = client.post("/api/auth/login", json={"username": "non_existent_user_xyz", "password": "wrong_password"})
        assert res.status_code == 401
    
    # Lần thứ 6 phải bị chặn với 429 Too Many Requests
    res6 = client.post("/api/auth/login", json={"username": "non_existent_user_xyz", "password": "wrong_password"})
    assert res6.status_code == 429
    assert "Quá nhiều lần đăng nhập thất bại" in res6.json()["detail"]
    
    _failed_login_attempts.clear()


def test_private_leaderboard_requires_admin(test_setup):
    """Kiểm tra thí sinh bình thường không được xem bảng xếp hạng Private."""
    prob_code = test_setup["prob"].code
    # User thường gọi ?type=private -> bị 403
    res_user = client.get(f"/api/problems/{prob_code}/leaderboard?type=private", headers=test_setup["user_headers"])
    assert res_user.status_code == 403
    assert "Chỉ quản trị viên" in res_user.json()["detail"]

    # Admin gọi ?type=private -> thành công (200)
    res_admin = client.get(f"/api/problems/{prob_code}/leaderboard?type=private", headers=test_setup["admin_headers"])
    assert res_admin.status_code == 200


def test_private_score_masked_in_submissions(test_setup):
    """Kiểm tra điểm private bị ẩn (None) đối với người dùng không phải admin."""
    db = test_setup["db"]
    sub = Submission(
        user_id=test_setup["user"].id,
        problem_id=test_setup["prob"].id,
        status="AC",
        public_score=0.85,
        private_score=0.92,
        contest_id=None
    )
    db.add(sub)
    db.commit()

    # User thường xem danh sách bài nộp
    res = client.get("/api/submissions", headers=test_setup["user_headers"])
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) > 0
    for it in items:
        assert it["private_score"] is None

    # Admin xem danh sách bài nộp -> thấy điểm private
    res_admin = client.get("/api/submissions", headers=test_setup["admin_headers"])
    assert res_admin.status_code == 200
    admin_items = res_admin.json()["items"]
    assert any(it["private_score"] == 0.92 for it in admin_items)


def test_invalid_leaderboard_type_cannot_bypass_private_score(test_setup):
    db = test_setup["db"]
    db.add(Submission(
        user_id=test_setup["user"].id,
        problem_id=test_setup["prob"].id,
        status="high",
        public_score=0.1,
        private_score=0.99,
    ))
    db.commit()

    res = client.get(f"/api/problems/{test_setup['prob'].code}/leaderboard?type=bogus")
    assert res.status_code == 422
    assert "0.99" not in res.text


def test_private_contest_is_not_addressable_by_guest(test_setup):
    db = test_setup["db"]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    contest = Contest(
        name="Hidden contest",
        description="secret",
        start_time=now - timedelta(hours=1),
        end_time=now + timedelta(hours=1),
        is_public=False,
        private_revealed=False,
    )
    db.add(contest)
    db.commit()
    db.add(ContestProblem(contest_id=contest.id, problem_id=test_setup["prob"].id, order=1))
    db.commit()

    assert client.get(f"/api/contests/{contest.id}").status_code == 404
    assert client.get(f"/api/contests/{contest.id}/leaderboard").status_code == 404
    assert client.get(
        f"/api/contests/{contest.id}", headers=test_setup["admin_headers"]
    ).status_code == 200


def test_practice_submission_does_not_leak_into_contest_leaderboard(test_setup):
    db = test_setup["db"]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    contest = Contest(
        name="Isolated contest",
        start_time=now - timedelta(hours=1),
        end_time=now + timedelta(hours=1),
        is_public=True,
    )
    db.add(contest)
    db.commit()
    db.add(ContestProblem(contest_id=contest.id, problem_id=test_setup["prob"].id, order=1))
    db.add(Submission(
        user_id=test_setup["user"].id,
        problem_id=test_setup["prob"].id,
        contest_id=None,
        status="high",
        public_score=1.0,
        private_score=1.0,
        created_at=now,
    ))
    db.commit()

    res = client.get(f"/api/contests/{contest.id}/leaderboard")
    assert res.status_code == 200
    assert res.json()["entries"] == []


def test_top_users_counts_distinct_solved_problems(test_setup):
    db = test_setup["db"]
    for _ in range(3):
        db.add(Submission(
            user_id=test_setup["user"].id,
            problem_id=test_setup["prob"].id,
            status="high",
            public_score=1.0,
        ))
    db.commit()
    _ttl_cache.clear()

    res = client.get("/api/top-users")
    row = next(item for item in res.json() if item["username"] == test_setup["user"].username)
    assert row["submissions"] == 3
    assert row["solved"] == 1


def test_contest_times_are_normalized_to_utc(test_setup):
    payload = {
        "name": "Timezone contest",
        "description": "UTC normalization",
        "start_time": "2026-11-08T15:00:00+07:00",
        "end_time": "2026-11-08T17:00:00+07:00",
        "is_public": True,
        "problem_codes": [],
    }
    created = client.post(
        "/api/admin/contests",
        json=payload,
        headers=test_setup["admin_headers"],
    )
    assert created.status_code == 200

    contest = test_setup["db"].query(Contest).filter(Contest.id == created.json()["id"]).first()
    test_setup["db"].refresh(contest)
    assert contest.start_time.isoformat() == "2026-11-08T08:00:00"
    assert contest.end_time.isoformat() == "2026-11-08T10:00:00"

    detail = client.get(f"/api/contests/{contest.id}").json()
    assert detail["start_time"] == "2026-11-08T08:00:00Z"
    assert detail["end_time"] == "2026-11-08T10:00:00Z"


def test_lower_is_better_metric_ranks_smallest_score_first(test_setup):
    db = test_setup["db"]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    problem = Problem(
        code="SMAPE-01",
        name="SMAPE problem",
        metric="smape",
        ac_threshold=10.0,
        is_public=True,
        is_active=True,
    )
    contest = Contest(
        name="Mixed metric-safe contest",
        start_time=now - timedelta(hours=1),
        end_time=now + timedelta(hours=1),
        is_public=True,
    )
    db.add_all([problem, contest])
    db.commit()
    db.add(ContestProblem(contest_id=contest.id, problem_id=problem.id, order=1))
    db.add_all([
        Submission(
            user_id=test_setup["user"].id,
            problem_id=problem.id,
            contest_id=contest.id,
            status="high",
            public_score=5.0,
        ),
        Submission(
            user_id=test_setup["admin"].id,
            problem_id=problem.id,
            contest_id=contest.id,
            status="low",
            public_score=50.0,
        ),
    ])
    db.commit()

    problem_lb = client.get(f"/api/problems/{problem.code}/leaderboard").json()
    assert [row["best_score"] for row in problem_lb["entries"]] == [5.0, 50.0]

    contest_lb = client.get(f"/api/contests/{contest.id}/leaderboard").json()
    assert contest_lb["entries"][0]["username"] == test_setup["user"].username
    assert contest_lb["entries"][0]["overall_score"] == 1.0


def test_upcoming_contest_data_hidden_from_guest(test_setup):
    """Kiểm tra đề thi và dataset của kỳ thi sắp tới không bị rò rỉ."""
    db = test_setup["db"]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    future_start = now + timedelta(days=2)
    future_end = now + timedelta(days=3)
    
    # Tạo kỳ thi trong tương lai
    contest = Contest(
        name="Kỳ thi tương lai",
        description="Đang chuẩn bị",
        start_time=future_start,
        end_time=future_end,
        is_public=True,
        private_revealed=False
    )
    db.add(contest)
    db.commit()
    db.refresh(contest)
    
    prob = test_setup["prob"]
    cp = ContestProblem(contest_id=contest.id, problem_id=prob.id, order=1)
    db.add(cp)
    db.commit()

    # Khách vãng lai xem contest -> status: upcoming, problems: []
    res = client.get(f"/api/contests/{contest.id}")
    assert res.status_code == 200
    assert res.json()["status"] == "upcoming"
    assert len(res.json()["problems"]) == 0

    # Khách vãng lai thử tải dataset của bài thuộc kỳ thi tương lai -> 403
    res_dl = client.get(f"/api/problems/{prob.code}/download/train")
    assert res_dl.status_code == 403
    assert "chưa bắt đầu" in res_dl.json()["detail"]


def test_large_submission_rejected(test_setup):
    """Kiểm tra file nộp quá 10MB bị từ chối với mã 413."""
    prob_code = test_setup["prob"].code
    large_bytes = b"0\n" * (6 * 1024 * 1024)  # ~12MB
    res = client.post(
        f"/api/problems/{prob_code}/submit",
        files={"file": ("large_sub.csv", io.BytesIO(large_bytes), "text/csv")},
        headers=test_setup["user_headers"]
    )
    assert res.status_code == 413
    assert "Dung lượng file vượt quá giới hạn" in res.json()["detail"]
