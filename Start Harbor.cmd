@echo off
setlocal
cd /d "%~dp0"
if exist "%LocalAppData%\Programs\Python\Python314\pythonw.exe" (
  start "" "%LocalAppData%\Programs\Python\Python314\pythonw.exe" -B "%~dp0Harbor.pyw"
) else (
  python -B "%~dp0server.py"
  if errorlevel 1 pause
)
