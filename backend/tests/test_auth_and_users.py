"""
Test Suite: Authentication & User Management
Kiem tra quy trinh dang nhap, phan quyen admin/thi sinh, tai khoan het han,
sinh tai khoan hang loat, xuat Excel va don dep tai khoan.
"""
import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from main import app, get_db, hash_password
from models import Base, User, Submission, Problem

from tests.conftest import TestingSessionLocal, test_engine

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_test_db():
    """Reset database truoc moi test case."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    
    # 1. Tao Admin
    admin = User(
        username="admin",
        email="admin@aijudge.vn",
        password_hash=hash_password("admin123456"),
        is_admin=True,
        is_active=True,
    )
    # 2. Tao user binh thuong con han
    user1 = User(
        username="contestant_01",
        email="contestant_01@aijudge.vn",
        password_hash=hash_password("pass123456"),
        is_admin=False,
        is_active=True,
        expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=30),
    )
    # 3. Tao user da het han
    expired_user = User(
        username="expired_user",
        email="expired@aijudge.vn",
        password_hash=hash_password("pass123456"),
        is_admin=False,
        is_active=True,
        expires_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=1),
    )
    db.add_all([admin, user1, expired_user])
    db.commit()
    db.close()


class TestAuthentication:
    """Kiem tra dang nhap va phan quyen."""

    def test_admin_login_success(self):
        res = client.post("/api/auth/login", json={"username": "admin", "password": "admin123456"})
        assert res.status_code == 200
        data = res.json()
        assert data["username"] == "admin"
        assert data["is_admin"] is True
        assert "access_token" in data

    def test_login_wrong_password(self):
        res = client.post("/api/auth/login", json={"username": "admin", "password": "wrongpassword"})
        assert res.status_code == 401
        assert "không đúng" in res.json()["detail"]

    def test_expired_user_login_blocked(self):
        # Tai khoan da qua han khong the dang nhap
        res = client.post("/api/auth/login", json={"username": "expired_user", "password": "pass123456"})
        assert res.status_code == 403
        assert "hết hạn" in res.json()["detail"]

    def test_expired_user_token_blocked_on_api_call(self):
        # Gia lap user co token tu truoc nhung tai khoan da het han
        from main import create_token
        expired_token = create_token({"sub": "expired_user"})
        res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
        assert res.status_code == 403
        assert "hết hạn" in res.json()["detail"]

    def test_normal_user_cannot_access_admin_endpoints(self):
        login_res = client.post("/api/auth/login", json={"username": "contestant_01", "password": "pass123456"})
        user_token = login_res.json()["access_token"]

        # Goi endpoint chi danh cho Admin
        res = client.get("/api/admin/users", headers={"Authorization": f"Bearer {user_token}"})
        assert res.status_code == 403
        assert "Admin" in res.json()["detail"]


class TestUserManagement:
    """Kiem tra cac chuc nang quan ly thi sinh, sinh tai khoan, xuat Excel."""

    def _get_admin_token(self):
        res = client.post("/api/auth/login", json={"username": "admin", "password": "admin123456"})
        return res.json()["access_token"]

    def test_batch_generate_users(self):
        token = self._get_admin_token()
        payload = {
            "count": 5,
            "prefix": "team_vnoi",
            "expiry_mode": "days",
            "expiry_days": 15
        }
        res = client.post("/api/admin/users/batch-generate", json=payload, headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["count"] == 5
        assert len(data["users"]) == 5
        assert data["users"][0]["username"].startswith("team_vnoi_")

        # Thu dang nhap voi 1 tai khoan vua sinh
        new_u = data["users"][0]
        login_test = client.post("/api/auth/login", json={"username": new_u["username"], "password": new_u["password"]})
        assert login_test.status_code == 200

    def test_export_users_excel(self):
        token = self._get_admin_token()
        payload = {"users": None}
        res = client.post("/api/admin/users/export-excel", json=payload, headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        assert "attachment; filename=tai_khoan_aijudge_" in res.headers["content-disposition"]
        # Kiem tra file bytes khong rong va co magic number zip cua xlsx (PK)
        assert len(res.content) > 1000
        assert res.content.startswith(b"PK")

    def test_delete_user_and_cascade(self):
        token = self._get_admin_token()
        db = TestingSessionLocal()
        u = db.query(User).filter(User.username == "contestant_01").first()
        u_id = u.id
        db.close()

        res = client.delete(f"/api/admin/users/{u_id}", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        assert res.json()["success"] is True

        # Kiem tra user da bien mat
        db = TestingSessionLocal()
        assert db.query(User).filter(User.id == u_id).first() is None
        db.close()

    def test_cannot_delete_self_admin(self):
        token = self._get_admin_token()
        db = TestingSessionLocal()
        admin = db.query(User).filter(User.username == "admin").first()
        admin_id = admin.id
        db.close()

        res = client.delete(f"/api/admin/users/{admin_id}", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 400
        assert "Không thể tự xóa" in res.json()["detail"]

    def test_cleanup_expired_users(self):
        token = self._get_admin_token()
        res = client.post("/api/admin/users/cleanup-expired", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["deleted_count"] >= 1

        db = TestingSessionLocal()
        assert db.query(User).filter(User.username == "expired_user").first() is None
        db.close()
