"""
Test Suite: Admin Problem Management
Kiem tra chuc nang quan tri vien: phan tich CSV, tu dong tach dataset (Auto Split),
tao bai tap thu cong, bat/tat an bai va xuat file ZIP dataset kem token query parameter.
"""
import io
import zipfile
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
    db.add_all([admin, user1, p1])
    db.commit()
    db.close()


def get_token(username="admin", password="admin123456"):
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    return res.json()["access_token"]


class TestAdminProblemFlow:
    """Kiem tra toan bo luong quan tri bai tap."""

    def test_inspect_csv(self):
        token = get_token("admin", "admin123456")
        csv_content = (
            "id,feature1,feature2,target\n"
            "1,10.5,20.2,1\n"
            "2,11.0,19.8,0\n"
            "3,12.1,21.0,1\n"
            "4,9.8,18.5,0\n"
        )
        files = {"file": ("dataset.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
        res = client.post("/api/admin/datasets/inspect-csv", files=files, headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        data = res.json()
        assert "target" in data["columns"]
        assert data["suggested_target"] == "target"
        assert data["row_count"] >= 4

    def test_create_problem_auto_split(self):
        token = get_token("admin", "admin123456")
        # Tao dataset gia lap gom 20 dong
        rows = ["id,feature,target"]
        for i in range(1, 21):
            rows.append(f"{i},{i * 2.5},{1 if i % 2 == 0 else 0}")
        csv_bytes = "\n".join(rows).encode("utf-8")

        form_data = {
            "code": "AI-999",
            "name": "Bai Toan Test Auto Split",
            "description": "Mo ta bai test",
            "problem_type": "classification",
            "metric": "accuracy",
            "target_col": "target",
            "train_ratio": 0.7,
            "public_ratio": 0.3,
            "max_submissions_per_day": 5,
            "random_seed": 42
        }
        files = {"dataset_file": ("test_data.csv", io.BytesIO(csv_bytes), "text/csv")}

        res = client.post(
            "/api/admin/problems/create-auto-split",
            data=form_data,
            files=files,
            headers={"Authorization": f"Bearer {token}"}
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["problem"]["code"] == "AI-999"
        assert data["problem"]["n_train"] == 14  # 70% of 20
        assert data["problem"]["n_test"] == 6   # 30% of 20

        # Kiem tra file vat ly da duoc tao tren disk
        prob_dir = DATASET_DIR / "AI-999"
        assert (prob_dir / "train.csv").exists()
        assert (prob_dir / "X_test.csv").exists()
        assert (prob_dir / "y_answer.csv").exists()

        # Kiem tra download train va test
        r_tr = client.get("/api/problems/AI-999/download/train")
        assert r_tr.status_code == 200
        r_te = client.get("/api/problems/AI-999/download/test")
        assert r_te.status_code == 200

        # Cleanup disk sau test
        import shutil
        if prob_dir.exists():
            shutil.rmtree(prob_dir, ignore_errors=True)

    def test_export_dataset_zip_via_header_and_token_query(self):
        token = get_token("admin", "admin123456")

        # Test AI-001 dataset zip qua Authorization Header
        res_header = client.get(
            "/api/admin/problems/AI-001/export-dataset",
            headers={"Authorization": f"Bearer {token}"}
        )
        assert res_header.status_code == 200
        assert res_header.headers["content-type"] == "application/zip"
        zf1 = zipfile.ZipFile(io.BytesIO(res_header.content))
        names1 = zf1.namelist()
        assert "train.csv" in names1
        assert "X_test.csv" in names1

        # Test qua ?token=... query parameter (cho the <a> download tren trinh duyet)
        res_query = client.get(f"/api/admin/problems/AI-001/export-dataset?token={token}")
        assert res_query.status_code == 200
        assert res_query.headers["content-type"] == "application/zip"
        zf2 = zipfile.ZipFile(io.BytesIO(res_query.content))
        names2 = zf2.namelist()
        assert "train.csv" in names2
        assert "y_answer.csv" in names2

    def test_export_dataset_unauthorized_blocked(self):
        # Khong co token -> 401
        r_no_token = client.get("/api/admin/problems/AI-001/export-dataset")
        assert r_no_token.status_code == 401

        # Token cua thi sinh binh thuong -> 403 Forbidden
        user_token = get_token("contestant_01", "pass123456")
        r_user = client.get(f"/api/admin/problems/AI-001/export-dataset?token={user_token}")
        assert r_user.status_code == 403
