"""
Test Suite: Blog & Announcement Management API
Kiem tra danh sach blog, dang bai viet moi cho cuoc thi/thong bao chung,
chinh sua, xoa bai viet va quyen truy cap Admin.
"""
import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient

from main import app, hash_password
from models import Base, User, Contest, Blog
from tests.conftest import TestingSessionLocal, test_engine

client = TestClient(app)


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
    now = datetime.utcnow()
    contest = Contest(
        name="VNOI AI Cup 2026",
        description="Cuoc thi Machine Learning",
        start_time=now - timedelta(days=1),
        end_time=now + timedelta(days=10),
        is_public=True,
    )
    db.add_all([admin, user1, contest])
    db.commit()
    db.close()


def get_token(username, password):
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    return res.json()["access_token"]


class TestBlogAPI:
    """Kiem tra cac endpoint doc va quan tri blog/thong bao."""

    def test_create_blog_as_admin_success(self):
        admin_token = get_token("admin", "admin123456")
        db = TestingSessionLocal()
        contest = db.query(Contest).first()
        db.close()

        payload = {
            "title": "Thong bao quan trong ky thi AI Cup",
            "body": "Noi dung huong dan lam bai cho thi sinh...",
            "contest_id": contest.id,
            "is_sticky": True,
            "is_published": True
        }
        res = client.post(
            "/api/admin/blogs",
            json=payload,
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert res.status_code == 200
        data = res.json()
        assert data["title"] == payload["title"]
        assert data["contest_id"] == contest.id
        assert data["is_sticky"] is True
        assert "id" in data

    def test_create_blog_as_normal_user_forbidden(self):
        user_token = get_token("contestant_01", "pass123456")
        payload = {
            "title": "Hack post",
            "body": "Should be rejected"
        }
        res = client.post(
            "/api/admin/blogs",
            json=payload,
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert res.status_code == 403

    def test_list_blogs_public_and_sticky_ordering(self):
        admin_token = get_token("admin", "admin123456")
        # Post 1: Normal
        client.post(
            "/api/admin/blogs",
            json={"title": "Post thuong", "body": "Body 1", "is_sticky": False},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        # Post 2: Sticky
        client.post(
            "/api/admin/blogs",
            json={"title": "Post ghim dau trang", "body": "Body 2", "is_sticky": True},
            headers={"Authorization": f"Bearer {admin_token}"}
        )

        res = client.get("/api/blogs")
        assert res.status_code == 200
        blogs = res.json()
        assert len(blogs) == 2
        # Sticky post must come first
        assert blogs[0]["title"] == "Post ghim dau trang"
        assert blogs[0]["is_sticky"] is True
        assert blogs[1]["title"] == "Post thuong"

    def test_update_and_delete_blog_admin(self):
        admin_token = get_token("admin", "admin123456")
        res_create = client.post(
            "/api/admin/blogs",
            json={"title": "Bai goc", "body": "Noi dung goc"},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        blog_id = res_create.json()["id"]

        # 1. Update
        res_up = client.put(
            f"/api/admin/blogs/{blog_id}",
            json={"title": "Bai da sua", "body": "Noi dung moi", "is_sticky": True},
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert res_up.status_code == 200
        assert res_up.json()["title"] == "Bai da sua"
        assert res_up.json()["is_sticky"] is True

        # 2. Detail
        res_get = client.get(f"/api/blogs/{blog_id}")
        assert res_get.status_code == 200
        assert res_get.json()["title"] == "Bai da sua"

        # 3. Delete
        res_del = client.delete(
            f"/api/admin/blogs/{blog_id}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert res_del.status_code == 200

        # 4. Confirm deleted
        res_404 = client.get(f"/api/blogs/{blog_id}")
        assert res_404.status_code == 404
