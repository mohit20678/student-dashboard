@echo off
setlocal
cd /d "%~dp0"

if not exist "venv\Scripts\python.exe" (
  echo Creating the virtual environment...
  py -3 -m venv venv 2>nul || python -m venv venv
  if errorlevel 1 goto :fail
  "venv\Scripts\python.exe" -m pip install --upgrade pip
  "venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto :fail
)

echo.
echo Starting CampusDesk at http://127.0.0.1:5000
echo Press Ctrl+C to stop the server.
echo.
"venv\Scripts\python.exe" app.py
goto :eof

:fail
echo.
echo Could not prepare the environment. Install Python 3.10+ and try again.
pause
