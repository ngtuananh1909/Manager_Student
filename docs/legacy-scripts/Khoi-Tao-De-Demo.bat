@echo off
chcp 65001 >nul
title Khởi Tạo Đề Thi Demo KHKT - ChauCaoJudge LAN
color 0A

echo =======================================================================
echo          CHAUCAOJUDGE LAN - KHỞI TẠO BỘ ĐỀ THI DEMO KHKT
echo =======================================================================
echo.
echo Đang nạp dữ liệu mẫu vào hệ thống...
echo.

node seed-demo-contest.cjs

if %errorlevel% neq 0 (
    echo.
    echo [LỖI] Không thể khởi tạo dữ liệu! Vui lòng kiểm tra Node.js.
    pause
    exit /b %errorlevel%
)

echo.
echo [THÀNH CÔNG] Đề thi Demo đã sẵn sàng cho buổi thuyết trình!
echo.
pause
