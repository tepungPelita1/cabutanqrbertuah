@echo off
rem Anugerah Malam Citra - buka backdrop skrin penuh (local, tanpa internet)
cd /d "%~dp0"
where python >nul 2>nul || (echo Python tak dijumpai. Pasang Python 3 dahulu. & pause & exit /b 1)

start "Malam Citra - server (tutup untuk berhenti)" /min python serve.py

powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5577/api/videos -TimeoutSec 1 | Out-Null; exit 0}catch{Start-Sleep -Milliseconds 250}}; exit 1"
if errorlevel 1 (echo Server tak dapat dimulakan pada port 5577. & pause & exit /b 1)

if defined NOBROWSER (echo Server sedia: http://127.0.0.1:5577 & exit /b 0)

set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" (start "" http://127.0.0.1:5577 & exit /b 0)

start "" "%B%" --kiosk --user-data-dir="%TEMP%\malam-citra-browser" --no-first-run --autoplay-policy=no-user-gesture-required http://127.0.0.1:5577
