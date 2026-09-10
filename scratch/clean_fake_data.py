import sqlite3

conn = sqlite3.connect(r"c:\Users\cp\Downloads\ai-judge\backend\aijudge.db")
cur = conn.cursor()

# 1. Xóa tất cả các bài nộp cũ (fake/mock/test)
cur.execute("DELETE FROM submissions")

# 2. Xóa các tài khoản fake mẫu
fake_users = ["nguyenvana", "tranthib", "levanc"]
for u in fake_users:
    cur.execute("DELETE FROM users WHERE username = ?", (u,))

# 3. Xóa các tài khoản test sinh ra lúc chạy script
cur.execute("DELETE FROM users WHERE username LIKE 'test_sv_%'")

conn.commit()

users = cur.execute("SELECT id, username, email, is_admin FROM users").fetchall()
subs_count = cur.execute("SELECT count(*) FROM submissions").fetchone()[0]
probs_count = cur.execute("SELECT count(*) FROM problems").fetchone()[0]

print("=== CƠ SỞ DỮ LIỆU ĐÃ ĐƯỢC LÀM SẠCH HOÀN TOÀN ===")
print("Người dùng còn lại:", users)
print("Số lượt nộp bài:", subs_count)
print("Số bài tập:", probs_count)

conn.close()
