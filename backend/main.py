"""
AI Judge — FastAPI Main Application
Platform chấm bài AI/ML Kaggle-style với giao diện VNOJ. Chạy trực tiếp Native (Không cần Docker).
"""
import os
import asyncio
import shutil
import io
import zipfile
import pandas as pd
import bcrypt
import jwt
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import partial
from pathlib import Path
from typing import Optional, List, Dict, Literal
import time
import re
import threading
import logging
from contextlib import asynccontextmanager

logger = logging.getLogger("aijudge")

from fastapi import (
    FastAPI, Depends, HTTPException, status,
    UploadFile, File, Form, Query, Request
)
from fastapi import Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse, RedirectResponse
from pydantic import BaseModel, EmailStr, ConfigDict, field_validator
from sqlalchemy import create_engine, func, and_, text, case
from sqlalchemy.orm import Session, sessionmaker, joinedload

from models import Base, User, Problem, Submission, Contest, ContestProblem, Blog
from scorer import (
    score_submission,
    determine_verdict,
    metric_higher_is_better,
    validate_custom_metric_code,
)
from seed import seed_database
from ai_chat import ChatError, ChatService, SlidingWindowRateLimiter

# ─── Config ───────────────────────────────────────────────────────────────────
BASE_DIR      = Path(__file__).resolve().parent
DATABASE_URL  = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'aijudge.db'}")

# Fix postgres:// dialect for SQLAlchemy (Render/Neon compatibility)
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

_DEFAULT_SECRET  = "AI_JUDGE_SECRET_KEY_SUPER_SECURE_RANDOM_2026"
SECRET_KEY       = os.getenv("SECRET_KEY", _DEFAULT_SECRET)
ALGORITHM       = "HS256"
TOKEN_EXPIRE     = 60 * 24 * 7  # 7 days
UPLOAD_DIR       = Path(os.getenv("UPLOAD_DIR", BASE_DIR / "uploads"))
DATASET_DIR      = Path(os.getenv("DATASET_DIR", BASE_DIR / "datasets"))
SUBMISSION_COOLDOWN_SECONDS = int(os.getenv("SUBMISSION_COOLDOWN_SECONDS", "10"))  # Giãn cách tối thiểu giữa 2 lần nộp

# Giới hạn kích thước file chống DoS / tràn RAM
MAX_SUBMISSION_FILE_SIZE = 10 * 1024 * 1024   # 10 MB cho bài nộp CSV
MAX_DATASET_FILE_SIZE    = 100 * 1024 * 1024  # 100 MB cho dataset upload

async def read_limited_file(file: UploadFile, max_bytes: int) -> bytes:
    """Đọc file theo chunk an toàn để ngăn chặn tấn công DoS tràn RAM (OOM)."""
    chunks = []
    total = 0
    chunk_size = 64 * 1024  # 64KB
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Dung lượng file vượt quá giới hạn cho phép ({max_bytes // (1024*1024)}MB)."
            )
        chunks.append(chunk)
    return b"".join(chunks)

# In-memory Rate Limiter chống brute-force đăng nhập
_failed_login_attempts: Dict[str, List[float]] = {}
MAX_FAILED_LOGINS = 5
LOCKOUT_WINDOW_SECONDS = 60.0

def check_login_rate_limit(client_ip: str):
    now = time.time()
    attempts = _failed_login_attempts.get(client_ip, [])
    recent = [t for t in attempts if now - t < LOCKOUT_WINDOW_SECONDS]
    _failed_login_attempts[client_ip] = recent
    if len(recent) >= MAX_FAILED_LOGINS:
        retry_after = int(LOCKOUT_WINDOW_SECONDS - (now - recent[0]))
        raise HTTPException(
            status_code=429,
            detail=f"Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau {max(1, retry_after)} giây."
        )

def record_failed_login(client_ip: str):
    now = time.time()
    if client_ip not in _failed_login_attempts:
        _failed_login_attempts[client_ip] = []
    _failed_login_attempts[client_ip].append(now)

def reset_failed_logins(client_ip: str):
    _failed_login_attempts.pop(client_ip, None)

# ─── In-memory TTL cache cho các endpoint đọc nhiều (stats, top-users) ────────
_ttl_cache: Dict[str, tuple] = {}
_CACHE_TTL_SECONDS = 30.0

# Khóa theo (user, problem) để quota/cooldown không bị vượt qua bởi các request
# đồng thời trong cùng process. PostgreSQL còn được bảo vệ thêm bằng row lock.
_submission_locks: Dict[tuple, threading.Lock] = {}
_submission_locks_guard = threading.Lock()


def _get_submission_lock(user_id: int, problem_id: int) -> threading.Lock:
    key = (user_id, problem_id)
    with _submission_locks_guard:
        return _submission_locks.setdefault(key, threading.Lock())

def _cache_get(key: str):
    entry = _ttl_cache.get(key)
    if entry and (time.time() - entry[0]) < _CACHE_TTL_SECONDS:
        return entry[1]
    return None

def _cache_set(key: str, value):
    _ttl_cache[key] = (time.time(), value)


def _parse_utc_datetime(value: str) -> datetime:
    """Parse ISO-8601 và chuẩn hóa về UTC-naive để tương thích schema hiện tại."""
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is not None:
        return parsed.astimezone(timezone.utc).replace(tzinfo=None)
    # API cũ có thể gửi naive; quy ước rõ ràng đó là UTC.
    return parsed


def _utc_iso(value: Optional[datetime]) -> Optional[str]:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _validate_metric_configuration(
    metric: str,
    custom_metric_code: str = "",
    custom_higher_is_better: bool = True,
) -> None:
    try:
        metric_higher_is_better(metric, custom_higher_is_better)
        if (metric or "").lower().replace("-", "_").replace(" ", "_") == "custom_python":
            validate_custom_metric_code(custom_metric_code)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

# ─── Security: Phát hiện secret key mặc định (nguy hiểm ở production) ─────────
_IS_PRODUCTION = os.getenv("DATABASE_URL", "").startswith("postgresql")
if SECRET_KEY == _DEFAULT_SECRET:
    if _IS_PRODUCTION:
        raise RuntimeError(
            "[SECURITY] SECRET_KEY is still using the insecure default value!\n"
            "Please set the SECRET_KEY environment variable on Render before deploying to production.\n"
            "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
        )
    else:
        print(
            "[WARN] SECRET_KEY dang dung gia tri mac dinh (chi an toan trong dev).\n"
            "Hay set bien moi truong SECRET_KEY khi deploy len Render!"
        )

# ─── CORS: Đọc danh sách domain cho phép từ biến môi trường ───────────────────
# Dev: ALLOWED_ORIGINS không được set → dùng ['*'] (cho localhost)
# Production: Set ALLOWED_ORIGINS=https://your-app.vercel.app trên Render
_raw_origins = os.getenv("ALLOWED_ORIGINS", "")
ALLOWED_ORIGINS: list = (
    [o.strip() for o in _raw_origins.split(",") if o.strip()]
    if _raw_origins
    else ["*"]
)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
DATASET_DIR.mkdir(parents=True, exist_ok=True)

# ─── DB ───────────────────────────────────────────────────────────────────────
engine_args = {}
if "sqlite" in DATABASE_URL:
    engine_args["connect_args"] = {"check_same_thread": False}
else:
    # Optimized for Neon / Cloud PostgreSQL — handle 50 concurrent users
    engine_args["pool_pre_ping"] = True
    engine_args["pool_recycle"] = 300
    engine_args["pool_size"] = 10        # Số kết nối thường trực
    engine_args["max_overflow"] = 20     # Kết nối bổ sung khi cần (tổng tối đa = 30)
    engine_args["pool_timeout"] = 30     # Chờ tối đa 30s trước khi báo lỗi

engine = create_engine(DATABASE_URL, **engine_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ─── Lifespan / Startup ────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Auto migrate new columns if needed
    try:
        with engine.connect() as conn:
            if "sqlite" in DATABASE_URL:
                user_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
                if "expires_at" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN expires_at DATETIME"))
                    conn.commit()

                prob_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(problems)")).fetchall()]
                if "custom_metric_code" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN custom_metric_code TEXT DEFAULT ''"))
                    conn.commit()
                if "higher_is_better" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN higher_is_better BOOLEAN DEFAULT 1"))
                    conn.commit()
                if "is_public" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN is_public BOOLEAN DEFAULT 1"))
                    conn.commit()
                if "train_url" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN train_url VARCHAR(512) DEFAULT ''"))
                    conn.commit()
                if "test_url" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN test_url VARCHAR(512) DEFAULT ''"))
                    conn.commit()
                if "is_external_dataset" not in prob_cols:
                    conn.execute(text("ALTER TABLE problems ADD COLUMN is_external_dataset BOOLEAN DEFAULT 0"))
                    conn.commit()
                conn.execute(text("CREATE INDEX IF NOT EXISTS idx_submission_prob_user_score ON submissions (problem_id, user_id, public_score)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS idx_submission_user ON submissions (user_id)"))
                conn.commit()
            else:
                conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS custom_metric_code TEXT DEFAULT ''"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS higher_is_better BOOLEAN DEFAULT TRUE"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT TRUE"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS train_url VARCHAR(512) DEFAULT ''"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS test_url VARCHAR(512) DEFAULT ''"))
                conn.execute(text("ALTER TABLE problems ADD COLUMN IF NOT EXISTS is_external_dataset BOOLEAN DEFAULT FALSE"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS idx_submission_prob_user_score ON submissions (problem_id, user_id, public_score)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS idx_submission_user ON submissions (user_id)"))
                conn.commit()

            # Vá dữ liệu cũ: ép các cột text của submissions về default thay vì NULL
            conn.execute(text("UPDATE submissions SET description = '' WHERE description IS NULL"))
            conn.execute(text("UPDATE submissions SET status = 'pending' WHERE status IS NULL"))
            conn.execute(text("UPDATE submissions SET error_msg = '' WHERE error_msg IS NULL"))
            conn.execute(text("UPDATE submissions SET file_path = '' WHERE file_path IS NULL"))
            conn.commit()
    except Exception as e:
        print("[!] Note on DB migration:", e)

    # Auto seed initial dataset & problems on first run
    db = SessionLocal()
    try:
        seed_database(db, DATASET_DIR, UPLOAD_DIR)
        # Tự động làm sạch các ký tự điều khiển trong công thức LaTeX của các bài toán trong CSDL
        all_probs = db.query(Problem).all()
        for p in all_probs:
            if p.description and any(bad_char in p.description for bad_char in ['\x0c', '\x08', '♠', '\x07', '\x09ext', '\x09imes']):
                p.description = (
                    p.description
                    .replace('\x0crac', '\\frac')
                    .replace('♠rac', '\\frac')
                    .replace('\x09ext', '\\text')
                    .replace('\x09imes', '\\times')
                    .replace('\x09au', '\\tau')
                    .replace('\x09heta', '\\theta')
                    .replace('\x08ar', '\\bar')
                    .replace('\x08eta', '\\beta')
                    .replace('\x08mathbf', '\\mathbf')
                    .replace('\x08egin', '\\begin')
                    .replace('\x07lpha', '\\alpha')
                    .replace('♠', '\\')
                )
        db.commit()

        # Luôn đồng bộ mô tả và tên mới nhất của các bài thi Olympic AI vào CSDL
        try:
            from vn_olympiad_problems import VN_OLYMPIAD_PROBLEMS_META
            for meta in VN_OLYMPIAD_PROBLEMS_META:
                prob = db.query(Problem).filter(Problem.code == meta["code"]).first()
                if prob and prob.description != meta["description"]:
                    prob.description = meta["description"]
                    prob.name = meta["name"]
            db.commit()
        except Exception as e:
            print("[!] Note on syncing olympiad problems:", e)
    except Exception as e:
        print("[!] Note on problem description cleanup:", e)
    finally:
        db.close()
    yield

# ─── Auth ─────────────────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_token(data: dict, expires_minutes: int = TOKEN_EXPIRE) -> str:
    expire = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=expires_minutes)
    return jwt.encode({**data, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(token: str, db: Session) -> User:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if not username:
            raise HTTPException(status_code=401, detail="Token không hợp lệ")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token không hợp lệ hoặc đã hết hạn")
    user = db.query(User).filter(User.username == username).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Người dùng không tồn tại hoặc đã bị khóa")
    if user.expires_at and datetime.now(timezone.utc).replace(tzinfo=None) > user.expires_at:
        raise HTTPException(status_code=403, detail="Tài khoản đã hết hạn sử dụng. Vui lòng liên hệ ban tổ chức.")
    return user

from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
bearer = HTTPBearer(auto_error=False)

def auth_required(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
) -> User:
    if not credentials:
        raise HTTPException(status_code=401, detail="Cần đăng nhập để thực hiện thao tác này")
    return get_current_user(credentials.credentials, db)

def auth_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
) -> Optional[User]:
    if not credentials:
        return None
    try:
        return get_current_user(credentials.credentials, db)
    except Exception:
        return None

def admin_required(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
) -> User:
    user = auth_required(credentials, db)
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Chỉ quản trị viên (Admin) mới có quyền thực hiện thao tác này")
    return user

# ─── Pydantic Schemas ─────────────────────────────────────────────────────────
class RegisterIn(BaseModel):
    username: str
    email: EmailStr
    password: str

class LoginIn(BaseModel):
    username: str
    password: str

class TokenOut(BaseModel):
    access_token: str
    username: str
    is_admin: bool

class AIChatIn(BaseModel):
    message: str
    session_used_tokens: Optional[int] = 0
    model_config = ConfigDict(extra="ignore")

class ProblemOut(BaseModel):
    id: int
    code: str
    name: str
    description: Optional[str] = ""
    problem_type: str
    metric: str
    ac_threshold: float
    max_submissions_per_day: int
    public_ratio: float = 0.3
    is_active: bool
    is_public: bool = True
    train_url: Optional[str] = ""
    test_url: Optional[str] = ""
    is_external_dataset: Optional[bool] = False
    custom_metric_code: Optional[str] = ""
    higher_is_better: Optional[bool] = True
    submission_count: Optional[int] = 0
    avg_score: Optional[float] = None
    model_config = ConfigDict(from_attributes=True)

class BlogIn(BaseModel):
    title: str
    body: str
    contest_id: Optional[int] = None
    is_sticky: Optional[bool] = False
    is_published: Optional[bool] = True

class BlogOut(BaseModel):
    id: int
    title: str
    body: str
    author: str
    author_rank: str
    contest_id: Optional[int] = None
    contest_name: Optional[str] = None
    is_sticky: bool
    is_published: bool
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

class SubmissionOut(BaseModel):
    id: int
    user_id: int
    username: Optional[str] = None
    problem_id: int
    problem_code: Optional[str] = None
    problem_name: Optional[str] = None
    metric: Optional[str] = None
    description: str = ""
    public_score: Optional[float] = None
    private_score: Optional[float] = None
    status: str = "pending"
    created_at: datetime
    can_download: Optional[bool] = False
    model_config = ConfigDict(from_attributes=True)

    # DB prod có thể chứa NULL ở các cột text → ép về default để không vỡ validation
    @field_validator("description", mode="before")
    @classmethod
    def _desc_default(cls, v):
        return v if v is not None else ""

    @field_validator("status", mode="before")
    @classmethod
    def _status_default(cls, v):
        return v if v is not None else "pending"

class LeaderboardEntry(BaseModel):
    rank: int
    username: str
    best_score: Optional[float] = None
    submission_count: int
    last_submission: Optional[str] = None

# ─── App Setup ────────────────────────────────────────────────────────────────
app = FastAPI(title="AI Judge API", version="1.0.0", lifespan=lifespan)

app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    # Khi allow_origins=["*"], credentials phải là False (quy tắc CORS trình duyệt)
    allow_credentials=ALLOWED_ORIGINS != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Auth Routes ──────────────────────────────────────────────────────────────
@app.post("/api/auth/register", tags=["auth"])
def register(data: RegisterIn, db: Session = Depends(get_db)):
    # Tạm đóng đăng ký tự do, tài khoản do Ban tổ chức/Admin cấp phát
    if db.query(User).count() > 0:
        raise HTTPException(403, "Cổng đăng ký tự do đang tạm đóng. Vui lòng liên hệ Quản trị viên để nhận tài khoản thi đấu.")

    if len(data.username) < 3 or not data.username.replace("_","").isalnum():
        raise HTTPException(400, "Tên đăng nhập không hợp lệ (3-30 ký tự, chỉ chữ/số/_)")
    if len(data.password) < 6:
        raise HTTPException(400, "Mật khẩu phải ≥ 6 ký tự")
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(400, "Tên đăng nhập đã tồn tại")
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(400, "Email đã được sử dụng")

    user = User(
        username=data.username,
        email=data.email,
        password_hash=hash_password(data.password),
        is_admin=db.query(User).count() == 0  # First user is admin
    )
    db.add(user); db.commit(); db.refresh(user)
    token = create_token({"sub": user.username})
    return {"message": "Đăng ký thành công", "username": user.username, "access_token": token, "is_admin": user.is_admin}


@app.post("/api/auth/login", response_model=TokenOut, tags=["auth"])
def login(request: Request, data: LoginIn, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "127.0.0.1"
    check_login_rate_limit(client_ip)

    user = db.query(User).filter(User.username == data.username).first()
    if not user or not verify_password(data.password, user.password_hash):
        record_failed_login(client_ip)
        raise HTTPException(401, "Tên đăng nhập hoặc mật khẩu không đúng")
    
    reset_failed_logins(client_ip)
    if not user.is_active:
        raise HTTPException(403, "Tài khoản đã bị vô hiệu hóa")
    if user.expires_at and datetime.now(timezone.utc).replace(tzinfo=None) > user.expires_at:
        exp_str = user.expires_at.strftime("%d/%m/%Y %H:%M")
        raise HTTPException(403, f"Tài khoản của bạn đã hết hạn sử dụng vào lúc {exp_str}. Vui lòng liên hệ ban tổ chức.")
    token = create_token({"sub": user.username})
    return TokenOut(access_token=token, username=user.username, is_admin=user.is_admin)


@app.get("/api/auth/me", tags=["auth"])
def me(user: User = Depends(auth_required)):
    return {"id": user.id, "username": user.username, "email": user.email, "is_admin": user.is_admin}


_ai_chat_service: Optional[ChatService] = None
_ai_chat_service_lock = threading.Lock()
_ai_chat_rate_limiter = SlidingWindowRateLimiter()

def get_ai_chat_service() -> ChatService:
    """Lazily construct providers so the rest of the site works without AI keys."""
    global _ai_chat_service
    if _ai_chat_service is None or not _ai_chat_service.providers:
        with _ai_chat_service_lock:
            if _ai_chat_service is None or not _ai_chat_service.providers:
                _ai_chat_service = ChatService()
    return _ai_chat_service


@app.post("/api/ai/chat", tags=["ai-chat"])
async def ai_chat(request: Request, data: AIChatIn, user: User = Depends(auth_required)):
    """Stateless coding assistant: system prompt plus this request only."""
    client_ip = request.client.host if request.client else "unknown"
    try:
        _ai_chat_rate_limiter.check(f"{user.id}:{client_ip}")
        return await get_ai_chat_service().ask(data.message, session_tokens_used=data.session_used_tokens or 0)
    except ChatError as exc:
        logger.warning(f"AI Chat error [{exc.status_code}]: {exc} (attempts: {exc.attempts})")
        detail = {"message": str(exc), "attempts": exc.attempts}
        raise HTTPException(status_code=exc.status_code, detail=detail) from exc
    except ValueError as exc:
        logger.error(f"AI Chat config error [503]: {exc}")
        raise HTTPException(status_code=503, detail={"message": f"Cấu hình chatbot: {exc}", "attempts": []}) from exc
    except Exception as exc:
        logger.error(f"AI Chat unexpected error [503]: {exc}")
        raise HTTPException(status_code=503, detail={"message": f"Lỗi xử lý chatbot: {exc}", "attempts": []}) from exc


# ─── Health & Root ────────────────────────────────────────────────────────────
@app.get("/", tags=["general"])
def root():
    return {"name": "AI Judge API", "status": "online", "version": "1.0.0"}

@app.get("/health", tags=["general"])
def health():
    return {"status": "healthy"}

# ─── Stats ────────────────────────────────────────────────────────────────────
@app.get("/api/stats", tags=["general"])
def stats(response: Response, db: Session = Depends(get_db)):
    cached = _cache_get("stats")
    if cached is not None:
        response.headers["Cache-Control"] = "public, max-age=30"
        return cached

    result = {
        "problems":    db.query(Problem).filter(Problem.is_active == True).count(),
        "users":       db.query(User).filter(User.is_active == True).count(),
        "submissions": db.query(Submission).count(),
        "contests":    db.query(Contest).count(),
    }
    _cache_set("stats", result)
    response.headers["Cache-Control"] = "public, max-age=30"
    return result


@app.get("/api/top-users", tags=["general"])
def top_users(response: Response, db: Session = Depends(get_db)):
    cached = _cache_get("top_users")
    if cached is not None:
        response.headers["Cache-Control"] = "public, max-age=30"
        return cached

    # 1 aggregate query thay vì 1 + 2U query (JOIN + GROUP BY + CASE WHEN)
    # Một bài chỉ được tính solved một lần; nộp lặp lại không được tăng hạng.
    solved_case = case(
        (Submission.status.in_(["accepted", "ac", "high"]), Submission.problem_id),
        else_=None,
    )
    solved_count = func.count(func.distinct(solved_case)).label("solved")

    rows = (
        db.query(
            User.username,
            User.is_admin,
            func.count(Submission.id).label("submissions"),
            solved_count,
        )
        .outerjoin(Submission, Submission.user_id == User.id)
        .filter(User.is_active == True)
        .group_by(User.id, User.username, User.is_admin)
        .order_by(solved_count.desc(), func.count(Submission.id).desc())
        .limit(10)
        .all()
    )

    result = []
    for idx, row in enumerate(rows, 1):
        sub_count = int(row.submissions or 0)
        solved = int(row.solved or 0)
        result.append({
            "rank": idx,
            "username": row.username,
            "is_admin": row.is_admin,
            "submissions": sub_count,
            "solved": solved,
            "rating": (1500 + solved * 50 + sub_count * 10) if sub_count > 0 else 1500,
        })

    _cache_set("top_users", result)
    response.headers["Cache-Control"] = "public, max-age=30"
    return result



# ─── Blogs & Announcements ─────────────────────────────────────────────────────
@app.get("/api/blogs", tags=["blogs"])
def list_blogs(
    contest_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    q = db.query(Blog).filter(Blog.is_published == True)
    if contest_id is not None:
        q = q.filter(Blog.contest_id == contest_id)
    blogs = q.order_by(Blog.is_sticky.desc(), Blog.created_at.desc()).all()
    out = []
    for b in blogs:
        out.append({
            "id": b.id,
            "title": b.title,
            "body": b.body,
            "author": b.author.username if b.author else "admin",
            "author_rank": "admin" if (b.author and b.author.is_admin) else "user",
            "contest_id": b.contest_id,
            "contest_name": b.contest.name if b.contest else None,
            "is_sticky": bool(b.is_sticky),
            "is_published": bool(b.is_published),
            "created_at": b.created_at.isoformat() if b.created_at else None,
            "updated_at": b.updated_at.isoformat() if b.updated_at else None,
        })
    return out


@app.get("/api/blogs/{blog_id}", tags=["blogs"])
def get_blog(blog_id: int, db: Session = Depends(get_db)):
    b = db.query(Blog).filter(Blog.id == blog_id).first()
    if not b or not b.is_published:
        raise HTTPException(404, "Không tìm thấy bài viết.")
    return {
        "id": b.id,
        "title": b.title,
        "body": b.body,
        "author": b.author.username if b.author else "admin",
        "author_rank": "admin" if (b.author and b.author.is_admin) else "user",
        "contest_id": b.contest_id,
        "contest_name": b.contest.name if b.contest else None,
        "is_sticky": bool(b.is_sticky),
        "is_published": bool(b.is_published),
        "created_at": b.created_at.isoformat() if b.created_at else None,
        "updated_at": b.updated_at.isoformat() if b.updated_at else None,
    }


@app.post("/api/admin/blogs", tags=["admin_blogs"])
def admin_create_blog(
    data: BlogIn,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    if not data.title.strip() or not data.body.strip():
        raise HTTPException(400, "Tiêu đề và nội dung bài viết không được để trống.")

    if data.contest_id:
        contest = db.query(Contest).filter(Contest.id == data.contest_id).first()
        if not contest:
            raise HTTPException(404, "Kỳ thi được chọn không tồn tại.")

    blog = Blog(
        title=data.title.strip(),
        body=data.body.strip(),
        author_id=admin.id,
        contest_id=data.contest_id,
        is_sticky=bool(data.is_sticky),
        is_published=bool(data.is_published)
    )
    db.add(blog)
    db.commit()
    db.refresh(blog)
    return {
        "id": blog.id,
        "title": blog.title,
        "body": blog.body,
        "author": admin.username,
        "author_rank": "admin",
        "contest_id": blog.contest_id,
        "contest_name": blog.contest.name if blog.contest else None,
        "is_sticky": blog.is_sticky,
        "is_published": blog.is_published,
        "created_at": blog.created_at.isoformat() if blog.created_at else None,
        "message": "Đăng bài viết thành công."
    }


@app.put("/api/admin/blogs/{blog_id}", tags=["admin_blogs"])
def admin_update_blog(
    blog_id: int,
    data: BlogIn,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    blog = db.query(Blog).filter(Blog.id == blog_id).first()
    if not blog:
        raise HTTPException(404, "Không tìm thấy bài viết.")

    if not data.title.strip() or not data.body.strip():
        raise HTTPException(400, "Tiêu đề và nội dung bài viết không được để trống.")

    if data.contest_id:
        contest = db.query(Contest).filter(Contest.id == data.contest_id).first()
        if not contest:
            raise HTTPException(404, "Kỳ thi được chọn không tồn tại.")
        blog.contest_id = data.contest_id
    else:
        blog.contest_id = None

    blog.title = data.title.strip()
    blog.body = data.body.strip()
    blog.is_sticky = bool(data.is_sticky)
    if data.is_published is not None:
        blog.is_published = bool(data.is_published)
    blog.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(blog)
    return {
        "id": blog.id,
        "title": blog.title,
        "body": blog.body,
        "author": blog.author.username if blog.author else "admin",
        "author_rank": "admin" if (blog.author and blog.author.is_admin) else "user",
        "contest_id": blog.contest_id,
        "contest_name": blog.contest.name if blog.contest else None,
        "is_sticky": blog.is_sticky,
        "is_published": blog.is_published,
        "updated_at": blog.updated_at.isoformat() if blog.updated_at else None,
        "message": "Cập nhật bài viết thành công."
    }


@app.delete("/api/admin/blogs/{blog_id}", tags=["admin_blogs"])
def admin_delete_blog(
    blog_id: int,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    blog = db.query(Blog).filter(Blog.id == blog_id).first()
    if not blog:
        raise HTTPException(404, "Không tìm thấy bài viết.")
    db.delete(blog)
    db.commit()
    return {"message": "Đã xóa bài viết thành công."}



# ─── Problems ─────────────────────────────────────────────────────────────────
@app.get("/api/problems", tags=["problems"])
def list_problems(
    search: str = "",
    type: str = "",
    page: int = 1,
    page_size: int = 50,
    order: str = "-id",
    db: Session = Depends(get_db)
):
    q = db.query(Problem).filter(Problem.is_active == True, Problem.is_public == True)
    if search:
        q = q.filter(Problem.name.contains(search) | Problem.code.contains(search))
    if type and type != "all":
        q = q.filter(Problem.problem_type == type)

    if order == "code":
        q = q.order_by(Problem.code.asc())
    elif order == "-code":
        q = q.order_by(Problem.code.desc())
    elif order == "name":
        q = q.order_by(Problem.name.asc())
    elif order == "-name":
        q = q.order_by(Problem.name.desc())
    elif order == "id":
        q = q.order_by(Problem.id.asc())
    else:
        q = q.order_by(Problem.id.desc())

    total = q.count()
    problems = q.offset((page-1)*page_size).limit(page_size).all()

    # Gom count + avg_score cho toàn bộ problems trong 1 aggregate query (tránh N+1)
    prob_ids = [p.id for p in problems]
    stats_map = {}
    if prob_ids:
        agg_rows = (
            db.query(
                Submission.problem_id,
                func.count(Submission.id).label("cnt"),
                func.avg(Submission.public_score).label("avg_s"),
            )
            .filter(Submission.problem_id.in_(prob_ids))
            .group_by(Submission.problem_id)
            .all()
        )
        stats_map = {r.problem_id: (int(r.cnt or 0), r.avg_s) for r in agg_rows}

    out_items = []
    for p in problems:
        cnt, avg_s = stats_map.get(p.id, (0, None))
        p_dict = {
            "id": p.id,
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "problem_type": p.problem_type,
            "metric": p.metric,
            "ac_threshold": p.ac_threshold,
            "max_submissions_per_day": p.max_submissions_per_day,
            "is_active": p.is_active,
            "is_public": p.is_public,
            "is_external_dataset": bool(p.is_external_dataset),
            "train_url": p.train_url or "",
            "test_url": p.test_url or "",
            "submission_count": cnt,
            "avg_score": round(float(avg_s), 4) if avg_s is not None else None
        }
        out_items.append(p_dict)

    return {
        "total": total,
        "page": page,
        "items": out_items
    }


@app.get("/api/problems/{code}", tags=["problems"])
def get_problem(
    code: str,
    contest_id: Optional[int] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    clean_code = code.strip()
    p = db.query(Problem).filter(
        (Problem.code == clean_code) |
        (Problem.code == clean_code.replace(" ", "-")) |
        (Problem.code == clean_code.replace("-", " "))
    ).first()
    if not p or not p.is_active:
        raise HTTPException(404, "Không tìm thấy bài tập")
    
    # Check current user
    raw_token = credentials.credentials if credentials else token
    user = None
    if raw_token:
        try:
            user = get_current_user(raw_token, db)
        except Exception:
            pass
    is_admin = bool(user and user.is_admin)

    # If problem is private (is_public == False), must be accessed within an active/ended contest or by admin
    if not p.is_public and not is_admin:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        in_valid_contest = False
        if contest_id:
            cp = (
                db.query(ContestProblem)
                .join(Contest, ContestProblem.contest_id == Contest.id)
                .filter(
                    ContestProblem.contest_id == contest_id,
                    ContestProblem.problem_id == p.id,
                    Contest.is_public == True,
                    Contest.start_time <= now
                )
                .first()
            )
            if cp:
                in_valid_contest = True
        if not in_valid_contest:
            has_valid_contest = (
                db.query(ContestProblem)
                .join(Contest, ContestProblem.contest_id == Contest.id)
                .filter(
                    ContestProblem.problem_id == p.id,
                    Contest.is_public == True,
                    Contest.start_time <= now
                )
                .first()
            ) is not None
            if not has_valid_contest:
                raise HTTPException(403, "Bài tập này đang ở chế độ riêng tư hoặc thuộc kỳ thi chưa bắt đầu.")

    result = ProblemOut.model_validate(p)
    if not is_admin:
        # Custom scoring logic is an admin-only implementation detail.
        result.custom_metric_code = ""
    return result


def _resolve_dataset_path(file_path_str: str) -> Path:
    """Xác định đường dẫn file dataset tuyệt đối hoặc tương đối một cách an toàn trên mọi hệ điều hành."""
    if not file_path_str:
        return Path("")
    p = Path(file_path_str)
    if p.is_absolute() and p.exists():
        return p
    target = DATASET_DIR / file_path_str
    if target.exists():
        return target
    # Trường hợp đường dẫn được lưu từ môi trường khác (VD Windows path sang Linux/Render)
    parts = p.parts
    if len(parts) >= 2:
        rel_target = DATASET_DIR / parts[-2] / parts[-1]
        if rel_target.exists():
            return rel_target
    if len(parts) >= 1:
        single_target = DATASET_DIR / parts[-1]
        if single_target.exists():
            return single_target
    return target


@app.get("/api/problems/{code}/download/{file_type}", tags=["problems"])
def download_dataset(
    code: str,
    file_type: str,  # train | test | sample
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    clean_code = code.strip()
    p = db.query(Problem).filter(
        (Problem.code == clean_code) |
        (Problem.code == clean_code.replace(" ", "-")) |
        (Problem.code == clean_code.replace("-", " "))
    ).first()
    if not p:
        raise HTTPException(404, "Không tìm thấy bài tập")

    raw_token = credentials.credentials if credentials else token
    user = None
    if raw_token:
        try:
            user = get_current_user(raw_token, db)
        except Exception:
            pass
    is_admin = bool(user and user.is_admin)

    if not is_admin:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        # Chặn tải nếu bài tập thuộc kỳ thi chưa bắt đầu
        upcoming = (
            db.query(Contest)
            .join(ContestProblem, Contest.id == ContestProblem.contest_id)
            .filter(
                ContestProblem.problem_id == p.id,
                Contest.is_public == True,
                Contest.start_time > now
            )
            .first()
        )
        if upcoming:
            raise HTTPException(403, f"Bài tập thuộc kỳ thi '{upcoming.name}' chưa bắt đầu. Bộ dữ liệu sẽ mở khi kỳ thi diễn ra.")
        
        # Chặn tải nếu bài tập ở chế độ riêng tư và không nằm trong kỳ thi đang/đã diễn ra
        if not p.is_public:
            has_started = (
                db.query(Contest)
                .join(ContestProblem, Contest.id == ContestProblem.contest_id)
                .filter(
                    ContestProblem.problem_id == p.id,
                    Contest.is_public == True,
                    Contest.start_time <= now
                )
                .first()
            ) is not None
            if not has_started:
                raise HTTPException(403, "Bài tập này đang ở chế độ riêng tư.")

    # External dataset redirect for large datasets (Google Drive / R2 / Hugging Face)
    if file_type == "train" and p.train_url:
        return RedirectResponse(url=p.train_url, status_code=302)
    if file_type == "test" and p.test_url:
        return RedirectResponse(url=p.test_url, status_code=302)

    # Derive sample_submission path from answer_file location
    answer_path = _resolve_dataset_path(p.answer_file) if p.answer_file else None
    sample_path = (answer_path.parent / "sample_submission.csv") if answer_path else None

    file_map = {
        "train": _resolve_dataset_path(p.train_file),
        "test": _resolve_dataset_path(p.test_file),
        "sample": sample_path,
    }
    if file_type not in file_map:
        raise HTTPException(400, "Loại file không hợp lệ (chọn train, test hoặc sample)")

    path = file_map[file_type]
    if not path or not path.exists():
        raise HTTPException(404, "File chưa có sẵn trên hệ thống.")

    filename_map = {"train": "train.csv", "test": "X_test.csv", "sample": "sample_submission.csv"}
    return FileResponse(path, filename=filename_map[file_type], media_type="text/csv; charset=utf-8")


def _build_starter_notebook(code: str, backend_url: str) -> dict:
    """Sinh Colab starter notebook (.ipynb) đã điền sẵn API mẫu cho 1 bài tập."""
    def code_cell(src: str):
        return {"cell_type": "code", "metadata": {}, "execution_count": None,
                "outputs": [], "source": src.splitlines(keepends=True)}

    def md_cell(src: str):
        return {"cell_type": "markdown", "metadata": {}, "source": src.splitlines(keepends=True)}

    cells = [
        md_cell(
            f"# AI Judge — Starter Notebook cho bài `{code}`\n"
            "\n"
            "Notebook này giúp bạn: đăng nhập, tải dataset, train model và nộp bài trực tiếp từ Colab.\n"
            "\n"
            "**Bước 1:** Điền `USERNAME` và `PASSWORD` (tài khoản do Ban tổ chức cấp) ở cell dưới rồi chạy lần lượt từng cell."
        ),
        code_cell(
            f'BASE = "{backend_url}"\n'
            f'PROBLEM = "{code}"\n'
            'USERNAME = ""  # <-- điền tên đăng nhập\n'
            'PASSWORD = ""  # <-- điền mật khẩu\n'
        ),
        md_cell("## 1. Đăng nhập lấy token"),
        code_cell(
            'import requests\n'
            '\n'
            'resp = requests.post(f"{BASE}/api/auth/login",\n'
            '                     json={"username": USERNAME, "password": PASSWORD})\n'
            'resp.raise_for_status()\n'
            'TOKEN = resp.json()["access_token"]\n'
            'HEADERS = {"Authorization": f"Bearer {TOKEN}"}\n'
            'print("Đăng nhập thành công.")\n'
        ),
        md_cell("## 2. Tải dataset (train.csv + X_test.csv + sample_submission.csv)"),
        code_cell(
            'for ft, fname in [("train", "train.csv"),\n'
            '                  ("test", "X_test.csv"),\n'
            '                  ("sample", "sample_submission.csv")]:\n'
            '    r = requests.get(f"{BASE}/api/problems/{PROBLEM}/download/{ft}",\n'
            '                     headers=HEADERS, allow_redirects=True)\n'
            '    r.raise_for_status()\n'
            '    with open(fname, "wb") as f:\n'
            '        f.write(r.content)\n'
            '    print("Đã tải", fname, f"({len(r.content)} bytes)")\n'
        ),
        md_cell(
            "## 3. Train model của bạn\n"
            "\n"
            "Đọc `train.csv`, huấn luyện mô hình, dự đoán trên `X_test.csv` và ghi ra `predictions.csv`.\n"
            "File nộp phải có cùng cấu trúc cột với `sample_submission.csv`."
        ),
        code_cell(
            'import pandas as pd\n'
            '\n'
            'train = pd.read_csv("train.csv")\n'
            'test = pd.read_csv("X_test.csv")\n'
            'sample = pd.read_csv("sample_submission.csv")\n'
            '\n'
            'print("train:", train.shape, "| test:", test.shape)\n'
            'print("Các cột cần nộp:", list(sample.columns))\n'
            '\n'
            '# TODO: train model tại đây, tạo cột dự đoán.\n'
            '# Ví dụ nộp thử bằng cách copy nhãn từ sample (baseline):\n'
            'submission = sample.copy()\n'
            'submission.to_csv("predictions.csv", index=False)\n'
            'print("Đã tạo predictions.csv")\n'
        ),
        md_cell("## 4. Nộp bài"),
        code_cell(
            'with open("predictions.csv", "rb") as f:\n'
            '    res = requests.post(f"{BASE}/api/problems/{PROBLEM}/submit",\n'
            '        headers=HEADERS,\n'
            '        files={"file": ("predictions.csv", f, "text/csv")},\n'
            '        data={"description": "Nộp từ Google Colab"})\n'
            'print(res.status_code)\n'
            'print(res.json())\n'
        ),
    ]

    return {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python"},
            "colab": {"provenance": []},
        },
        "cells": cells,
    }


@app.get("/api/problems/{code}/starter-notebook", tags=["problems"])
def starter_notebook(code: str, request: Request, db: Session = Depends(get_db)):
    """Trả về file .ipynb starter cho bài tập để thí sinh mở/tải và dùng trên Colab."""
    p = db.query(Problem).filter(Problem.code == code, Problem.is_active == True).first()
    if not p:
        raise HTTPException(404, "Không tìm thấy bài tập")

    backend_url = os.getenv("PUBLIC_BASE_URL", "").rstrip("/") or str(request.base_url).rstrip("/")
    nb = _build_starter_notebook(code, backend_url)

    filename = f"aijudge_{code}_starter.ipynb"
    return JSONResponse(
        content=nb,
        headers={
            "Content-Disposition": f"attachment; filename={filename}",
            "Cache-Control": "public, max-age=300",
        },
    )


# ─── Submissions ──────────────────────────────────────────────────────
def _count_today_submissions(db: Session, user_id: int, problem_id: int) -> int:
    today_start = datetime.now(timezone.utc).replace(tzinfo=None, hour=0, minute=0, second=0, microsecond=0)
    return db.query(Submission).filter(
        Submission.user_id == user_id,
        Submission.problem_id == problem_id,
        Submission.created_at >= today_start,
        Submission.status != "error"
    ).count()


@app.post("/api/problems/{code}/submit", tags=["submissions"])
async def submit(
    code: str,
    file: Optional[UploadFile] = File(None),
    text: Optional[str] = Form(None),
    description: str = Form(""),
    contest_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    user: User = Depends(auth_required)
):
    problem = db.query(Problem).filter(Problem.code == code, Problem.is_active == True).first()
    if not problem:
        raise HTTPException(404, "Không tìm thấy bài tập")

    # If contest_id is provided, validate contest
    contest = None
    if contest_id is not None:
        contest = db.query(Contest).filter(Contest.id == contest_id).first()
        if not contest:
            raise HTTPException(404, "Không tìm thấy kỳ thi này.")
        if not contest.is_public and not user.is_admin:
            raise HTTPException(403, "Kỳ thi này đang ở chế độ riêng tư.")
        in_contest = db.query(ContestProblem).filter(
            ContestProblem.contest_id == contest.id,
            ContestProblem.problem_id == problem.id
        ).first()
        if not in_contest:
            raise HTTPException(400, "Bài tập này không nằm trong kỳ thi chỉ định.")
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if not user.is_admin:
            if now < contest.start_time:
                raise HTTPException(400, "Kỳ thi chưa bắt đầu.")
            if now > contest.end_time:
                raise HTTPException(400, "Kỳ thi đã kết thúc.")

    # Private problem check: only submittable in contest or by admin
    if not problem.is_public and not user.is_admin and not contest:
        raise HTTPException(403, "Bài tập này đang ở chế độ Private. Bạn chỉ có thể nộp bài trong khuôn khổ Kỳ thi (Contest).")

    # Get submission content with size limit
    if file:
        content_bytes = await read_limited_file(file, MAX_SUBMISSION_FILE_SIZE)
        content = content_bytes.decode("utf-8", errors="replace")
    elif text:
        if len(text.encode("utf-8")) > MAX_SUBMISSION_FILE_SIZE:
            raise HTTPException(413, "Nội dung dự đoán vượt quá giới hạn cho phép (tối đa 10MB).")
        content = text
    else:
        raise HTTPException(400, "Vui lòng chọn file CSV hoặc dán nội dung dự đoán.")

    if not content.strip():
        raise HTTPException(400, "Nội dung bài nộp bị trống.")

    # Read answer file
    answer_path = _resolve_dataset_path(problem.answer_file)
    if not answer_path.exists():
        raise HTTPException(500, "Lỗi hệ thống: file đáp án chưa được cấu hình.")

    answer_text = answer_path.read_text(encoding="utf-8")

    # Quota/cooldown và insert phải là một critical section. Nếu kiểm tra trước
    # await đọc file, hai request đồng thời có thể cùng vượt qua giới hạn.
    submission_lock = _get_submission_lock(user.id, problem.id)
    await asyncio.to_thread(submission_lock.acquire)
    try:
        if db.bind.dialect.name != "sqlite":
            db.query(User).filter(User.id == user.id).with_for_update().one()

        today_count = _count_today_submissions(db, user.id, problem.id)
        if today_count >= problem.max_submissions_per_day:
            raise HTTPException(429, f"Bạn đã đạt giới hạn {problem.max_submissions_per_day} lần nộp hôm nay cho bài này.")

        if SUBMISSION_COOLDOWN_SECONDS > 0 and not user.is_admin:
            last_sub = db.query(Submission).filter(
                Submission.user_id == user.id
            ).order_by(Submission.id.desc()).first()
            if last_sub and last_sub.created_at:
                now = datetime.now(timezone.utc).replace(tzinfo=None)
                created = last_sub.created_at
                if created.tzinfo is not None:
                    created = created.replace(tzinfo=None)
                elapsed = (now - created).total_seconds()
                if elapsed < SUBMISSION_COOLDOWN_SECONDS:
                    wait_sec = max(1, int(SUBMISSION_COOLDOWN_SECONDS - elapsed))
                    raise HTTPException(
                        status_code=429,
                        detail=f"Thao tác quá nhanh! Vui lòng chờ {wait_sec}s nữa trước khi nộp bài tiếp."
                    )

        submission = Submission(
            user_id=user.id,
            problem_id=problem.id,
            contest_id=contest.id if contest else None,
            description=(description or "").strip()[:255],
            status="scoring"
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)
    finally:
        submission_lock.release()

    # Save submission file
    sub_path = UPLOAD_DIR / f"sub_{submission.id}.csv"
    sub_path.write_text(content, encoding="utf-8")
    submission.file_path = str(sub_path)

    # Score it — chạy trong thread pool để không block event loop
    # Cho phép nhiều bài nộp đồng thời mà không timeout
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,  # dùng ThreadPoolExecutor mặc định của Python
        partial(
            score_submission,
            submission_text=content,
            answer_text=answer_text,
            metric=problem.metric,
            public_ratio=problem.public_ratio,
            submission_id=submission.id,
            user_id=user.id,
            problem_id=problem.id,
            is_contest=bool(contest),
            custom_metric_code=problem.custom_metric_code or "",
            custom_higher_is_better=(
                problem.higher_is_better if problem.higher_is_better is not None else True
            ),
        )
    )

    if result["status"] == "error":
        submission.status = "error"
        submission.error_msg = result["error"]
        db.commit()
        raise HTTPException(422, result["error"])

    submission.public_score  = result["public_score"]
    submission.private_score = result["private_score"]
    submission.status = determine_verdict(
        result["public_score"],
        problem.metric,
        problem.ac_threshold,
        higher_is_better=result["higher_is_better"],
    )
    db.commit(); db.refresh(submission)

    return {
        "submission_id":  submission.id,
        "public_score":   submission.public_score,
        "status":         submission.status,
        "n_total":        result["n_total"],
        "n_public":       result["n_public"],
        "metric":         problem.metric,
        "remaining_today": max(0, problem.max_submissions_per_day - today_count - 1),
    }


@app.get("/api/problems/{code}/submissions", tags=["submissions"])
def my_submissions(
    code: str,
    db: Session = Depends(get_db),
    user: User = Depends(auth_required)
):
    problem = db.query(Problem).filter(Problem.code == code).first()
    if not problem:
        raise HTTPException(404, "Không tìm thấy bài tập")

    subs = db.query(Submission).filter(
        Submission.user_id == user.id,
        Submission.problem_id == problem.id
    ).order_by(Submission.created_at.desc()).limit(50).all()

    out = []
    for s in subs:
        item = SubmissionOut.model_validate(s)
        item.username = user.username
        item.problem_code = problem.code
        item.problem_name = problem.name
        item.metric = problem.metric
        item.can_download = True
        # Protect private score if submission is part of an unrevealed contest and user is not admin
        if not user.is_admin and s.contest_id:
            c = db.query(Contest).filter(Contest.id == s.contest_id).first()
            if c and not c.private_revealed:
                item.private_score = None
        out.append(item)
    return out


@app.get("/api/submissions", tags=["submissions"])
def all_submissions(
    page: int = 1,
    page_size: int = 30,
    problem_code: Optional[str] = Query(None, alias="code"),
    username: Optional[str] = None,
    status: Optional[str] = None,
    mine: bool = False,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
):
    raw_token = credentials.credentials if credentials else token
    current_user = None
    if raw_token:
        try:
            current_user = get_current_user(raw_token, db)
        except Exception:
            pass

    q = db.query(Submission)

    if mine:
        if not current_user:
            raise HTTPException(401, "Vui lòng đăng nhập để xem bài nộp của bạn.")
        q = q.filter(Submission.user_id == current_user.id)

    if problem_code:
        prob = db.query(Problem).filter(Problem.code == problem_code).first()
        if prob:
            q = q.filter(Submission.problem_id == prob.id)
        else:
            return {"total": 0, "items": []}

    if username:
        matched_users = db.query(User.id).filter(User.username.contains(username.strip())).all()
        user_ids = [u[0] for u in matched_users]
        q = q.filter(Submission.user_id.in_(user_ids))

    if status and status != "all":
        q = q.filter(Submission.status == status)

    q = q.order_by(Submission.created_at.desc())
    total = q.count()
    subs = (
        q.options(joinedload(Submission.user), joinedload(Submission.problem))
         .offset((page-1)*page_size)
         .limit(page_size)
         .all()
    )

    # Nạp trước các contest liên quan trong 1 query để tránh N+1 khi kiểm tra private_revealed
    contest_ids = {s.contest_id for s in subs if s.contest_id}
    contest_map = {}
    if contest_ids:
        for c in db.query(Contest).filter(Contest.id.in_(contest_ids)).all():
            contest_map[c.id] = c

    out = []
    for s in subs:
        u = s.user
        p = s.problem
        item = SubmissionOut.model_validate(s)
        item.username = u.username if u else "Anonymous"
        item.problem_code = p.code if p else f"P#{s.problem_id}"
        item.problem_name = p.name if p else ""
        item.metric = p.metric if p else ""
        if current_user:
            item.can_download = (s.user_id == current_user.id or current_user.is_admin)
        else:
            item.can_download = False

        # Protect private score: only admin or participants if contest private is revealed
        can_see_private = False
        if current_user and current_user.is_admin:
            can_see_private = True
        elif s.contest_id:
            c = contest_map.get(s.contest_id)
            if c and c.private_revealed:
                can_see_private = True

        if not can_see_private:
            item.private_score = None

        out.append(item)

    return {"total": total, "items": out}


@app.get("/api/submissions/{submission_id}/download", tags=["submissions"])
def download_submission_file(
    submission_id: int,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
):
    """Cho phép thí sinh tải lại file CSV bài nộp của chính mình, hoặc Admin tải bài bất kỳ."""
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise HTTPException(401, "Cần đăng nhập để tải file bài nộp.")
    current_user = get_current_user(raw_token, db)

    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(404, "Không tìm thấy bài nộp.")

    # Kiểm tra quyền: chỉ người nộp hoặc Admin mới được tải
    if sub.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(403, "Bạn không có quyền tải bài nộp của thí sinh khác.")

    sub_path = Path(sub.file_path) if sub.file_path else UPLOAD_DIR / f"sub_{sub.id}.csv"
    if not sub_path.exists():
        fallback = UPLOAD_DIR / f"sub_{sub.id}.csv"
        if fallback.exists():
            sub_path = fallback
        else:
            raise HTTPException(404, "File bài nộp không tồn tại trên hệ thống lưu trữ.")

    prob = db.query(Problem).filter(Problem.id == sub.problem_id).first()
    prob_code = prob.code if prob else f"P{sub.problem_id}"
    filename = f"submission_{sub.id}_{prob_code}.csv"

    return FileResponse(
        sub_path,
        media_type="text/csv",
        filename=filename,
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.get("/api/submissions/{submission_id}/preview", tags=["submissions"])
def preview_submission_content(
    submission_id: int,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
):
    """Xem nhanh 30 dòng đầu của bài nộp."""
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise HTTPException(401, "Cần đăng nhập để xem nội dung bài nộp.")
    current_user = get_current_user(raw_token, db)

    sub = db.query(Submission).filter(Submission.id == submission_id).first()
    if not sub:
        raise HTTPException(404, "Không tìm thấy bài nộp.")

    if sub.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(403, "Bạn không có quyền xem nội dung bài nộp của thí sinh khác.")

    sub_path = Path(sub.file_path) if sub.file_path else UPLOAD_DIR / f"sub_{sub.id}.csv"
    if not sub_path.exists():
        fallback = UPLOAD_DIR / f"sub_{sub.id}.csv"
        if fallback.exists():
            sub_path = fallback
        else:
            raise HTTPException(404, "File bài nộp không tồn tại trên hệ thống lưu trữ.")

    content = sub_path.read_text(encoding="utf-8", errors="replace")
    lines = [l.strip() for l in content.strip().split("\n") if l.strip()]
    return {
        "submission_id": sub.id,
        "total_lines": len(lines),
        "preview_lines": lines[:30],
        "is_truncated": len(lines) > 30
    }


# ─── Leaderboard ──────────────────────────────────────────────────────────────
@app.get("/api/problems/{code}/leaderboard", tags=["leaderboard"])
def leaderboard(
    code: str,
    type: Literal["public", "private"] = "public",
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    if type not in ("public", "private"):
        raise HTTPException(422, "Loại leaderboard chỉ nhận 'public' hoặc 'private'.")
    problem = db.query(Problem).filter(Problem.code == code).first()
    if not problem:
        raise HTTPException(404, "Không tìm thấy bài tập")

    if type == "private":
        raw_token = credentials.credentials if credentials else token
        user = None
        if raw_token:
            try:
                user = get_current_user(raw_token, db)
            except Exception:
                pass
        if not user or not user.is_admin:
            raise HTTPException(403, "Chỉ quản trị viên mới có quyền xem bảng xếp hạng Private của bài tập.")

    metric_col = Submission.public_score if type == "public" else Submission.private_score

    higher_is_better = metric_higher_is_better(
        problem.metric,
        problem.higher_is_better if problem.higher_is_better is not None else True,
    )
    if not higher_is_better:
        best_score_expr = func.min(metric_col)
    else:
        best_score_expr = func.max(metric_col)

    rows = (
        db.query(
            Submission.user_id,
            User.username,
            best_score_expr.label("best_score"),
            func.count(Submission.id).label("sub_count"),
            func.max(Submission.created_at).label("last_time"),
        )
        .join(User, Submission.user_id == User.id)
        .filter(
            Submission.problem_id == problem.id,
            metric_col.isnot(None),
        )
        .group_by(Submission.user_id, User.username)
        .order_by(best_score_expr.desc() if higher_is_better else best_score_expr.asc())
        .limit(100)
        .all()
    )

    entries = []
    for rank, row in enumerate(rows, 1):
        entries.append({
            "rank": rank,
            "username": row.username if row.username else "Anonymous",
            "best_score": round(row.best_score, 6) if row.best_score is not None else None,
            "submission_count": row.sub_count,
            "last_submission": row.last_time.isoformat() if row.last_time else None,
        })

    return {
        "problem_code": code,
        "metric": problem.metric,
        "type": type,
        "entries": entries,
    }


# ─── Contests ─────────────────────────────────────────────────────────────────
@app.get("/api/contests", tags=["contests"])
def list_contests(db: Session = Depends(get_db)):
    contests = db.query(Contest).filter(Contest.is_public == True).all()
    out = []
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for c in contests:
        is_upcoming = now < c.start_time
        problems_info = []
        if not is_upcoming:
            for cp in sorted(c.problems, key=lambda x: x.order):
                p = cp.problem
                if p and p.is_active:
                    problems_info.append({
                        "code": p.code,
                        "name": p.name,
                        "metric": p.metric,
                        "problem_type": p.problem_type,
                    })
        out.append({
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "start_time": _utc_iso(c.start_time),
            "end_time": _utc_iso(c.end_time),
            "problem_count": len(c.problems),
            "problems": problems_info,
            "status": "ongoing" if c.start_time <= now <= c.end_time else ("upcoming" if now < c.start_time else "ended")
        })
    return out


@app.get("/api/contests/{contest_id}", tags=["contests"])
def get_contest(
    contest_id: int,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    c = db.query(Contest).filter(Contest.id == contest_id).first()
    if not c:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    raw_token = credentials.credentials if credentials else token
    user = None
    if raw_token:
        try:
            user = get_current_user(raw_token, db)
        except Exception:
            pass
    is_admin = bool(user and user.is_admin)
    if not c.is_public and not is_admin:
        raise HTTPException(404, "Không tìm thấy kỳ thi")

    is_upcoming = now < c.start_time
    problems_info = []
    if not is_upcoming or is_admin:
        for cp in sorted(c.problems, key=lambda x: x.order):
            p = cp.problem
            if p:
                problems_info.append({
                    "id": p.id,
                    "code": p.code,
                    "name": p.name,
                    "description": p.description,
                    "metric": p.metric,
                    "problem_type": p.problem_type,
                    "ac_threshold": p.ac_threshold,
                    "max_submissions_per_day": p.max_submissions_per_day,
                    "is_active": p.is_active
                })
    
    subs_q = db.query(Submission).filter(Submission.contest_id == c.id)
    total_submissions = subs_q.count()
    user_ids = [r[0] for r in subs_q.with_entities(Submission.user_id).distinct().all()]

    return {
        "id": c.id,
        "name": c.name,
        "description": c.description,
        "start_time": _utc_iso(c.start_time),
        "end_time": _utc_iso(c.end_time),
        "is_public": c.is_public,
        "private_revealed": c.private_revealed,
        "status": "ongoing" if c.start_time <= now <= c.end_time else ("upcoming" if now < c.start_time else "ended"),
        "problems": problems_info,
        "problem_count": len(problems_info),
        "participant_count": len(user_ids),
        "total_submissions": total_submissions
    }


@app.get("/api/contests/{contest_id}/leaderboard", tags=["contests"])
def get_contest_leaderboard(
    contest_id: int,
    type: Literal["public", "private"] = "public",
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    if type not in ("public", "private"):
        raise HTTPException(422, "Loại leaderboard chỉ nhận 'public' hoặc 'private'.")
    c = db.query(Contest).filter(Contest.id == contest_id).first()
    if not c:
        raise HTTPException(404, "Không tìm thấy kỳ thi")

    raw_token = credentials.credentials if credentials else token
    user = None
    if raw_token:
        try:
            user = get_current_user(raw_token, db)
        except Exception:
            pass
    is_admin = bool(user and user.is_admin)
    if not c.is_public and not is_admin:
        raise HTTPException(404, "Không tìm thấy kỳ thi")

    if type == "private" and not c.private_revealed:
        if not user or not user.is_admin:
            raise HTTPException(403, "Điểm và bảng xếp hạng Private của kỳ thi này chưa được công bố.")
    
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    status_str = "ongoing" if c.start_time <= now <= c.end_time else ("upcoming" if now < c.start_time else "ended")

    metric_col = Submission.public_score if type == "public" else Submission.private_score

    problems_list = []
    prob_map = {}
    problem_directions = {}
    for cp in sorted(c.problems, key=lambda x: x.order):
        p = cp.problem
        if p:
            problems_list.append({
                "id": p.id,
                "code": p.code,
                "name": p.name,
                "metric": p.metric
            })
            prob_map[p.id] = p
            problem_directions[p.code] = metric_higher_is_better(
                p.metric,
                p.higher_is_better if p.higher_is_better is not None else True,
            )

    # Chỉ bài nộp gắn đúng contest_id mới được tính. Không nhập nhằng với bài
    # luyện tập hoặc contest khác có cùng problem/thời gian.
    subs = db.query(Submission).filter(
        Submission.contest_id == c.id,
        Submission.problem_id.in_(list(prob_map.keys())),
        metric_col.isnot(None),
        Submission.status != "error"
    ).order_by(Submission.created_at.asc()).all()

    # Aggregate per user
    user_stats = {}
    for s in subs:
        uid = s.user_id
        if uid not in user_stats:
            user_stats[uid] = {
                "user_id": uid,
                "problem_scores": {},
                "problem_submissions": {},
                "total_submissions": 0,
                "last_submission": s.created_at
            }
        
        stat = user_stats[uid]
        stat["total_submissions"] += 1
        if not stat["last_submission"] or s.created_at > stat["last_submission"]:
            stat["last_submission"] = s.created_at

        prob = prob_map.get(s.problem_id)
        if prob:
            p_code = prob.code
            score = s.public_score if type == "public" else s.private_score
            if score is not None:
                stat["problem_submissions"][p_code] = stat["problem_submissions"].get(p_code, 0) + 1
                if p_code not in stat["problem_scores"]:
                    stat["problem_scores"][p_code] = score
                else:
                    curr = stat["problem_scores"][p_code]
                    if problem_directions[p_code] and score > curr:
                        stat["problem_scores"][p_code] = score
                    elif not problem_directions[p_code] and score < curr:
                        stat["problem_scores"][p_code] = score

    entries = []
    for uid, stat in user_stats.items():
        u = db.query(User).filter(User.id == uid).first()
        uname = u.username if u else f"User #{uid}"
        
        entries.append({
            "user_id": uid,
            "username": uname,
            "problem_scores": stat["problem_scores"],
            "overall_score": 0.0,
            "submission_count": stat["total_submissions"],
            "last_submission": stat["last_submission"].isoformat() if stat["last_submission"] else None
        })

    # Chuẩn hóa các metric khác thang đo bằng percentile theo từng bài. Điểm
    # tổng luôn nằm trong [0, 1], cao hơn là tốt hơn; bài chưa làm nhận 0 điểm.
    entry_by_user = {entry["user_id"]: entry for entry in entries}
    point_totals = {uid: 0.0 for uid in entry_by_user}
    for problem_info in problems_list:
        code = problem_info["code"]
        scored = [
            (entry["user_id"], entry["problem_scores"][code])
            for entry in entries
            if code in entry["problem_scores"]
        ]
        scored.sort(key=lambda row: row[1], reverse=problem_directions[code])
        if len(scored) == 1:
            point_totals[scored[0][0]] += 1.0
        elif scored:
            denominator = len(scored) - 1
            first_position_by_score = {}
            for position, (uid, score) in enumerate(scored):
                first_position_by_score.setdefault(score, position)
                point_totals[uid] += 1.0 - (first_position_by_score[score] / denominator)

    problem_count = max(1, len(problems_list))
    for entry in entries:
        entry["overall_score"] = round(point_totals[entry["user_id"]] / problem_count, 6)

    entries.sort(key=lambda x: (-x["overall_score"], x["submission_count"], x["last_submission"] or ""))

    for rank, entry in enumerate(entries, 1):
        entry["rank"] = rank

    return {
        "contest_id": c.id,
        "contest_name": c.name,
        "status": status_str,
        "type": type,
        "private_revealed": c.private_revealed,
        "problems": problems_list,
        "entries": entries,
        "last_updated": datetime.now(timezone.utc).isoformat()
    }


@app.get("/api/contests/{contest_id}/submissions", tags=["contests"])
def get_contest_submissions(
    contest_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(auth_required)
):
    c = db.query(Contest).filter(Contest.id == contest_id).first()
    if not c:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    if not c.is_public and not user.is_admin:
        raise HTTPException(404, "Không tìm thấy kỳ thi")

    prob_map = {cp.problem_id: cp.problem for cp in c.problems if cp.problem}

    subs = db.query(Submission).filter(
        Submission.user_id == user.id,
        Submission.contest_id == c.id,
    ).order_by(Submission.created_at.desc()).limit(100).all()

    out = []
    for s in subs:
        p = prob_map.get(s.problem_id)
        out.append({
            "id": s.id,
            "problem_code": p.code if p else f"#{s.problem_id}",
            "problem_name": p.name if p else "Bài tập",
            "metric": p.metric if p else "accuracy",
            "description": s.description,
            "public_score": s.public_score,
            "private_score": s.private_score if (c.private_revealed or user.is_admin) else None,
            "status": s.status,
            "created_at": s.created_at.isoformat() if s.created_at else None
        })
    return out



# ─── Admin Endpoints ──────────────────────────────────────────────────────────
@app.get("/api/admin/problems", tags=["admin"])
def admin_list_problems(
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Lấy danh sách tất cả các bài tập (kể cả bài ẩn) cho trang quản trị."""
    problems = db.query(Problem).order_by(Problem.id.desc()).all()
    out = []
    for p in problems:
        p_dir = DATASET_DIR / p.code
        has_train = (p_dir / "train.csv").exists() or bool(p.train_url)
        has_test = (p_dir / "X_test.csv").exists() or bool(p.test_url)
        has_ans = (p_dir / "y_answer.csv").exists()
        has_sample = (p_dir / "sample_submission.csv").exists()
        
        sub_count = db.query(Submission).filter(Submission.problem_id == p.id).count()
        out.append({
            "id": p.id,
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "problem_type": p.problem_type,
            "metric": p.metric,
            "ac_threshold": p.ac_threshold,
            "max_submissions_per_day": p.max_submissions_per_day,
            "public_ratio": p.public_ratio,
            "is_active": p.is_active,
            "is_public": p.is_public,
            "is_external_dataset": bool(p.is_external_dataset),
            "train_url": p.train_url or "",
            "test_url": p.test_url or "",
            "custom_metric_code": p.custom_metric_code or "",
            "higher_is_better": p.higher_is_better if p.higher_is_better is not None else True,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "submission_count": sub_count,
            "dataset_status": {
                "complete": has_train and has_test and has_ans,
                "has_train": has_train,
                "has_test": has_test,
                "has_answer": has_ans,
                "has_sample": has_sample,
            }
        })
    return out


@app.post("/api/admin/problems/toggle-active/{code}", tags=["admin"])
def admin_toggle_problem_active(
    code: str,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Bật/tắt trạng thái mở bài tập cho thí sinh."""
    p = db.query(Problem).filter(Problem.code == code).first()
    if not p:
        raise HTTPException(404, f"Không tìm thấy bài tập mã {code}")
    p.is_active = not p.is_active
    db.commit()
    db.refresh(p)
    return {"code": p.code, "is_active": p.is_active, "name": p.name}


@app.post("/api/admin/problems/toggle-public/{code}", tags=["admin"])
def admin_toggle_problem_public(
    code: str,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Bật/tắt chế độ Public (Công khai trên /problems) hoặc Private (chỉ dùng cho kỳ thi)."""
    p = db.query(Problem).filter(Problem.code == code).first()
    if not p:
        raise HTTPException(404, f"Không tìm thấy bài tập mã {code}")
    p.is_public = not p.is_public
    db.commit()
    db.refresh(p)
    return {"code": p.code, "is_public": p.is_public, "name": p.name}


@app.put("/api/admin/problems/{code}", tags=["admin"])
async def admin_update_problem(
    code: str,
    name: Optional[str] = Form(None),
    description: Optional[str] = Form(None),
    problem_type: Optional[str] = Form(None),
    metric: Optional[str] = Form(None),
    ac_threshold: Optional[float] = Form(None),
    max_submissions_per_day: Optional[int] = Form(None),
    public_ratio: Optional[float] = Form(None),
    is_public: Optional[bool] = Form(None),
    is_active: Optional[bool] = Form(None),
    custom_metric_code: Optional[str] = Form(None),
    higher_is_better: Optional[bool] = Form(None),
    train_url: Optional[str] = Form(None),
    test_url: Optional[str] = Form(None),
    answer_file: Optional[UploadFile] = File(None),
    sample_sub_file: Optional[UploadFile] = File(None),
    train_file: Optional[UploadFile] = File(None),
    test_file: Optional[UploadFile] = File(None),
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Cập nhật thông tin cấu hình, metric hoặc dataset của bài tập."""
    p = db.query(Problem).filter(Problem.code == code).first()
    if not p:
        raise HTTPException(404, f"Không tìm thấy bài tập {code}")

    next_metric = metric if metric is not None else p.metric
    next_custom_code = custom_metric_code if custom_metric_code is not None else (p.custom_metric_code or "")
    next_higher_is_better = (
        higher_is_better
        if higher_is_better is not None
        else (p.higher_is_better if p.higher_is_better is not None else True)
    )
    _validate_metric_configuration(next_metric, next_custom_code, next_higher_is_better)
    
    if name is not None and name.strip():
        p.name = name.strip()
    if description is not None:
        p.description = description.strip()
    if problem_type is not None:
        p.problem_type = problem_type
    if metric is not None:
        p.metric = metric
    if ac_threshold is not None:
        p.ac_threshold = ac_threshold
    if max_submissions_per_day is not None:
        p.max_submissions_per_day = max(1, max_submissions_per_day)
    if public_ratio is not None:
        p.public_ratio = max(0.1, min(0.9, public_ratio))
    if is_public is not None:
        p.is_public = is_public
    if is_active is not None:
        p.is_active = is_active
    if custom_metric_code is not None:
        p.custom_metric_code = custom_metric_code.strip()
    if higher_is_better is not None:
        p.higher_is_better = higher_is_better
    if train_url is not None:
        p.train_url = train_url.strip()
        if p.train_url:
            p.is_external_dataset = True
    if test_url is not None:
        p.test_url = test_url.strip()
        if p.test_url:
            p.is_external_dataset = True

    prob_dir = DATASET_DIR / p.code
    prob_dir.mkdir(parents=True, exist_ok=True)

    # Cập nhật file nếu có upload
    if answer_file and answer_file.filename:
        ans_path = prob_dir / "y_answer.csv"
        with open(ans_path, "wb") as f:
            shutil.copyfileobj(answer_file.file, f)
        p.answer_file = f"{p.code}/y_answer.csv"

    if sample_sub_file and sample_sub_file.filename:
        sub_path = prob_dir / "sample_submission.csv"
        with open(sub_path, "wb") as f:
            shutil.copyfileobj(sample_sub_file.file, f)

    if train_file and train_file.filename:
        tr_path = prob_dir / "train.csv"
        with open(tr_path, "wb") as f:
            shutil.copyfileobj(train_file.file, f)
        p.train_file = f"{p.code}/train.csv"

    if test_file and test_file.filename:
        te_path = prob_dir / "X_test.csv"
        with open(te_path, "wb") as f:
            shutil.copyfileobj(test_file.file, f)
        p.test_file = f"{p.code}/X_test.csv"

    db.commit()
    db.refresh(p)

    return {
        "success": True,
        "message": f"Cập nhật bài tập {p.code} thành công!",
        "problem": ProblemOut.model_validate(p)
    }


@app.delete("/api/admin/problems/{code}", tags=["admin"])
def admin_delete_problem(
    code: str,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Xóa bài tập cùng tất cả bài nộp và liên kết kỳ thi."""
    p = db.query(Problem).filter(Problem.code == code).first()
    if not p:
        raise HTTPException(404, f"Không tìm thấy bài tập {code}")
    
    # Xóa liên kết kỳ thi
    db.query(ContestProblem).filter(ContestProblem.problem_id == p.id).delete()
    # Xóa các bài nộp
    db.query(Submission).filter(Submission.problem_id == p.id).delete()
    # Xóa problem
    db.delete(p)
    db.commit()

    return {
        "success": True,
        "message": f"Đã xóa bài tập {code} thành công."
    }


@app.post("/api/admin/datasets/inspect-csv", tags=["admin"])
async def admin_inspect_csv(
    file: UploadFile = File(...),
    admin: User = Depends(admin_required)
):
    """Kiểm tra nhanh file CSV, trả về danh sách cột, số dòng và preview 5 dòng."""
    if not file.filename.endswith(('.csv', '.txt')):
        raise HTTPException(400, "Vui lòng chọn file có định dạng CSV (.csv hoặc .txt)")
    
    content = await read_limited_file(file, MAX_DATASET_FILE_SIZE)
    try:
        df = pd.read_csv(io.BytesIO(content), nrows=500)
    except Exception as e:
        raise HTTPException(400, f"Không thể đọc file CSV: {str(e)}")
    
    if df.empty or len(df.columns) == 0:
        raise HTTPException(400, "File CSV không chứa dữ liệu hoặc không có cột nào.")
    
    # Tính tổng số dòng sơ bộ
    lines = content.count(b'\n')
    total_rows = max(len(df), lines - 1)
    
    # Gợi ý cột target phổ biến
    lower_cols = [c.lower() for c in df.columns]
    candidate_targets = ['target', 'label', 'class', 'survived', 'price', 'stroke', 'diagnosis', 'y', 'outcome']
    suggested = None
    for cand in candidate_targets:
        if cand in lower_cols:
            suggested = df.columns[lower_cols.index(cand)]
            break
    if not suggested:
        suggested = df.columns[-1]  # Mặc định cột cuối cùng
    
    # Clean preview (chuyển NaN thành None để JSON serialize được)
    preview_df = df.head(5).fillna("")
    
    # Lấy kiểu dữ liệu
    dtypes = {}
    for col in df.columns:
        dt = str(df[col].dtype)
        if 'int' in dt:
            dtypes[col] = 'int64'
        elif 'float' in dt:
            dtypes[col] = 'float64'
        else:
            dtypes[col] = 'object'

    return {
        "filename": file.filename,
        "row_count": total_rows,
        "columns": list(df.columns),
        "suggested_target": suggested,
        "dtypes": dtypes,
        "preview": preview_df.to_dict(orient="records"),
    }


@app.post("/api/admin/problems/create-auto-split", tags=["admin"])
async def admin_create_problem_auto_split(
    code: str = Form(...),
    name: str = Form(...),
    description: str = Form(""),
    problem_type: str = Form("classification"),
    metric: str = Form("accuracy"),
    custom_metric_code: str = Form(""),
    higher_is_better: bool = Form(True),
    target_col: str = Form(...),
    train_ratio: float = Form(0.8),
    public_ratio: float = Form(0.3),
    max_submissions_per_day: int = Form(10),
    random_seed: int = Form(42),
    is_public: bool = Form(True),
    dataset_file: UploadFile = File(...),
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """
    Tạo bài tập mới và TỰ ĐỘNG TÁCH từ 1 file CSV gốc thành:
      - train.csv: Chứa đủ features + target
      - X_test.csv: Chỉ chứa features (đã bỏ target)
      - y_answer.csv: Chứa đáp án ẩn chuẩn
      - sample_submission.csv: File nộp bài mẫu
    """
    code = code.strip().upper()
    if not code or not re.match(r'^[A-Z0-9_-]{2,30}$', code):
        raise HTTPException(400, "Mã bài tập không hợp lệ (2-30 ký tự, chỉ gồm chữ cái, chữ số, _ hoặc -)")
    if db.query(Problem).filter(Problem.code == code).first():
        raise HTTPException(400, f"Mã bài tập '{code}' đã tồn tại trong hệ thống. Vui lòng chọn mã khác.")
    _validate_metric_configuration(metric, custom_metric_code, higher_is_better)
    
    content = await read_limited_file(dataset_file, MAX_DATASET_FILE_SIZE)
    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(400, f"Không thể đọc file CSV: {str(e)}")
    
    if target_col not in df.columns:
        raise HTTPException(400, f"Không tìm thấy cột mục tiêu '{target_col}' trong các cột của file ({list(df.columns)})")
    
    if len(df) < 10:
        raise HTTPException(400, "Dataset quá nhỏ (cần ít nhất 10 dòng dữ liệu).")
    
    # Loại bỏ các dòng có target là NaN
    df = df.dropna(subset=[target_col]).reset_index(drop=True)
    
    # Xáo trộn và phân tách theo train_ratio
    train_ratio = max(0.5, min(0.95, train_ratio))
    df_shuffled = df.sample(frac=1, random_state=random_seed).reset_index(drop=True)
    split_idx = int(len(df_shuffled) * train_ratio)
    
    train_df = df_shuffled.iloc[:split_idx].copy()
    test_df = df_shuffled.iloc[split_idx:].reset_index(drop=True).copy()
    
    # X_test không có target
    X_test_df = test_df.drop(columns=[target_col])
    
    # y_answer: Nếu có cột id, lưu cả id + target, nếu không chỉ lưu target
    id_cols = [c for c in test_df.columns if c.lower() in ('id', 'index', 'stt', 'row_id')]
    if id_cols:
        y_ans_df = test_df[[id_cols[0], target_col]]
        # Sample sub mẫu với giá trị đầu tiên của target
        sample_val = train_df[target_col].iloc[0]
        sample_sub_df = pd.DataFrame({id_cols[0]: test_df[id_cols[0]], target_col: sample_val})
    else:
        y_ans_df = test_df[[target_col]]
        sample_val = train_df[target_col].iloc[0]
        sample_sub_df = pd.DataFrame({target_col: [sample_val] * len(test_df)})
    
    # Lưu vào thư mục backend/datasets/{code}/
    prob_dir = DATASET_DIR / code
    prob_dir.mkdir(parents=True, exist_ok=True)
    
    train_path = prob_dir / "train.csv"
    test_path = prob_dir / "X_test.csv"
    ans_path = prob_dir / "y_answer.csv"
    sample_path = prob_dir / "sample_submission.csv"
    
    train_df.to_csv(train_path, index=False)
    X_test_df.to_csv(test_path, index=False)
    y_ans_df.to_csv(ans_path, index=False)
    sample_sub_df.to_csv(sample_path, index=False)
    
    # Lưu vào cơ sở dữ liệu
    prob = Problem(
        code=code,
        name=name.strip(),
        description=description.strip() or f"Mô tả bài toán {name}. Hãy huấn luyện mô hình dự đoán cột `{target_col}`.",
        problem_type=problem_type,
        metric=metric,
        custom_metric_code=custom_metric_code.strip(),
        higher_is_better=higher_is_better,
        ac_threshold=0.80 if metric_higher_is_better(metric, higher_is_better) else 5.0,
        max_submissions_per_day=max_submissions_per_day,
        public_ratio=max(0.1, min(0.9, public_ratio)),
        train_file=f"{code}/train.csv",
        test_file=f"{code}/X_test.csv",
        answer_file=f"{code}/y_answer.csv",
        is_public=is_public,
        is_active=True
    )
    db.add(prob)
    db.commit()
    db.refresh(prob)
    
    return {
        "success": True,
        "message": f"Tạo bài tập {code} thành công với bộ dữ liệu tự động tách!",
        "problem": {
            "id": prob.id,
            "code": prob.code,
            "name": prob.name,
            "problem_type": prob.problem_type,
            "metric": prob.metric,
            "is_public": prob.is_public,
            "n_train": len(train_df),
            "n_test": len(test_df),
            "target_col": target_col,
            "columns": list(X_test_df.columns),
        }
    }


@app.post("/api/admin/problems/create-manual", tags=["admin"])
async def admin_create_problem_manual(
    code: str = Form(...),
    name: str = Form(...),
    description: str = Form(""),
    problem_type: str = Form("classification"),
    metric: str = Form("accuracy"),
    custom_metric_code: str = Form(""),
    higher_is_better: bool = Form(True),
    public_ratio: float = Form(0.3),
    max_submissions_per_day: int = Form(10),
    is_public: bool = Form(True),
    train_file: UploadFile = File(...),
    test_file: UploadFile = File(...),
    answer_file: UploadFile = File(...),
    sample_sub_file: Optional[UploadFile] = File(None),
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Tạo bài tập với bộ dữ liệu upload thủ công từng file."""
    code = code.strip().upper()
    if not code or not re.match(r'^[A-Z0-9_-]{2,30}$', code):
        raise HTTPException(400, "Mã bài tập không hợp lệ (2-30 ký tự, chỉ gồm chữ cái, chữ số, _ hoặc -)")
    if db.query(Problem).filter(Problem.code == code).first():
        raise HTTPException(400, f"Mã bài tập '{code}' đã tồn tại trong hệ thống.")
    _validate_metric_configuration(metric, custom_metric_code, higher_is_better)
    
    prob_dir = DATASET_DIR / code
    prob_dir.mkdir(parents=True, exist_ok=True)
    
    train_path = prob_dir / "train.csv"
    test_path = prob_dir / "X_test.csv"
    ans_path = prob_dir / "y_answer.csv"
    sample_path = prob_dir / "sample_submission.csv"
    
    with open(train_path, "wb") as f:
        shutil.copyfileobj(train_file.file, f)
    with open(test_path, "wb") as f:
        shutil.copyfileobj(test_file.file, f)
    with open(ans_path, "wb") as f:
        shutil.copyfileobj(answer_file.file, f)
    
    if sample_sub_file:
        with open(sample_path, "wb") as f:
            shutil.copyfileobj(sample_sub_file.file, f)
    else:
        # Tự sinh sample submission từ answer_file
        try:
            ans_df = pd.read_csv(ans_path)
            sample_df = ans_df.copy()
            # Điền giá trị đầu tiên cho cột target
            if len(sample_df.columns) == 1:
                sample_df.iloc[:, 0] = sample_df.iloc[0, 0]
            elif len(sample_df.columns) >= 2:
                sample_df.iloc[:, 1] = sample_df.iloc[0, 1]
            sample_df.to_csv(sample_path, index=False)
        except Exception:
            pass

    prob = Problem(
        code=code,
        name=name.strip(),
        description=description.strip(),
        problem_type=problem_type,
        metric=metric,
        custom_metric_code=custom_metric_code.strip(),
        higher_is_better=higher_is_better,
        ac_threshold=0.80 if metric_higher_is_better(metric, higher_is_better) else 5.0,
        max_submissions_per_day=max_submissions_per_day,
        public_ratio=max(0.1, min(0.9, public_ratio)),
        train_file=f"{code}/train.csv",
        test_file=f"{code}/X_test.csv",
        answer_file=f"{code}/y_answer.csv",
        is_public=is_public,
        is_active=True
    )
    db.add(prob)
    db.commit()
    db.refresh(prob)

    return {
        "success": True,
        "message": f"Tạo bài tập {code} thành công với các file thủ công!",
        "problem": {
            "id": prob.id,
            "code": prob.code,
            "name": prob.name,
            "is_public": prob.is_public,
        }
    }


@app.post("/api/admin/problems/create-external", tags=["admin"])
async def admin_create_problem_external(
    code: str = Form(...),
    name: str = Form(...),
    description: str = Form(""),
    problem_type: str = Form("classification"),
    metric: str = Form("accuracy"),
    public_ratio: float = Form(0.3),
    max_submissions_per_day: int = Form(10),
    is_public: bool = Form(True),
    custom_metric_code: Optional[str] = Form(""),
    higher_is_better: bool = Form(True),
    train_url: str = Form(...),
    test_url: str = Form(...),
    answer_file: UploadFile = File(...),
    sample_sub_file: Optional[UploadFile] = File(None),
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """
    Tạo bài tập sử dụng Dataset lớn (Lưu trữ ngoài như Google Drive, Cloudflare R2, Hugging Face, S3).
    Hệ thống chỉ lưu trữ file đáp án y_answer.csv (Ground Truth) để chấm điểm và link tải dữ liệu.
    """
    code = code.strip().upper()
    if not code or not re.match(r'^[A-Z0-9_-]{2,30}$', code):
        raise HTTPException(400, "Mã bài tập không hợp lệ (2-30 ký tự, chỉ gồm chữ cái, chữ số, _ hoặc -)")
    if db.query(Problem).filter(Problem.code == code).first():
        raise HTTPException(400, f"Mã bài tập '{code}' đã tồn tại trong hệ thống.")
    _validate_metric_configuration(metric, custom_metric_code or "", higher_is_better)
    
    train_url = train_url.strip()
    test_url = test_url.strip()
    if not train_url or not train_url.startswith(("http://", "https://")):
        raise HTTPException(400, "Đường link Train Dataset phải là URL hợp lệ (bắt đầu bằng http:// hoặc https://).")
    if not test_url or not test_url.startswith(("http://", "https://")):
        raise HTTPException(400, "Đường link Test Dataset phải là URL hợp lệ (bắt đầu bằng http:// hoặc https://).")

    prob_dir = DATASET_DIR / code
    prob_dir.mkdir(parents=True, exist_ok=True)
    
    ans_path = prob_dir / "y_answer.csv"
    sample_path = prob_dir / "sample_submission.csv"
    
    with open(ans_path, "wb") as f:
        shutil.copyfileobj(answer_file.file, f)
    
    if sample_sub_file:
        with open(sample_path, "wb") as f:
            shutil.copyfileobj(sample_sub_file.file, f)
    else:
        # Tự sinh sample submission từ answer_file
        try:
            ans_df = pd.read_csv(ans_path)
            sample_df = ans_df.copy()
            if len(sample_df.columns) == 1:
                sample_df.iloc[:, 0] = sample_df.iloc[0, 0]
            elif len(sample_df.columns) >= 2:
                sample_df.iloc[:, 1] = sample_df.iloc[0, 1]
            sample_df.to_csv(sample_path, index=False)
        except Exception:
            pass

    # Ghi chú file dataset_urls.txt trong thư mục để dễ tra cứu hoặc export ZIP
    urls_txt = prob_dir / "dataset_urls.txt"
    urls_txt.write_text(
        f"Problem: {code} - {name}\n"
        f"Train Dataset URL: {train_url}\n"
        f"Test Dataset URL: {test_url}\n"
        f"Created At: {datetime.utcnow().isoformat()}\n",
        encoding="utf-8"
    )

    prob = Problem(
        code=code,
        name=name.strip(),
        description=description.strip(),
        problem_type=problem_type,
        metric=metric,
        ac_threshold=0.80 if metric_higher_is_better(metric, higher_is_better) else 5.0,
        max_submissions_per_day=max_submissions_per_day,
        public_ratio=max(0.1, min(0.9, public_ratio)),
        custom_metric_code=custom_metric_code.strip() if custom_metric_code else "",
        higher_is_better=higher_is_better,
        train_file="",
        test_file="",
        answer_file=f"{code}/y_answer.csv",
        train_url=train_url,
        test_url=test_url,
        is_external_dataset=True,
        is_public=is_public,
        is_active=True
    )
    db.add(prob)
    db.commit()
    db.refresh(prob)

    return {
        "success": True,
        "message": f"Tạo bài tập {code} thành công với liên kết ngoài cho dataset lớn!",
        "problem": {
            "id": prob.id,
            "code": prob.code,
            "name": prob.name,
            "train_url": prob.train_url,
            "test_url": prob.test_url,
            "is_external_dataset": prob.is_external_dataset,
            "is_public": prob.is_public,
        }
    }


@app.get("/api/admin/problems/{code}/export-dataset", tags=["admin"])
def admin_export_dataset(
    code: str,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db)
):
    """Đóng gói và tải về file ZIP chứa trọn bộ dataset của bài tập cho Admin kiểm tra."""
    raw_token = credentials.credentials if credentials else token
    if not raw_token:
        raise HTTPException(401, "Cần đăng nhập với quyền Admin để tải trọn bộ dataset.")
    admin = get_current_user(raw_token, db)
    if not admin.is_admin:
        raise HTTPException(403, "Chỉ quản trị viên mới có quyền tải trọn bộ dataset.")

    p = db.query(Problem).filter(Problem.code == code).first()
    if not p:
        raise HTTPException(404, f"Không tìm thấy bài tập {code}")

    prob_dir = (DATASET_DIR / p.code).resolve()
    if not prob_dir.is_relative_to(DATASET_DIR.resolve()) or not prob_dir.exists():
        raise HTTPException(404, f"Không tìm thấy thư mục dataset của bài {code}")
    
    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in prob_dir.iterdir():
            if f.is_file():
                zf.write(f, arcname=f.name)
    
    zip_buffer.seek(0)
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=dataset_{code}.zip"}
    )


# ─── Admin Contest Management ─────────────────────────────────────────────────
class AdminContestCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    start_time: str  # ISO or YYYY-MM-DDTHH:MM
    end_time: str    # ISO or YYYY-MM-DDTHH:MM
    is_public: bool = True
    problem_codes: List[str] = []


@app.get("/api/admin/contests", tags=["admin"])
def admin_list_contests(
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Lấy danh sách toàn bộ các kỳ thi cho Admin quản lý."""
    contests = db.query(Contest).order_by(Contest.id.desc()).all()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    out = []
    for c in contests:
        problems_info = []
        for cp in sorted(c.problems, key=lambda x: x.order):
            p = cp.problem
            if p:
                problems_info.append({
                    "id": p.id,
                    "code": p.code,
                    "name": p.name,
                    "metric": p.metric,
                    "problem_type": p.problem_type,
                    "is_public": p.is_public,
                    "is_active": p.is_active,
                })
        
        subs_q = db.query(Submission).filter(Submission.contest_id == c.id)
        total_submissions = subs_q.count()
        user_ids = [r[0] for r in subs_q.with_entities(Submission.user_id).distinct().all()]
        
        status_str = "ongoing" if c.start_time <= now <= c.end_time else ("upcoming" if now < c.start_time else "ended")
        
        out.append({
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "start_time": _utc_iso(c.start_time),
            "end_time": _utc_iso(c.end_time),
            "is_public": c.is_public,
            "private_revealed": c.private_revealed,
            "status": status_str,
            "problem_count": len(problems_info),
            "problems": problems_info,
            "participant_count": len(user_ids),
            "submission_count": total_submissions,
            "created_at": c.created_at.isoformat() if c.created_at else None
        })
    return out


@app.post("/api/admin/contests", tags=["admin"])
def admin_create_contest(
    data: AdminContestCreate,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Tạo kỳ thi mới kèm danh sách các bài tập."""
    if not data.name.strip():
        raise HTTPException(400, "Tên kỳ thi không được để trống")
    try:
        start_dt = _parse_utc_datetime(data.start_time)
        end_dt = _parse_utc_datetime(data.end_time)
    except Exception as e:
        raise HTTPException(400, f"Định dạng thời gian không hợp lệ: {str(e)}")
    
    if start_dt >= end_dt:
        raise HTTPException(400, "Thời gian bắt đầu phải trước thời gian kết thúc")
    
    contest = Contest(
        name=data.name.strip(),
        description=data.description.strip(),
        start_time=start_dt,
        end_time=end_dt,
        is_public=data.is_public,
        private_revealed=False
    )
    db.add(contest)
    db.commit()
    db.refresh(contest)
    
    # Gán các bài tập vào kỳ thi
    if data.problem_codes:
        for idx, code in enumerate(data.problem_codes):
            prob = db.query(Problem).filter(Problem.code == code.strip()).first()
            if prob:
                cp = ContestProblem(contest_id=contest.id, problem_id=prob.id, order=idx)
                db.add(cp)
        db.commit()
        db.refresh(contest)
        
    return {"success": True, "id": contest.id, "message": f"Tạo kỳ thi '{contest.name}' thành công!"}


@app.put("/api/admin/contests/{contest_id}", tags=["admin"])
def admin_update_contest(
    contest_id: int,
    data: AdminContestCreate,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Cập nhật thông tin kỳ thi và danh sách bài tập."""
    contest = db.query(Contest).filter(Contest.id == contest_id).first()
    if not contest:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    
    if not data.name.strip():
        raise HTTPException(400, "Tên kỳ thi không được để trống")
    try:
        start_dt = _parse_utc_datetime(data.start_time)
        end_dt = _parse_utc_datetime(data.end_time)
    except Exception as e:
        raise HTTPException(400, f"Định dạng thời gian không hợp lệ: {str(e)}")
    
    if start_dt >= end_dt:
        raise HTTPException(400, "Thời gian bắt đầu phải trước thời gian kết thúc")
        
    contest.name = data.name.strip()
    contest.description = data.description.strip()
    contest.start_time = start_dt
    contest.end_time = end_dt
    contest.is_public = data.is_public
    
    # Cập nhật danh sách bài tập
    db.query(ContestProblem).filter(ContestProblem.contest_id == contest.id).delete()
    if data.problem_codes:
        for idx, code in enumerate(data.problem_codes):
            prob = db.query(Problem).filter(Problem.code == code.strip()).first()
            if prob:
                cp = ContestProblem(contest_id=contest.id, problem_id=prob.id, order=idx)
                db.add(cp)
                
    db.commit()
    db.refresh(contest)
    return {"success": True, "id": contest.id, "message": f"Cập nhật kỳ thi '{contest.name}' thành công!"}


@app.delete("/api/admin/contests/{contest_id}", tags=["admin"])
def admin_delete_contest(
    contest_id: int,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Xóa kỳ thi."""
    contest = db.query(Contest).filter(Contest.id == contest_id).first()
    if not contest:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    name = contest.name
    # Xóa các liên kết bài tập của contest
    db.query(ContestProblem).filter(ContestProblem.contest_id == contest_id).delete()
    # Gỡ contest_id khỏi các bài nộp
    db.query(Submission).filter(Submission.contest_id == contest_id).update({"contest_id": None})
    db.delete(contest)
    db.commit()
    return {"success": True, "message": f"Đã xóa kỳ thi '{name}' thành công."}


@app.post("/api/admin/contests/{contest_id}/toggle-public", tags=["admin"])
def admin_toggle_contest_public(
    contest_id: int,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Bật/tắt trạng thái công khai kỳ thi cho thí sinh."""
    contest = db.query(Contest).filter(Contest.id == contest_id).first()
    if not contest:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    contest.is_public = not contest.is_public
    db.commit()
    db.refresh(contest)
    return {"id": contest.id, "is_public": contest.is_public, "name": contest.name}


@app.post("/api/admin/contests/{contest_id}/toggle-reveal", tags=["admin"])
def admin_toggle_contest_reveal(
    contest_id: int,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Bật/tắt công bố bảng xếp hạng điểm Private."""
    contest = db.query(Contest).filter(Contest.id == contest_id).first()
    if not contest:
        raise HTTPException(404, "Không tìm thấy kỳ thi")
    contest.private_revealed = not contest.private_revealed
    db.commit()
    db.refresh(contest)
    return {"id": contest.id, "private_revealed": contest.private_revealed, "name": contest.name}


# ─── Admin User Management ───────────────────────────────────────────────────
class BatchGenerateUsersIn(BaseModel):
    count: int = 10
    prefix: str = "contestant"
    expiry_mode: str = "3_months"  # '3_months' | 'days' | 'permanent'
    expiry_days: Optional[int] = 90

class ExportUsersIn(BaseModel):
    users: Optional[List[dict]] = None


@app.get("/api/admin/users", tags=["admin"])
def admin_list_users(
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Lấy danh sách tất cả người dùng kèm số bài nộp và thời hạn sử dụng."""
    users = db.query(User).order_by(User.id.desc()).all()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    out = []
    for u in users:
        sub_count = db.query(Submission).filter(Submission.user_id == u.id).count()
        is_expired = bool(u.expires_at and now > u.expires_at)
        out.append({
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "is_admin": u.is_admin,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat() if u.created_at else None,
            "expires_at": u.expires_at.isoformat() if u.expires_at else None,
            "is_expired": is_expired,
            "submission_count": sub_count,
        })
    return out


@app.post("/api/admin/users/batch-generate", tags=["admin"])
def admin_batch_generate_users(
    data: BatchGenerateUsersIn,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Tự động sinh hàng loạt tài khoản thi đấu kèm mật khẩu ngẫu nhiên và ngày hết hạn."""
    import secrets
    count = max(1, min(200, data.count))
    prefix = re.sub(r'[^a-z0-9_]', '', data.prefix.strip().lower()) or "contestant"
    
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if data.expiry_mode == "3_months":
        expires_at = now + timedelta(days=90)
    elif data.expiry_mode == "days":
        days = max(1, data.expiry_days or 90)
        expires_at = now + timedelta(days=days)
    else:  # permanent
        expires_at = None

    existing_users = {u.username for u in db.query(User.username).all()}
    pwd_chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
    
    created_list = []
    curr_idx = 1
    
    for _ in range(count):
        while True:
            username = f"{prefix}_{curr_idx:02d}" if count < 100 else f"{prefix}_{curr_idx:03d}"
            curr_idx += 1
            if username not in existing_users:
                existing_users.add(username)
                break
        
        raw_password = "".join(secrets.choice(pwd_chars) for _ in range(8))
        email = f"{username}@aijudge.vn"
        
        user = User(
            username=username,
            email=email,
            password_hash=hash_password(raw_password),
            is_admin=False,
            is_active=True,
            expires_at=expires_at,
            created_at=now
        )
        db.add(user)
        created_list.append({
            "username": username,
            "password": raw_password,
            "email": email,
            "expires_at": expires_at.strftime("%d/%m/%Y %H:%M") if expires_at else "Vĩnh viễn",
            "created_at": now.strftime("%d/%m/%Y %H:%M")
        })
        
    db.commit()
    return {
        "success": True,
        "count": len(created_list),
        "expires_at": expires_at.isoformat() if expires_at else None,
        "users": created_list
    }


@app.post("/api/admin/users/export-excel", tags=["admin"])
def admin_export_excel(
    data: ExportUsersIn,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Xuất danh sách tài khoản ra file Excel .xlsx chuyên nghiệp."""
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Danh sách tài khoản"
    
    headers = ["STT", "Tên đăng nhập (Username)", "Mật khẩu ban đầu (Password)", "Email", "Thời hạn sử dụng (Expiry)", "Ngày tạo"]
    ws.append(headers)
    
    header_fill = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    thin_border = Border(
        left=Side(style='thin', color='D9D9D9'),
        right=Side(style='thin', color='D9D9D9'),
        top=Side(style='thin', color='D9D9D9'),
        bottom=Side(style='thin', color='D9D9D9')
    )
    
    for col_num in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_num)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        
    rows_data = []
    if data.users and len(data.users) > 0:
        rows_data = data.users
    else:
        all_users = db.query(User).filter(User.is_admin == False).order_by(User.id.desc()).all()
        for u in all_users:
            exp_text = u.expires_at.strftime("%d/%m/%Y") if u.expires_at else "Vĩnh viễn"
            rows_data.append({
                "username": u.username,
                "password": "[Đã mã hóa - chỉ xem lúc vừa tạo]",
                "email": u.email,
                "expires_at": exp_text,
                "created_at": u.created_at.strftime("%d/%m/%Y %H:%M") if u.created_at else ""
            })
            
    for idx, u in enumerate(rows_data, start=1):
        ws.append([
            idx,
            u.get("username", ""),
            u.get("password", ""),
            u.get("email", ""),
            u.get("expires_at", "Vĩnh viễn"),
            u.get("created_at", "")
        ])
        for col_num in range(1, len(headers) + 1):
            cell = ws.cell(row=idx + 1, column=col_num)
            cell.border = thin_border
            if col_num in (1, 5, 6):
                cell.alignment = Alignment(horizontal="center")

    for col in ws.columns:
        max_len = max(len(str(cell.value or '')) for cell in col)
        col_letter = openpyxl.utils.get_column_letter(col[0].column)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 14)
        
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    
    filename = f"tai_khoan_aijudge_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.xlsx"
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.delete("/api/admin/users/{user_id}", tags=["admin"])
def admin_delete_user(
    user_id: int,
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Xóa tài khoản người dùng và toàn bộ bài nộp liên quan."""
    if user_id == admin.id:
        raise HTTPException(400, "Không thể tự xóa tài khoản Admin đang đăng nhập.")
    
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(404, "Không tìm thấy người dùng này.")
        
    db.query(Submission).filter(Submission.user_id == user_id).delete()
    db.delete(target_user)
    db.commit()
    return {"success": True, "message": f"Đã xóa tài khoản '{target_user.username}'"}


@app.post("/api/admin/users/cleanup-expired", tags=["admin"])
def admin_cleanup_expired_users(
    admin: User = Depends(admin_required),
    db: Session = Depends(get_db)
):
    """Tự động dọn dẹp (xóa) toàn bộ các tài khoản đã quá hạn sử dụng."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    expired_users = db.query(User).filter(
        User.expires_at.isnot(None),
        User.expires_at < now,
        User.is_admin == False
    ).all()
    
    count = len(expired_users)
    for u in expired_users:
        db.query(Submission).filter(Submission.user_id == u.id).delete()
        db.delete(u)
        
    db.commit()
    return {"success": True, "deleted_count": count, "message": f"Đã dọn dẹp {count} tài khoản quá hạn."}


# ─── Serve React Static Build (Optional production bundle) ────────────────────
REACT_DIST = BASE_DIR.parent / "frontend-react" / "dist"
if REACT_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(REACT_DIST / "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        # Don't intercept API routes
        if full_path.startswith("api"):
            raise HTTPException(404, "API endpoint not found")
        try:
            resolved_dist = REACT_DIST.resolve()
            resolved_path = (REACT_DIST / full_path).resolve()
            if resolved_path.is_file() and resolved_path.is_relative_to(resolved_dist):
                return FileResponse(resolved_path)
        except Exception:
            pass
        return FileResponse(REACT_DIST / "index.html")


if __name__ == "__main__":
    import uvicorn
    print("[+] AI Judge Backend starting at http://127.0.0.1:8000")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
