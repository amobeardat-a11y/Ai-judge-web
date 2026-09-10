@echo off
chcp 65001 > nul
echo ========================================================
echo    🚀 KHỞI ĐỘNG AI JUDGE (VNOJ STYLE - FULLSTACK)
echo ========================================================
echo.
echo [1/2] Đang khởi động Backend FastAPI (Port 8000)...
start "AI Judge - Backend (FastAPI)" cmd /k "cd backend && python -m pip install -r requirements.txt && python -m uvicorn main:app --reload --port 8000"

echo [2/2] Đang khởi động Frontend React (Port 5173)...
start "AI Judge - Frontend (VNOJ UI)" cmd /k "cd frontend-react && npm.cmd run dev"

echo.
echo ========================================================
echo  ✅ Hệ thống đang chạy!
echo  🌐 Giao diện VNOJ React: http://localhost:5173
echo  ⚙️ API Backend FastAPI:   http://localhost:8000
echo  📖 API Documentation:    http://localhost:8000/docs
echo ========================================================
echo.
pause
