"""
AI Judge — Script THÊM 5 BÀI KHÓ (chạy thủ công 1 lần vào DB bất kỳ).

Cách B (đang dùng): logic đã nằm trong backend/hard_problems.py và được
seed_database() TỰ GỌI mỗi lần khởi động, nên KHÔNG cần chạy tay nữa —
chỉ cần deploy là 5 bài AI-012..AI-016 tự xuất hiện (kể cả khi DB đã có bài gốc).

Script này giữ lại để chạy thủ công khi cần (ví dụ nạp vào 1 DB cụ thể):
  1) DB LOCAL (SQLite dev):
        cd backend
        python ../scratch/add_hard_problems.py

  2) DB khác qua DATABASE_URL:
        $env:DATABASE_URL = "postgresql://user:pass@host/db?sslmode=require"
        cd backend
        python ../scratch/add_hard_problems.py
        Remove-Item Env:\\DATABASE_URL
"""
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import SessionLocal, DATASET_DIR  # noqa: E402
from hard_problems import ensure_hard_problems  # noqa: E402


def main():
    db = SessionLocal()
    try:
        added = ensure_hard_problems(db, DATASET_DIR)
        print("\n================ KET QUA ================")
        print(f"  Da them moi : {len(added)} bai {added}")
        print(f"  DATASET_DIR : {DATASET_DIR}")
        print("=========================================")
    except Exception as e:
        db.rollback()
        print(f"[X] Loi khi them bai: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
