@echo off
title ResearchSathi NLP Backend
cd /d "%~dp0"
echo ========================================================
echo   Starting ResearchSathi NLP Engine on NVIDIA GPU...
echo ========================================================
.\venv\Scripts\python.exe -m app.main
pause
