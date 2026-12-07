@echo off
chcp 65001 >nul
title SCHOOLJUDGE LAN - Tự Động Cài Đặt & Khởi Chạy
cls
echo ====================================================================
echo      HỆ THỐNG CHẤM BÀI SCHOOLJUDGE LAN - TRƯỜNG TH-THCS-THPT TRÍ ĐỨC
echo                TỰ ĐỘNG CLONE / CẬP NHẬT & KHỞI CHẠY (1-CLICK)
echo ====================================================================
echo.

:: 1. Kiểm tra Git
where git >nul 2>nul
if errorlevel 1 (
    echo [!] CHƯA TÌM THẤY GIT TRÊN MÁY TÍNH NÀY!
    echo     Vui lòng tải và cài đặt Git: https://git-scm.com/download/win
    pause
    exit /b 1
)

:: 2. Kiểm tra Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo [!] CHƯA TÌM THẤY NODE.JS TRÊN MÁY TÍNH NÀY!
    echo     Vui lòng tải và cài đặt Node.js LTS: https://nodejs.org
    pause
    exit /b 1
)

:: 3. Xác định thư mục dự án
set REPO_URL=https://github.com/ngtuananh1909/Manager_Student.git
set DOCS_DIR=%USERPROFILE%\Documents\Manager_Student

if exist "%~dp0package.json" (
    cd /d "%~dp0"
    goto project_ready
)

if exist "%DOCS_DIR%\package.json" (
    cd /d "%DOCS_DIR%"
    goto project_ready
)

:: Nếu chưa có mã nguồn, tiến hành clone từ GitHub
echo [*] Chưa tìm thấy dự án cục bộ, đang tiến hành clone từ GitHub...
echo     Repository: %REPO_URL%
cd /d "%USERPROFILE%\Documents"
git clone %REPO_URL% Manager_Student
if errorlevel 1 (
    echo [!] Không thể clone repository từ GitHub. Kiểm tra lại kết nối mạng.
    pause
    exit /b 1
)
cd /d "%DOCS_DIR%"

:project_ready
echo.
echo [*] Thư mục dự án: %CD%

:: 4. Kiểm tra dependencies (node_modules)
if not exist "node_modules" (
    echo [*] Lần đầu chạy: Đang cài đặt thư viện (npm install)...
    call npm install
    if errorlevel 1 (
        echo [!] Cài đặt dependencies thất bại!
        pause
        exit /b 1
    )
)

:: 5. Menu khởi chạy
echo.
echo ====================================================================
echo                       MENU KHỞI CHẠY
echo ====================================================================
echo   [1] Khởi chạy máy chủ chấm & Web App (Dev Mode - Khuyên dùng)
echo   [2] Build & Khởi chạy Production (Dành cho phòng máy LAN)
echo   [3] Cập nhật mã nguồn mới nhất từ GitHub (git pull)
echo   [4] Mở Port tường lửa Windows (Firewall: 4000, 5173, 80, 443)
echo   [5] Thoát
echo ====================================================================
set /p opt="Vui lòng nhập lựa chọn (1-5, mặc định 1): "
if "%opt%"=="" set opt=1

if "%opt%"=="1" goto run_dev
if "%opt%"=="2" goto run_prod
if "%opt%"=="3" goto update_repo
if "%opt%"=="4" goto setup_firewall
if "%opt%"=="5" exit /b 0
goto run_dev

:update_repo
echo.
echo [*] Đang lấy cập nhật mới nhất từ GitHub...
git pull
pause
goto project_ready

:setup_firewall
echo.
echo [*] Đang thiết lập Windows Firewall (yêu cầu quyền Admin)...
powershell -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%~dp0setup-firewall.ps1\"'"
pause
goto project_ready

:run_dev
echo.
echo [*] Đang khởi chạy SchoolJudge LAN ở chế độ Development...
call npm run dev
goto end

:run_prod
echo.
echo [*] Đang build và khởi chạy SchoolJudge LAN ở chế độ Production...
call npm run build
call npm run start
goto end

:end
pause
