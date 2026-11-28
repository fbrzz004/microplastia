@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto instalar
where py >nul 2>&1
if errorlevel 1 goto pythonpath
py -3 -m venv .venv
if errorlevel 1 exit /b 1
goto instalar
:pythonpath
python -m venv .venv
if errorlevel 1 exit /b 1
:instalar
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 exit /b 1
".venv\Scripts\python.exe" -m playwright install chromium --only-shell
if errorlevel 1 echo Se intentara usar Microsoft Edge instalado.
".venv\Scripts\python.exe" pruebas.py
exit /b %errorlevel%
