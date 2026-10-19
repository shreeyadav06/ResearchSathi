@echo off
title ResearchSathi NLP Backend
cd /d "%~dp0"
echo ========================================================
echo   Starting ResearchSathi NLP Engine on NVIDIA GPU...
echo ========================================================
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
