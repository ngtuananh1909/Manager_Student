@echo off
chcp 65001 >nul
title Reset Vai Trò Thiết Bị - ChauCaoJudge LAN
color 0E

echo =======================================================================
echo          CHAUCAOJUDGE LAN - KHÔI PHỤC VAI TRÒ THIẾT BỊ BAN ĐẦU
echo =======================================================================
echo.
echo Đang đặt lại vai trò của máy này về trạng thái Máy Trạm Học Sinh (Student)...
echo.

:: 1. Tắt các tiến trình nếu đang chạy ngầm
taskkill /F /IM "ChauCaoJudge.exe" 2>nul
taskkill /F /IM "SchoolJudge.exe" 2>nul

:: 2. Đặt lại file cấu hình vai trò của Electron
set CONFIG_DIR1=%APPDATA%\chaucaojudge
set CONFIG_DIR2=%APPDATA%\SchoolJudge
set CONFIG_DIR3=%APPDATA%\quan-ly-code

if exist "%CONFIG_DIR1%\app_config.json" (
    del /f /q "%CONFIG_DIR1%\app_config.json"
    echo [OK] Đã xóa cấu hình vai trò cũ tại: %CONFIG_DIR1%
)

if exist "%CONFIG_DIR2%\app_config.json" (
    del /f /q "%CONFIG_DIR2%\app_config.json"
    echo [OK] Đã xóa cấu hình vai trò cũ tại: %CONFIG_DIR2%
)

if exist "%CONFIG_DIR3%\app_config.json" (
    del /f /q "%CONFIG_DIR3%\app_config.json"
    echo [OK] Đã xóa cấu hình vai trò cũ tại: %CONFIG_DIR3%
)

echo.
echo =======================================================================
echo [THÀNH CÔNG] Đã reset vai trò máy tính!
echo Khi bạn mở lại ứng dụng ChauCaoJudge, máy sẽ hiển thị lại màn hình
echo cho phép chọn lại vai trò: [🎓 MÁY TRẠM HỌC SINH (CLIENT)].
echo =======================================================================
echo.
pause
