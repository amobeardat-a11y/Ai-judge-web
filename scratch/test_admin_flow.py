import urllib.request
import urllib.error
import json
import io
import os
import zipfile
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"

def post_multipart(url, fields, files, headers=None):
    boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW"
    body = io.BytesIO()
    
    for k, v in fields.items():
        body.write(f"--{boundary}\r\n".encode())
        body.write(f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode())
        body.write(f"{v}\r\n".encode())
        
    for k, (filename, content, content_type) in files.items():
        body.write(f"--{boundary}\r\n".encode())
        body.write(f'Content-Disposition: form-data; name="{k}"; filename="{filename}"\r\n'.encode())
        body.write(f"Content-Type: {content_type}\r\n\r\n".encode())
        if isinstance(content, str):
            content = content.encode('utf-8')
        body.write(content)
        body.write(b"\r\n")
        
    body.write(f"--{boundary}--\r\n".encode())
    
    req_headers = {
        "Content-Type": f"multipart/form-data; boundary={boundary}"
    }
    if headers:
        req_headers.update(headers)
        
    req = urllib.request.Request(url, data=body.getvalue(), headers=req_headers)
    return urllib.request.urlopen(req)

print("=" * 65)
print("     KIỂM THỬ TOÀN DIỆN LUỒNG ADMIN VÀ TỰ ĐỘNG TÁCH DATASET")
print("=" * 65)

# 1. Login as admin
login_req = urllib.request.Request(
    f"{BASE_URL}/api/auth/login",
    data=json.dumps({"username": "admin", "password": "admin123456"}).encode(),
    headers={"Content-Type": "application/json"}
)
token = json.loads(urllib.request.urlopen(login_req).read().decode())["access_token"]
auth_header = {"Authorization": f"Bearer {token}"}
print("  [PASS] 1. Đăng nhập quyền Admin thành công.")

# 2. Tạo sample CSV dataset để kiểm thử (Stroke dataset)
sample_csv = "id,age,hypertension,heart_disease,avg_glucose_level,bmi,stroke\n"
for i in range(1, 101):
    stroke = 1 if i % 4 == 0 else 0
    sample_csv += f"{i},{30 + (i%50)},{i%2},{1 if i%5==0 else 0},{80.5 + i*0.8},{22.0 + (i%15)},{stroke}\n"

# 3. Test API inspect-csv
inspect_res = post_multipart(
    f"{BASE_URL}/api/admin/datasets/inspect-csv",
    {},
    {"file": ("sample_stroke.csv", sample_csv, "text/csv")},
    headers=auth_header
)
inspect_data = json.loads(inspect_res.read().decode())
assert "stroke" in inspect_data["columns"]
assert inspect_data["suggested_target"] == "stroke"
assert len(inspect_data["preview"]) == 5
print(f"  [PASS] 2. Inspect CSV thành công (Gợi ý đúng target: '{inspect_data['suggested_target']}', {inspect_data['row_count']} dòng).")

# 4. Test API create-auto-split với mã AI-007
prob_code = "AI-007"
create_res = post_multipart(
    f"{BASE_URL}/api/admin/problems/create-auto-split",
    {
        "code": prob_code,
        "name": "Dự đoán nguy cơ đột quỵ não (Stroke Prediction)",
        "description": "Dự đoán bệnh nhân có nguy cơ bị đột quỵ hay không dựa trên các chỉ số y tế.",
        "problem_type": "classification",
        "metric": "auc_roc",
        "target_col": "stroke",
        "train_ratio": "0.75",
        "public_ratio": "0.3",
        "max_submissions_per_day": "10",
        "random_seed": "42",
    },
    {"dataset_file": ("stroke_dataset.csv", sample_csv, "text/csv")},
    headers=auth_header
)
create_data = json.loads(create_res.read().decode())
print(f"  [PASS] 3. Tạo bài tập {prob_code} tự động tách dataset thành công:")
print(f"         - Train rows: {create_data['problem']['n_train']}, Test rows: {create_data['problem']['n_test']}")

# 5. Kiểm tra file trên đĩa cứng
prob_dir = Path(r"c:\Users\cp\Downloads\ai-judge\backend\datasets") / prob_code
assert (prob_dir / "train.csv").exists(), "Thiếu train.csv"
assert (prob_dir / "X_test.csv").exists(), "Thiếu X_test.csv"
assert (prob_dir / "y_answer.csv").exists(), "Thiếu y_answer.csv"
assert (prob_dir / "sample_submission.csv").exists(), "Thiếu sample_submission.csv"

# Kiểm tra X_test không chứa stroke
with open(prob_dir / "X_test.csv", encoding="utf-8") as f:
    header = f.readline().strip().split(",")
    assert "stroke" not in header, "X_test.csv bị lộ cột stroke!"
print(f"  [PASS] 4. Đảm bảo an toàn: Cột target 'stroke' đã bị loại bỏ hoàn toàn khỏi X_test.csv.")

# 6. Test toggle-active
toggle_req = urllib.request.Request(
    f"{BASE_URL}/api/admin/problems/toggle-active/{prob_code}",
    data=b"",
    headers=auth_header
)
toggle_data = json.loads(urllib.request.urlopen(toggle_req).read().decode())
assert toggle_data["is_active"] == False
print(f"  [PASS] 5. Bật/Tắt trạng thái hoạt động: Đã chuyển {prob_code} sang Inactive (is_active={toggle_data['is_active']}).")

# Bật lại active
urllib.request.urlopen(toggle_req)
print(f"  [PASS] 6. Đã bật lại trạng thái Active cho {prob_code}.")

# 7. Test xuất ZIP
zip_req = urllib.request.Request(
    f"{BASE_URL}/api/admin/problems/{prob_code}/export-dataset",
    headers=auth_header
)
zip_bytes = urllib.request.urlopen(zip_req).read()
zf = zipfile.ZipFile(io.BytesIO(zip_bytes))
names = zf.namelist()
assert "train.csv" in names and "X_test.csv" in names and "y_answer.csv" in names
print(f"  [PASS] 7. Xuất trọn bộ ZIP dataset thành công ({len(zip_bytes)} bytes, chứa: {', '.join(names)}).")

# 8. Test thí sinh nộp bài và chấm điểm bài mới tạo
test_sub_content = "id,stroke\n"
with open(prob_dir / "sample_submission.csv", encoding="utf-8") as f:
    test_sub_content = f.read()

sub_res = post_multipart(
    f"{BASE_URL}/api/problems/{prob_code}/submit",
    {"description": "Baseline submission"},
    {"file": ("submission.csv", test_sub_content, "text/csv")},
    headers=auth_header
)
sub_data = json.loads(sub_res.read().decode())
print(f"  [PASS] 8. Chấm điểm bài nộp trên bài tập mới tạo {prob_code} thành công:")
print(f"         - Submission ID: {sub_data['submission_id']}")
print(f"         - Public Score ({sub_data['metric']}): {sub_data['public_score']}")
print(f"         - Rating Status: {sub_data['status']}")

print("\n" + "=" * 65)
print(" TẤT CẢ 8/8 BƯỚC KIỂM THỬ QUẢN TRỊ ADMIN ĐÃ ĐẠT 100%!")
print("=" * 65)
