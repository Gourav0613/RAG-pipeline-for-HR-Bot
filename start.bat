@echo off
setlocal EnableDelayedExpansion
title HR Chatbot

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"
set "VENV=%BACKEND%\.venv"
set "FRONTEND_OUT=%FRONTEND%\out"

echo ============================================
echo   HR Chatbot RAG - Startup
echo ============================================
echo.

:: Step 1: Find Python
set "PYTHON="
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
    set "PYTHON=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
)
if not defined PYTHON (
    for /f "tokens=*" %%P in ('where python 2^>nul') do (
        if not defined PYTHON set "PYTHON=%%P"
    )
)
if not defined PYTHON (
    echo ERROR: Python not found.
    echo        Install Python 3.10+ from https://python.org
    pause & exit /b 1
)

:: Step 2: Python venv (skip if already working)
"%VENV%\Scripts\python.exe" -c "import chromadb" >nul 2>&1
if errorlevel 1 (
    echo [1/3] Setting up Python environment ^(first time ~3 min^)...
    if exist "%VENV%" rmdir /s /q "%VENV%"
    "%PYTHON%" -m venv "%VENV%"
    if errorlevel 1 (
        echo ERROR: Failed to create virtual environment.
        pause & exit /b 1
    )
    "%VENV%\Scripts\python.exe" -m pip install --upgrade pip -q
    "%VENV%\Scripts\python.exe" -m pip install -r "%BACKEND%\requirements.txt" --prefer-binary -q
    if errorlevel 1 (
        echo ERROR: Failed to install Python packages.
        echo        Check your internet connection and try again.
        pause & exit /b 1
    )
    echo       Done!
) else (
    echo [1/3] Python environment OK
)

:: Step 3: Build frontend (skip if already built)
if not exist "%FRONTEND_OUT%\index.html" (
    echo [2/3] Building frontend ^(first time ~2 min^)...
    where node >nul 2>&1
    if errorlevel 1 (
        echo ERROR: Node.js not found.
        echo        Install Node.js 18+ from https://nodejs.org
        pause & exit /b 1
    )
    cd /d "%FRONTEND%"
    if not exist "%FRONTEND%\node_modules" (
        echo        Installing npm packages...
        npm install --silent
    )
    npm run build
    if errorlevel 1 (
        echo ERROR: Frontend build failed.
        pause & exit /b 1
    )
    echo       Done!
) else (
    echo [2/3] Frontend already built
)

:: Step 4: Launch
echo [3/3] Starting server...
echo.
echo   Open in browser: http://localhost:8000
echo   Press Ctrl+C to stop.
echo.
cd /d "%BACKEND%"
"%VENV%\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000
pause
