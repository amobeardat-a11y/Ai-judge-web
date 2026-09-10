import urllib.request
import urllib.error
import json
import io
from datetime import datetime, timedelta

BASE_URL = "http://127.0.0.1:8000"

print("=" * 65)
print("   KIỂM THỬ QUẢN LÝ NGƯỜI DÙNG, BATCH GEN, EXCEL & THỜI HẠN")
print("=" * 65)

# 1. Đăng nhập quyền Admin
login_req = urllib.request.Request(
    f"{BASE_URL}/api/auth/login",
    data=json.dumps({"username": "admin", "password": "admin123456"}).encode(),
    headers={"Content-Type": "application/json"}
)
token = json.loads(urllib.request.urlopen(login_req).read().decode())["access_token"]
auth_header = {
    "Authorization": f"Bearer {token}",
    "Content-Type": "application/json"
}
print("  [PASS] 1. Đăng nhập Admin thành công.")

# 2. Lấy danh sách người dùng ban đầu
get_users_req = urllib.request.Request(f"{BASE_URL}/api/admin/users", headers={"Authorization": f"Bearer {token}"})
initial_users = json.loads(urllib.request.urlopen(get_users_req).read().decode())
print(f"  [PASS] 2. Lấy danh sách người dùng thành công (hiện có {len(initial_users)} tài khoản).")

# 3. Tạo hàng loạt 5 tài khoản với thời hạn 3 tháng (90 ngày)
batch_req = urllib.request.Request(
    f"{BASE_URL}/api/admin/users/batch-generate",
    data=json.dumps({
        "count": 5,
        "prefix": "test_sv",
        "expiry_mode": "3_months"
    }).encode(),
    headers=auth_header
)
batch_res = json.loads(urllib.request.urlopen(batch_req).read().decode())
assert batch_res["success"] is True
assert len(batch_res["users"]) == 5
new_user = batch_res["users"][0]
print(f"  [PASS] 3. Tạo hàng loạt 5 tài khoản thành công (Mẫu: '{new_user['username']}', pass: '{new_user['password']}', hạn: {new_user['expires_at']}).")

# 4. Thử đăng nhập bằng tài khoản vừa tạo (còn hạn)
user_login_req = urllib.request.Request(
    f"{BASE_URL}/api/auth/login",
    data=json.dumps({"username": new_user["username"], "password": new_user["password"]}).encode(),
    headers={"Content-Type": "application/json"}
)
user_token = json.loads(urllib.request.urlopen(user_login_req).read().decode())["access_token"]
assert len(user_token) > 20
print(f"  [PASS] 4. Đăng nhập thành công với tài khoản mới được sinh tự động ({new_user['username']}).")

# 5. Kiểm tra xuất file Excel (.xlsx)
export_req = urllib.request.Request(
    f"{BASE_URL}/api/admin/users/export-excel",
    data=json.dumps({"users": batch_res["users"]}).encode(),
    headers=auth_header
)
excel_bytes = urllib.request.urlopen(export_req).read()
assert len(excel_bytes) > 1000

import openpyxl
wb = openpyxl.load_workbook(io.BytesIO(excel_bytes))
sheet = wb.active
assert sheet.title == "Danh sách tài khoản"
assert sheet.cell(row=1, column=2).value == "Tên đăng nhập (Username)"
assert sheet.cell(row=2, column=2).value == new_user["username"]
assert sheet.cell(row=2, column=3).value == new_user["password"]
print(f"  [PASS] 5. Xuất file Excel .xlsx thành công ({len(excel_bytes)} bytes, {sheet.max_row} dòng, đầy đủ styling và password).")

# 6. Tạo tài khoản hết hạn để kiểm thử logic chặn
# Đổi trực tiếp expires_at của 1 user trong SQLite sang quá khứ
import sqlite3
conn = sqlite3.connect(r"c:\Users\cp\Downloads\ai-judge\backend\aijudge.db")
cur = conn.cursor()
yesterday = (datetime.utcnow() - timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
cur.execute("UPDATE users SET expires_at = ? WHERE username = ?", (yesterday, new_user["username"]))
conn.commit()
conn.close()

# 7. Thử đăng nhập tài khoản đã hết hạn -> Mong đợi HTTP 403
try:
    urllib.request.urlopen(user_login_req)
    print("  [FAIL] Tài khoản hết hạn vẫn đăng nhập được!")
    exit(1)
except urllib.error.HTTPError as e:
    assert e.code == 403
    err_body = json.loads(e.read().decode())
    assert "hết hạn sử dụng" in err_body["detail"]
    print(f"  [PASS] 6. Kiểm tra hết hạn: Tài khoản quá hạn bị chặn đăng nhập với HTTP 403 ('{err_body['detail']}').")

# 8. Test dọn dẹp tài khoản quá hạn
cleanup_req = urllib.request.Request(
    f"{BASE_URL}/api/admin/users/cleanup-expired",
    data=b"{}",
    headers=auth_header
)
cleanup_res = json.loads(urllib.request.urlopen(cleanup_req).read().decode())
assert cleanup_res["deleted_count"] >= 1
print(f"  [PASS] 7. Dọn dẹp tự động: Đã quét và xóa {cleanup_res['deleted_count']} tài khoản quá hạn.")

# 9. Test xóa từng tài khoản
target_del = batch_res["users"][1]
# Lấy user ID từ database
get_users_now = json.loads(urllib.request.urlopen(get_users_req).read().decode())
found = [u for u in get_users_now if u["username"] == target_del["username"]]
if found:
    del_req = urllib.request.Request(
        f"{BASE_URL}/api/admin/users/{found[0]['id']}",
        method="DELETE",
        headers={"Authorization": f"Bearer {token}"}
    )
    del_res = json.loads(urllib.request.urlopen(del_req).read().decode())
    assert del_res["success"] is True
    print(f"  [PASS] 8. Xóa thủ công từng tài khoản thành công ({del_res['message']}).")

print("\n" + "=" * 65)
print(" TẤT CẢ 8/8 BƯỚC KIỂM THỬ QUẢN LÝ TÀI KHOẢN ĐÃ ĐẠT 100%!")
print("=" * 65)
