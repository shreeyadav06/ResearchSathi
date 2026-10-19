Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Starting ResearchSathi NLP Engine on NVIDIA GPU...    " -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

Set-Location -Path $PSScriptRoot
& ".\venv\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
