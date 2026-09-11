"""
Pytest Fixtures & Shared Test Configuration
Tao 1 database sqlite test chung cho tat ca cac test suite cua backend,
tranh viec ghi de dependency_overrides giua cac module khi chay pytest dong thoi.
"""
import os
os.environ["SUBMISSION_COOLDOWN_SECONDS"] = "0"

import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from main import app, get_db
from models import Base

TEST_DB_PATH = Path(__file__).resolve().parent / "shared_test.db"
TEST_DB_URL = f"sqlite:///{TEST_DB_PATH}"

test_engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="session")
def client():
    """Shared TestClient for all tests."""
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def clean_db():
    """Tu dong lam sach va tao lai bang truoc moi test case."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    # Cleanup after test if needed
