@echo off
chcp 65001 > nul
echo ========================================================
echo    📦 BUILD VÀ CHẠY AI JUDGE PRODUCTION TRÊN PORT 8000
echo ========================================================
echo.
echo [1/2] Đang build Frontend React...
cd frontend-react
call npm.cmd run build
cd ..

echo.
echo [2/2] Đang khởi động Backend FastAPI (tích hợp Frontend)...
cd backend
python -m uvicorn main:app --port 8000 --host 0.0.0.0
pause
