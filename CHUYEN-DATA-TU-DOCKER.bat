@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ChauCaoJudge LAN - Chuyen Du Lieu Tu Docker PostgreSQL Sang SQLite

cd /d "%~dp0"

echo ============================================================================
echo   CHAUCAOJUDGE LAN v1.9.0 - CONG CU CHUYEN DU LIEU TU BAN CU (DOCKER -^> SQLITE)
echo ============================================================================
echo.
echo Cong cu nay se tu dong:
echo   1. Kiem tra va khoi dong container Docker "chaucaojudge_db" (neu dang tat)
echo   2. Sao luu an toan (.bak) CSDL SQLite hien tai truoc khi chuyen doi
echo   3. Sao chep toan bo 35 bang du lieu (Hoc sinh, Lop, Bai tap, Ky thi, Bai nop...)
echo   4. Dong bo an toan thu muc storage\ (testcases) va uploads\ (PDF de thi)
echo      ma KHONG ghi de cac tep moi hon
echo   5. Kiem tra toan ven khoa ngoai (PRAGMA foreign_key_check = 0)
echo.

REM --- 1. Kiem tra va khoi dong container Docker chaucaojudge_db ---
where docker >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo [1/4] Dang kiem tra trang thai Docker container "chaucaojudge_db"...
    set "CONTAINER_STATE="
    for /f "usebackq tokens=*" %%S in (`docker inspect -f "{{.State.Running}}" chaucaojudge_db 2^>nul`) do (
        set "CONTAINER_STATE=%%S"
    )

    if /I "!CONTAINER_STATE!"=="true" (
        echo       -^> Container "chaucaojudge_db" dang chay san sang!
    ) else if /I "!CONTAINER_STATE!"=="false" (
        echo       -^> Container "chaucaojudge_db" dang dung. Dang khoi dong lai...
        docker start chaucaojudge_db >nul
        call :WAIT_DOCKER_PG
    ) else (
        echo       -^> Khong tim thay container "chaucaojudge_db" ^(se thu ket noi cong 5432 hoac file backup .sql^).
    )
) else (
    echo [1/4] Khong tim thay Docker CLI tren may ^(se thu ket noi cong 5432 hoac file backup .sql^).
)
echo.

REM --- 2. Xac dinh Node.js hoac Electron runtime ---
set "NODE_CMD="
where node >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    set "NODE_CMD=node"
) else if exist "%LOCALAPPDATA%\Programs\chaucaojudge\ChauCaoJudge.exe" (
    set "ELECTRON_RUN_AS_NODE=1"
    set "NODE_PATH=%LOCALAPPDATA%\Programs\chaucaojudge\resources\app.asar.unpacked\node_modules;%LOCALAPPDATA%\Programs\chaucaojudge\resources\app.asar\node_modules"
    set "NODE_CMD=%LOCALAPPDATA%\Programs\chaucaojudge\ChauCaoJudge.exe"
) else if exist "%ProgramFiles%\ChauCaoJudge\ChauCaoJudge.exe" (
    set "ELECTRON_RUN_AS_NODE=1"
    set "NODE_PATH=%ProgramFiles%\ChauCaoJudge\resources\app.asar.unpacked\node_modules;%ProgramFiles%\ChauCaoJudge\resources\app.asar\node_modules"
    set "NODE_CMD=%ProgramFiles%\ChauCaoJudge\ChauCaoJudge.exe"
) else (
    echo [LOI] Khong tim thay Node.js hoac ban cai dat ChauCaoJudge.exe tren may!
    echo       Ban co the mo truc tiep ung dung ChauCaoJudge -^> Cai dat He thong
    echo       va bam nut "Chuyen Du Lieu Tu Docker Ngay".
    echo.
    if not "%CI%"=="true" pause
    exit /b 1
)

REM --- 3. Chuyen du lieu vao data\schooljudge.db trong thu muc du an ---
echo [2/4] Dang dong bo du lieu vao thu muc du an ^(data\schooljudge.db^)...
"%NODE_CMD%" "%~dp0scripts\clone-data-from-sql.cjs" --strict-fk
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [LOI] Qua trinh chuyen doi vao data\schooljudge.db gap su co ^(ma loi: %ERRORLEVEL%^).
    if not "%CI%"=="true" pause
    exit /b %ERRORLEVEL%
)
echo.

REM --- 4. Neu da cai ban Desktop (.exe) trong %APPDATA%\chaucaojudge, dong bo luon AppData + storage + uploads ---
if exist "%APPDATA%\chaucaojudge" (
    echo [3/4] Phat hien ban cai dat ChauCaoJudge Desktop tai "%APPDATA%\chaucaojudge"!
    echo       Dang sao luu CSDL cu, chuyen du lieu SQLite va dong bo storage\ + uploads\...
    "%NODE_CMD%" "%~dp0scripts\clone-data-from-sql.cjs" --target-appdata --copy-assets --source-dir "%~dp0" --strict-fk
    if !ERRORLEVEL! NEQ 0 (
        echo.
        echo [LOI] Qua trinh chuyen doi vao AppData gap su co ^(ma loi: !ERRORLEVEL!^).
        if not "%CI%"=="true" pause
        exit /b !ERRORLEVEL!
    )
) else (
    echo [3/4] Chua tim thay thu muc "%APPDATA%\chaucaojudge" ^(bo qua buoc AppData; chi cap nhat data\schooljudge.db^).
    echo       Meo: Neu ban muon nap luon cho AppData truoc khi mo .exe, chay lenh:
    echo       node scripts\clone-data-from-sql.cjs --target-appdata --copy-assets
)

echo.
echo ============================================================================
echo [4/4] HOAN TAT CHUYEN DU LIEU 100%%!
echo   - CSDL du an  : "%~dp0data\schooljudge.db" (0 loi khoa ngoai)
if exist "%APPDATA%\chaucaojudge\data\schooljudge.db" (
    echo   - CSDL Desktop: "%APPDATA%\chaucaojudge\data\schooljudge.db" (da kem storage ^& uploads)
)
echo   - Cac ban sao luu an toan (.bak) duoc giu nguyen cung thu muc voi CSDL.
echo   - Bay gio giao vien co the mo ngay ChauCaoJudge v1.9.0 ma KHONG can bat Docker nua!
echo ============================================================================
echo.
if not "%CI%"=="true" pause
exit /b 0

:WAIT_DOCKER_PG
echo       -^> Dang cho PostgreSQL san sang nhan ket noi...
for /L %%I in (1,1,12) do (
    docker exec chaucaojudge_db pg_isready -U chaucaojudge_admin -d chaucaojudge >nul 2>nul
    if !ERRORLEVEL! EQU 0 (
        echo       -^> Container "chaucaojudge_db" da san sang!
        exit /b 0
    )
    timeout /t 1 /nobreak >nul
)
echo       -^> Da het thoi gian cho khoi dong nhanh, tiep tuc thu ket noi truc tiep...
exit /b 0
